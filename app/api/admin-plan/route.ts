import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import clientPromise from "@/app/lib/mongodb";

export const runtime = "nodejs";

type AdminProgress = {
  doneParts: Record<string, { done: boolean; remaining: number }>;
  doneCarryovers: Record<string, boolean>;
};

type AdminPlanDocument = {
  _id: string;
  plan: string;
  progress: AdminProgress;
  updatedAt: Date;
};

function isAuthorized(request: Request): boolean {
  const expected = process.env.ADMIN_PLAN_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!expected || !supplied) return false;

  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return (
    expectedBuffer.length === suppliedBuffer.length &&
    timingSafeEqual(expectedBuffer, suppliedBuffer)
  );
}

function unauthorized() {
  return NextResponse.json(
    { error: "Unauthorized" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: Request) {
  if (!process.env.ADMIN_PLAN_SECRET) {
    return NextResponse.json(
      { error: "Admin plan sync is not configured" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!isAuthorized(request)) return unauthorized();

  try {
    const client = await clientPromise;
    const plan = await client
      .db("study_analyzer")
      .collection<AdminPlanDocument>("admin_plan")
      .findOne({ _id: "current" });

    return NextResponse.json(
      plan
        ? {
            plan: plan.plan,
            progress: plan.progress,
            updatedAt: plan.updatedAt,
          }
        : { error: "No synced plan exists yet" },
      {
        status: plan ? 200 : 404,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Failed to load admin plan:", error);
    return NextResponse.json(
      { error: "Failed to load admin plan" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function PUT(request: Request) {
  if (!process.env.ADMIN_PLAN_SECRET) {
    return NextResponse.json(
      { error: "Admin plan sync is not configured" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!isAuthorized(request)) return unauthorized();

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 },
      );
    }

    const { plan, progress } = body as {
      plan?: unknown;
      progress?: Partial<AdminProgress>;
    };
    if (typeof plan !== "string" || !plan.trim() || plan.length > 250_000) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    const normalizedProgress: AdminProgress = {
      doneParts: {},
      doneCarryovers: {},
    };

    if (progress && typeof progress === "object") {
      for (const [key, value] of Object.entries(progress.doneParts ?? {})) {
        if (
          !key.startsWith("day-") ||
          !value ||
          typeof value.done !== "boolean" ||
          !Number.isInteger(value.remaining) ||
          value.remaining < 0
        ) {
          return NextResponse.json(
            { error: "Invalid progress" },
            { status: 400 },
          );
        }
        normalizedProgress.doneParts[key] = value;
      }

      for (const [key, value] of Object.entries(progress.doneCarryovers ?? {})) {
        if (!key.startsWith("day-") || typeof value !== "boolean") {
          return NextResponse.json(
            { error: "Invalid progress" },
            { status: 400 },
          );
        }
        normalizedProgress.doneCarryovers[key] = value;
      }
    }

    const updatedAt = new Date();
    const client = await clientPromise;
    await client.db("study_analyzer").collection<AdminPlanDocument>("admin_plan").updateOne(
      { _id: "current" },
      { $set: { plan, progress: normalizedProgress, updatedAt } },
      { upsert: true },
    );

    return NextResponse.json(
      { success: true, updatedAt },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Failed to save admin plan:", error);
    return NextResponse.json(
      { error: "Failed to save admin plan" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
