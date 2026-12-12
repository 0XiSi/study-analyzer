"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import {
  ArrowLeft,
  Atom,
  Check,
  FlaskConical,
  Hash,
  LineSquiggle,
  Sigma,
  Triangle,
  Upload,
} from "lucide-react";
import Link from "next/link";
import AdminPlanSync, {
  type SyncedProgress,
} from "@/components/AdminPlanSync";

type Range = {
  from: number;
  to: number;
  step?: number;
  note?: string;
};

type Part = {
  subject: string;
  ranges: Range[];
  count: number;
  step?: number;
};

type Day = Part[];

type PartProgress = {
  done: boolean;
  remaining: number;
};

type ProgressPopup = {
  dayNumber: number;
  partIndex: number;
  x: number;
  y: number;
  value: string;
};

type SubjectStyle = {
  icon: typeof Sigma;
  className: string;
  iconClassName: string;
};

const CACHE_KEY = "test-plan-output-cache";
const DONE_KEY = "test-plan-done-cache";
const CARRYOVER_DONE_KEY = "test-plan-carryover-done-cache";
const STUDIO_PATH = "/planner";

function decodeBase64Utf8(encoded: string): string {
  const binary = window.atob(decodeURIComponent(encoded));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/*
|--------------------------------------------------------------------------
| Subject appearance
|--------------------------------------------------------------------------
*/

function getSubjectStyle(subject: string): SubjectStyle {
  const name = subject.trim();

  if (name.includes("شیمی")) {
    return {
      icon: FlaskConical,
      className: "border-emerald-500/20 bg-emerald-500/[0.06]",
      iconClassName: "bg-emerald-500/10 text-emerald-300",
    };
  }

  if (name.includes("هندسه")) {
    return {
      icon: Triangle,
      className: "border-orange-500/20 bg-orange-500/[0.06]",
      iconClassName: "bg-orange-500/10 text-orange-300",
    };
  }

  if (name.includes("فیزیک")) {
    return {
      icon: LineSquiggle,
      className: "border-cyan-500/20 bg-cyan-500/[0.06]",
      iconClassName: "bg-cyan-500/10 text-cyan-300",
    };
  }

  if (name.includes("گسسته")) {
    return {
      icon: Hash,
      className: "border-pink-500/20 bg-pink-500/[0.06]",
      iconClassName: "bg-pink-500/10 text-pink-300",
    };
  }

  if (name.includes("حسابان")) {
    return {
      icon: Sigma,
      className: "border-violet-500/20 bg-violet-500/[0.06]",
      iconClassName: "bg-violet-500/10 text-violet-300",
    };
  }

  if (name.includes("ریاضی")) {
    return {
      icon: Sigma,
      className: "border-blue-500/20 bg-blue-500/[0.06]",
      iconClassName: "bg-blue-500/10 text-blue-300",
    };
  }

  return {
    icon: Atom,
    className: "border-slate-500/20 bg-slate-500/[0.06]",
    iconClassName: "bg-slate-500/10 text-slate-300",
  };
}

/*
|--------------------------------------------------------------------------
| Parse a single range
|--------------------------------------------------------------------------
*/

function parseRange(rangeText: string): Range | null {
  const value = rangeText.trim();
  const single = value.match(/^(\d+)$/);
  if (single) {
    const number = Number(single[1]);
    return { from: number, to: number };
  }

  const match = value.match(
    /^(\d+)\s*[–—-]\s*(\d+)(?:\s+with jump\s+(\d+))?$/,
  );
  if (!match) return null;

  return {
    from: Number(match[1]),
    to: Number(match[2]),
    ...(match[3] ? { step: Number(match[3]) } : {}),
  };
}

function splitScheduleRanges(value: string): string[] {
  const ranges: string[] = [];
  let start = 0;
  let inNote = false;

  for (let index = 0; index < value.length; index++) {
    if (value.startsWith('〔یادداشت:', index)) {
      inNote = true;
      index += '〔یادداشت:'.length - 1;
    } else if (value[index] === '〕') {
      inNote = false;
    } else if (value[index] === ',' && !inNote) {
      ranges.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }

  ranges.push(value.slice(start).trim());
  return ranges.filter(Boolean);
}

/*
|--------------------------------------------------------------------------
| Parse output.txt
|--------------------------------------------------------------------------
*/

function parseSchedule(text: string): Day[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const days: Day[] = [];

  for (const line of lines) {
    const dayMatch = line.match(/^(\d+)\s+/);

    if (!dayMatch) {
      continue;
    }

    const dayNumber = Number(dayMatch[1]);
    const content = line.slice(dayMatch[0].length);

    const entries = content
      .split(/\s{2,}/)
      .map((entry) => entry.trim())
      .filter(Boolean);

    const parts: Part[] = [];

    for (const entry of entries) {
      const match = entry.match(/^(.+?):\s*(.*?)\s*\[(\d+)\]$/);
      if (!match) continue;

      const [, subject, rangesText, count] = match;
      const ranges = splitScheduleRanges(rangesText)
        .map((segment) => {
          const noteMatch = segment.match(/^(.*?)\s+〔یادداشت:\s*(.*?)〕$/);
          const range = parseRange(noteMatch?.[1] ?? segment);
          if (!range) return null;
          return noteMatch ? { ...range, note: noteMatch[2] } : range;
        })
        .filter((range): range is Range => range !== null);

      if (ranges.length === 0) continue;

      parts.push({
        subject: subject.trim(),
        ranges,
        count: Number(count),
      });
    }

    if (parts.length > 0) {
      days[dayNumber - 1] = parts;
    }
  }

  return days.filter(Boolean);
}

/*
|--------------------------------------------------------------------------
| Part Card
|--------------------------------------------------------------------------
*/

function PartCard({
  part,
  progress,
  onClick,
}: {
  part: Part;
  progress: PartProgress;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const style = getSubjectStyle(part.subject);
  const Icon = style.icon;
  const done = progress.done;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        group
        w-full
        min-w-0
        rounded-xl
        border
        px-2.5 py-2
        text-right
        font-vazirmatn
        transition-all
        duration-200
        2xl:px-1.5
        2xl:py-1.5
        ${style.className}
        hover:border-white/15
        hover:bg-white/[0.06]

        ${
          done
            ? "border-emerald-500/20 bg-emerald-500/[0.045] opacity-70"
            : ""
        }
      `}
      aria-pressed={done}
    >
      <div className="flex items-center gap-2 font-vazirmatn 2xl:gap-1.5">
        {/* Icon */}
        <div
          className={`
            relative
            flex h-7 w-7 shrink-0 items-center justify-center rounded-lg
            2xl:h-7
            2xl:w-7
            ${style.iconClassName}
            ${done ? "bg-emerald-500/15 text-emerald-300" : ""}
          `}
        >
          <Icon size={16} strokeWidth={2.2} />

          {done && (
            <div className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#08090c] bg-emerald-400 text-[#04110a]">
              <Check size={10} strokeWidth={3} />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          {/* Subject + count */}
          <div className="flex items-center justify-between gap-1">
            <span
              className={`
                truncate
                text-[11px]
                font-bold
                2xl:text-[15px]
                ${
                  done
                    ? "text-slate-500 line-through"
                    : "text-slate-200"
                }
              `}
            >
              {part.subject}
            </span>

            <span
              className={`
                flex
                w-7
                items-center
                justify-center
                rounded-md
                px-1.5
                py-0.5
                font-black
                2xl:px-1
                ${
                  done
                    ? "bg-emerald-500/10 text-emerald-300/70"
                    : "bg-white/[0.07] text-slate-300"
                }
              `}
            >
              {part.count}
            </span>
          </div>

          {/* Ranges */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            {part.ranges.map((range, index) => (
              <div
                key={`${range.from}-${range.to}-${index}`}
                className="flex flex-col items-start gap-0.5"
              >
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                {index > 0 && (
                  <span className="h-1 w-1 rounded-full bg-slate-600" />
                )}

                <span
                  className={`
                    text-[10px]
                    font-medium
                    tabular-nums
                    2xl:text-[13px]
                    ${done ? "text-slate-600" : "text-slate-400"}
                  `}
                >
                  {range.from === range.to ? range.from : `${range.from} ← ${range.to}`}
                </span>
                {range.step !== undefined && range.step > 1 && (
                  <span className={`text-[11px] ${done ? "text-slate-700" : "text-slate-500"}`}>
                    گام {range.step}
                  </span>
                )}
                </div>
                {range.note && (
                  <span
                    className={`max-w-full text-right text-[9px] leading-4 ${
                      done ? 'text-slate-600' : 'text-teal-200/80'
                    }`}
                    title={range.note}
                  >
                    {range.note}
                  </span>
                )}
              </div>
            ))}

          </div>

          {/* Remaining */}
          {done && progress.remaining > 0 && (
            <div className="mt-1.5 inline-flex rounded-md bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 2xl:text-[10px]">
              باقی‌مانده: {progress.remaining} تست
            </div>
          )}
        </div>
      </div>
    </button>
  );
}

/*
|--------------------------------------------------------------------------
| Carry-over Card
|--------------------------------------------------------------------------
*/

function CarryOverCard({
  subject,
  count,
  onComplete,
}: {
  subject: string;
  count: number;
  onComplete: () => void;
}) {
  const style = getSubjectStyle(subject);
  const Icon = style.icon;

  return (
    <button
      type="button"
      onClick={onComplete}
      title="برای علامت‌گذاری به عنوان انجام‌شده کلیک کنید"
      className={`
        group
        inline-flex
        items-center
        gap-1
        rounded-lg
        border
        px-1
        py-1
        text-right
        font-vazirmatn
        transition-all
        hover:border-emerald-400/20
        hover:bg-emerald-400/6
        ${style.className}
      `}
    >
      <div
        className={`
          flex h-5 w-5 shrink-0 items-center justify-center rounded-md
          ${style.iconClassName}
        `}
      >
        <Icon size={11} strokeWidth={2.2} />
      </div>

      <span className="text-[9px] font-bold text-slate-300">
        {subject}
      </span>

      <span className="rounded-md bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-black tabular-nums text-amber-300">
        {count} تست
      </span>

      <Check
        size={11}
        strokeWidth={2.5}
        className="text-slate-600 transition-colors group-hover:text-emerald-300"
      />
    </button>
  );
}

/*
|--------------------------------------------------------------------------
| Total / Summary Card
|--------------------------------------------------------------------------
*/

function SummaryCard({
  subjectTotals,
  totalTests,
}: {
  subjectTotals: { subject: string; count: number }[];
  totalTests: number;
}) {
  const sortedSubjectTotals = [...subjectTotals].sort((a, b) => {
    const colorA = getSubjectStyle(a.subject).className;
    const colorB = getSubjectStyle(b.subject).className;

    const countA = subjectTotals.filter(
      (s) => getSubjectStyle(s.subject).className === colorA
    ).length;

    const countB = subjectTotals.filter(
      (s) => getSubjectStyle(s.subject).className === colorB
    ).length;

    // Unique colors go to the end
    if (countA === 1 && countB > 1) return 1;
    if (countA > 1 && countB === 1) return -1;

    return 0;
  });

  return (
    <section
      className="
        min-w-0
        rounded-2xl
        border border-white/[0.09]
        bg-white/[0.035]
        p-2.5
        lg:p-2
        2xl:min-h-[250px]
        2xl:p-2
      "
    >
      {/* Header */}
      <div className="mb-2 flex items-center justify-between px-1 2xl:mb-1.5">
        <div className="flex items-center gap-2">
          <div
            className="
              flex h-7 w-7
              items-center justify-center
              rounded-lg
              bg-white/[0.09]
              text-xs font-black text-white
              2xl:h-6
              2xl:w-6
              2xl:text-[10px]
            "
          >
            Σ
          </div>

          <span className="text-xs font-vazirmatn font-bold text-slate-200 2xl:text-[10px]">
            مجموع
          </span>
        </div>

        <span className="text-[11px] font-vazirmatn font-black tabular-nums text-white">
          {totalTests} تست
        </span>
      </div>

      {/* Subject totals */}
      <div className="grid grid-cols-2 gap-1.5 2xl:gap-1">
        {sortedSubjectTotals.map(({ subject, count }) => {
          const style = getSubjectStyle(subject);
          const Icon = style.icon;

          return (
            <div
              key={subject}
              className={`
                flex min-w-0 items-center justify-between
                rounded-xl border
                px-1.5 py-2
                2xl:px-1.5 2xl:py-1.5
                ${style.className}
              `}
            >
              <div className="flex min-w-0 items-center gap-2 2xl:gap-1.5">
                <div
                  className={`
                    flex h-4 w-4 shrink-0 items-center justify-center
                    rounded-lg
                    2xl:h-6
                    2xl:w-6
                    ${style.iconClassName}
                  `}
                >
                  <Icon
                    size={10}
                    strokeWidth={2.2}
                    className="2xl:size-3"
                  />
                </div>

                <span className="truncate text-[11px] font-vazirmatn font-bold text-slate-200 2xl:text-[12px]">
                  {subject}
                </span>
              </div>

              <span className="shrink-0 rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-vazirmatn font-black tabular-nums text-slate-300 2xl:px-1 2xl:text-[12px]">
                {count}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/*
|--------------------------------------------------------------------------
| Page
|--------------------------------------------------------------------------
*/

export default function Page() {
  const [days, setDays] = useState<Day[]>([]);
  const [fileName, setFileName] = useState("");
  const [planText, setPlanText] = useState("");
  const [error, setError] = useState("");

  /*
  |--------------------------------------------------------------------------
  | Done state
  |--------------------------------------------------------------------------
  |
  | Key example:
  | "day-1-part-0": true
  | "day-2-part-3": true
  |
  */

  const [doneParts, setDoneParts] =
    useState<Record<string, PartProgress>>({});

  const [doneCarryovers, setDoneCarryovers] =
    useState<Record<string, boolean>>({});

  const progressForSync = useMemo(
    () => ({ doneParts, doneCarryovers }),
    [doneParts, doneCarryovers],
  );

  const [progressPopup, setProgressPopup] =
    useState<ProgressPopup | null>(null);

  const remainingInputRef =
    useRef<HTMLInputElement>(null);

  /*
  |--------------------------------------------------------------------------
  | Load cached output + done state
  |--------------------------------------------------------------------------
  */

  useEffect(() => {
    try {
      // Receive a plan from Planner Studio through the URL fragment.
      const transferPrefix = "#plan=";
      if (window.location.hash.startsWith(transferPrefix)) {
        const incomingText = decodeBase64Utf8(
          window.location.hash.slice(transferPrefix.length)
        );

        if (parseSchedule(incomingText).length === 0) {
          setError("برنامهٔ دریافتی معتبر نیست.");
          window.history.replaceState(
            null,
            "",
            window.location.pathname + window.location.search
          );
          return;
        }

        localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({
            text: incomingText,
            fileName: "output.txt",
            savedAt: Date.now(),
          })
        );
        setPlanText(incomingText);
        // A different plan should not inherit the previous plan's progress.
        localStorage.removeItem(DONE_KEY);
        localStorage.removeItem(CARRYOVER_DONE_KEY);
        setDoneParts({});
        setDoneCarryovers({});
        setProgressPopup(null);
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }

      const cachedOutput = localStorage.getItem(CACHE_KEY);

      if (cachedOutput) {
        const parsedCache = JSON.parse(cachedOutput) as {
          text?: string;
          fileName?: string;
        };

        if (parsedCache.text) {
          const parsed = parseSchedule(parsedCache.text);

          if (parsed.length > 0) {
            setDays(parsed);
            setPlanText(parsedCache.text);
            setFileName(parsedCache.fileName ?? "output.txt");
          }
        }
      }

      const cachedDone = localStorage.getItem(DONE_KEY);

      if (cachedDone) {
        const raw = JSON.parse(cachedDone) as Record<
          string,
          boolean | Partial<PartProgress>
        >;

        const migrated: Record<string, PartProgress> = {};

        for (const [key, value] of Object.entries(raw)) {
          if (typeof value === "boolean") {
            migrated[key] = {
              done: value,
              remaining: 0,
            };
          } else {
            migrated[key] = {
              done: Boolean(value.done),
              remaining: Math.max(
                0,
                Number(value.remaining ?? 0)
              ),
            };
          }
        }

        setDoneParts(migrated);
      }

      const cachedCarryovers =
        localStorage.getItem(CARRYOVER_DONE_KEY);

      if (cachedCarryovers) {
        setDoneCarryovers(JSON.parse(cachedCarryovers));
      }
    } catch {
      localStorage.removeItem(CACHE_KEY);
      localStorage.removeItem(DONE_KEY);
    }
  }, []);

  /*
  |--------------------------------------------------------------------------
  | Total tests
  |--------------------------------------------------------------------------
  */

  const totalTests = useMemo(() => {
    return days.reduce(
      (total, day) =>
        total +
        day.reduce(
          (dayTotal, part) => dayTotal + part.count,
          0
        ),
      0
    );
  }, [days]);

  /*
  |--------------------------------------------------------------------------
  | Total tests per subject
  |--------------------------------------------------------------------------
  */

  const subjectTotals = useMemo(() => {
    const totals = new Map<string, number>();

    for (const day of days) {
      for (const part of day) {
        totals.set(
          part.subject,
          (totals.get(part.subject) ?? 0) + part.count
        );
      }
    }

    return Array.from(totals.entries()).map(
      ([subject, count]) => ({
        subject,
        count,
      })
    );
  }, [days]);

  /*
  |--------------------------------------------------------------------------
  | Progress popup
  |--------------------------------------------------------------------------
  */

  const openProgressPopup = (
    dayNumber: number,
    partIndex: number,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    const key = `day-${dayNumber}-part-${partIndex}`;
    const current = doneParts[key];

    const popupWidth = 280;
    const popupHeight = 190;
    const margin = 10;

    let x = event.clientX + margin;
    let y = event.clientY + margin;

    if (x + popupWidth > window.innerWidth) {
      x = event.clientX - popupWidth - margin;
    }

    if (y + popupHeight > window.innerHeight) {
      y = event.clientY - popupHeight - margin;
    }

    x = Math.max(8, x);
    y = Math.max(8, y);

    setProgressPopup({
      dayNumber,
      partIndex,
      x,
      y,
      value: String(current?.remaining ?? 0),
    });
  };

  useEffect(() => {
    if (!progressPopup) {
      return;
    }

    const timeout = window.setTimeout(() => {
      remainingInputRef.current?.focus();
      remainingInputRef.current?.select();
    }, 0);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [progressPopup]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProgressPopup(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const saveProgress = () => {
    if (!progressPopup) {
      return;
    }

    const key = `day-${progressPopup.dayNumber}-part-${progressPopup.partIndex}`;
    const carryoverKey = `day-${progressPopup.dayNumber}-part-${progressPopup.partIndex}`;

    const parsed = Number.parseInt(progressPopup.value, 10);
    const remaining = Number.isFinite(parsed)
      ? Math.max(0, parsed)
      : 0;

    setDoneParts((current) => {
      const next = {
        ...current,
        [key]: {
          done: true,
          remaining,
        },
      };

      localStorage.setItem(
        DONE_KEY,
        JSON.stringify(next)
      );

      return next;
    });

    // The previous carry-over completion is no longer valid
    // if the source day's remaining count is edited.
    setDoneCarryovers((current) => {
      if (!current[carryoverKey]) {
        return current;
      }

      const next = { ...current };
      delete next[carryoverKey];

      localStorage.setItem(
        CARRYOVER_DONE_KEY,
        JSON.stringify(next)
      );

      return next;
    });

    setProgressPopup(null);
  };

  const markAsNotDone = () => {
    if (!progressPopup) {
      return;
    }

    const key = `day-${progressPopup.dayNumber}-part-${progressPopup.partIndex}`;

    setDoneParts((current) => {
      const next = {
        ...current,
        [key]: {
          done: false,
          remaining: 0,
        },
      };

      localStorage.setItem(
        DONE_KEY,
        JSON.stringify(next)
      );

      return next;
    });

    setDoneCarryovers((current) => {
      if (!current[key]) {
        return current;
      }

      const next = { ...current };
      delete next[key];

      localStorage.setItem(
        CARRYOVER_DONE_KEY,
        JSON.stringify(next)
      );

      return next;
    });

    setProgressPopup(null);
  };

  /*
  |--------------------------------------------------------------------------
  | Carry-over from previous day
  |--------------------------------------------------------------------------
  */

  const carryoversByDay = useMemo(() => {
    const result: Record<
      number,
      {
        sourceDayNumber: number;
        sourcePartIndex: number;
        subject: string;
        count: number;
        key: string;
      }[]
    > = {};

    for (
      let dayNumber = 2;
      dayNumber <= days.length;
      dayNumber++
    ) {
      const previousDayNumber = dayNumber - 1;
      const previousDay = days[previousDayNumber - 1];

      for (
        let partIndex = 0;
        partIndex < previousDay.length;
        partIndex++
      ) {
        const part = previousDay[partIndex];
        const key = `day-${previousDayNumber}-part-${partIndex}`;
        const remaining = doneParts[key]?.remaining ?? 0;

        if (
          remaining <= 0 ||
          doneCarryovers[key]
        ) {
          continue;
        }

        if (!result[dayNumber]) {
          result[dayNumber] = [];
        }

        result[dayNumber].push({
          sourceDayNumber: previousDayNumber,
          sourcePartIndex: partIndex,
          subject: part.subject,
          count: remaining,
          key,
        });
      }
    }

    return result;
  }, [days, doneParts, doneCarryovers]);

  const completeCarryover = (key: string) => {
    setDoneCarryovers((current) => {
      const next = {
        ...current,
        [key]: true,
      };

      localStorage.setItem(
        CARRYOVER_DONE_KEY,
        JSON.stringify(next)
      );

      return next;
    });
  };

  function sendBackToStudio() {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (!cached) {
        setError("فایل برنامهٔ فعلی در حافظه پیدا نشد.");
        return;
      }

      const parsedCache = JSON.parse(cached) as { text?: string };
      const text = parsedCache.text;
      if (!text || parseSchedule(text).length === 0) {
        setError("خروجی فعلی معتبر نیست و قابل بازگرداندن نیست.");
        return;
      }

      const encoded = encodeURIComponent(encodeBase64Utf8(text));
      const studioUrl = `${window.location.origin}${STUDIO_PATH}#plan=${encoded}`;
      window.location.assign(studioUrl);
    } catch {
      setError("بازگرداندن خروجی به استودیو ناموفق بود.");
    }
  }

  /*
  |--------------------------------------------------------------------------
  | Upload
  |--------------------------------------------------------------------------
  */

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    setError("");

    try {
      const text = await file.text();
      const parsed = parseSchedule(text);

      if (parsed.length === 0) {
        setError("برنامه‌ای در فایل پیدا نشد.");
        return;
      }

      /*
      |--------------------------------------------------------------------------
      | Save output.txt in localStorage
      |--------------------------------------------------------------------------
      */

      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          text,
          fileName: file.name,
          savedAt: Date.now(),
        })
      );
      setPlanText(text);

      /*
      |--------------------------------------------------------------------------
      | New file = reset old done states
      |--------------------------------------------------------------------------
      */

      localStorage.removeItem(DONE_KEY);
      localStorage.removeItem(CARRYOVER_DONE_KEY);
      setDoneParts({});
      setDoneCarryovers({});
      setProgressPopup(null);

      setDays(parsed);
      setFileName(file.name);
    } catch {
      setError("خواندن فایل انجام نشد.");
    }
  };

  function loadAdminPlan(snapshot: {
    plan: string;
    progress: SyncedProgress;
  }) {
    const parsed = parseSchedule(snapshot.plan);
    if (parsed.length === 0) {
      setError("برنامهٔ همگام‌شده معتبر نیست.");
      return;
    }

    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        text: snapshot.plan,
        fileName: "برنامهٔ خصوصی مدیر",
        savedAt: Date.now(),
      }),
    );
    localStorage.setItem(DONE_KEY, JSON.stringify(snapshot.progress.doneParts));
    localStorage.setItem(
      CARRYOVER_DONE_KEY,
      JSON.stringify(snapshot.progress.doneCarryovers),
    );
    setPlanText(snapshot.plan);
    setDays(parsed);
    setFileName("برنامهٔ خصوصی مدیر");
    setDoneParts(snapshot.progress.doneParts);
    setDoneCarryovers(snapshot.progress.doneCarryovers);
    setError("");
  }

  return (
    <div
      dir="rtl"
      className="app-page px-3 pb-6 sm:px-4 lg:px-6"
    >
      <div className="mx-auto w-full max-w-[1900px] pt-5">
        {/* Header */}
        <header className="page-intro mb-4 px-1 pb-3 lg:mb-3">
          <div className="flex items-end justify-between">
            <div>
              <p className="page-eyebrow">برنامهٔ روزانه</p>
              <h1 className="page-title text-xl lg:text-2xl">
                {days.length
                  ? `برنامه ${days.length} روزه`
                  : "برنامه تست"}
              </h1>
              <p className="mt-1 text-xs leading-5 text-slate-400 sm:text-sm">
                برنامه‌ات را بارگذاری کن، روزانه پیش برو و پیشرفتت را ثبت کن.
              </p>
            </div>

            {days.length > 0 && (
              <div className="w-50 text-left">
                <div className="text-lg font-vazirmatn font-black tabular-nums text-white lg:text-xl">
                  {totalTests}
                </div>

                <div className="text-[10px] font-vazirmatn text-slate-500">
                  تست در {days.length} روز
                </div>
              </div>
            )}
          </div>
        </header>

        <AdminPlanSync
          mode="load"
          plan={planText}
          progress={progressForSync}
          onLoad={loadAdminPlan}
          hidden
        />

        {/* Upload */}
        <label className="mb-4 block cursor-pointer lg:mb-3">
          <input
            type="file"
            accept=".txt,text/plain"
            onChange={handleFileChange}
            className="hidden"
          />

          <div
            className="
              rounded-2xl
              border border-dashed border-white/10
              bg-white/[0.025]
              px-4 py-4
              transition
              hover:border-white/20
              hover:bg-white/[0.04]
              lg:px-3 lg:py-3
            "
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-slate-300 lg:h-8 lg:w-8">
                <Upload size={17} />
              </div>

              <div className="min-w-0 font-vazirmatn">
                <div className="text-xs font-bold text-slate-200">
                  {fileName
                    ? fileName
                    : "انتخاب فایل output.txt"}
                </div>

                <div className="mt-0.5 text-[10px] text-slate-500">
                  اطلاعات برنامه مستقیماً از فایل خوانده می‌شود.
                </div>
              </div>
            </div>
          </div>
        </label>

        {/*{days.length > 0 && (*/}
        {/*  <div className="mb-4 flex justify-start">*/}
        {/*    <button*/}
        {/*      type="button"*/}
        {/*      onClick={sendBackToStudio}*/}
        {/*      className="inline-flex items-center gap-2 rounded-xl border border-blue-400/20 bg-blue-500/10 px-3 py-2.5 font-vazirmatn text-xs font-bold text-blue-200 transition hover:border-blue-300/30 hover:bg-blue-500/15"*/}
        {/*      title="بازگرداندن متن دقیق output.txt به استودیو"*/}
        {/*    >*/}
        {/*      <ArrowLeft size={15} />*/}
        {/*      بازگرداندن خروجی به استودیو*/}
        {/*    </button>*/}
        {/*  </div>*/}
        {/*)}*/}

        {/* Error */}
        {error && (
          <div className="mb-3 rounded-xl border border-red-500/10 bg-red-500/[0.05] px-3 py-2 text-[10px] text-red-400">
            {error}
          </div>
        )}

        {/* Days */}
        {days.length > 0 && (
          <div
            className="
              grid gap-2
              grid-cols-1
              sm:grid-cols-2
              md:grid-cols-3
              lg:grid-cols-4
              xl:grid-cols-5
              2xl:grid-cols-6
            "
          >
            {/* Summary */}
            <SummaryCard
              subjectTotals={subjectTotals}
              totalTests={totalTests}
            />

            {/* Actual days */}
            {days.map((parts, index) => {
              const dayNumber = index + 1;

              const total = parts.reduce(
                (sum, part) => sum + part.count,
                0
              );

              return (
                <section
                  key={dayNumber}
                  className="
                    min-w-0
                    rounded-2xl
                    border border-white/[0.07]
                    bg-white/[0.025]
                    p-2.5
                    lg:p-2
                    2xl:min-h-[250px]
                    2xl:p-2
                  "
                >
                  {/* Day header */}
                  <div className="mb-2 flex items-center justify-between px-1 2xl:mb-1.5">
                    <div className="flex items-center gap-2">
                      <div
                        className="
                          flex h-7 w-13 flex-row
                          items-center justify-center
                          rounded-lg
                          bg-white/[0.07]
                          p-2
                          text-xs font-vazirmatn font-black text-white
                          2xl:h-6
                          2xl:w-13
                          2xl:text-[13px]
                        "
                      >
                        روز {dayNumber}
                      </div>
                    </div>

                    <span className="text-[12px] font-vazirmatn font-medium text-slate-500">
                      {total} تست
                    </span>
                  </div>

                  {/* Carry-over from previous day */}
                  {carryoversByDay[dayNumber]?.length > 0 && (
                    <div className="mb-2 rounded-xl border border-amber-400/10 bg-amber-400/[0.045] px-2.5 py-2">
                      <div className="mb-1.5 text-[9px] font-vazirmatn font-bold text-amber-300/80">
                        باقی‌مانده از روز قبل
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {carryoversByDay[dayNumber].map((carryover) => (
                          <CarryOverCard
                            key={carryover.key}
                            subject={carryover.subject}
                            count={carryover.count}
                            onComplete={() =>
                              completeCarryover(carryover.key)
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Parts */}
                  <div className="grid grid-cols-1 gap-1.5 2xl:gap-1">
                    {parts.map((part, partIndex) => {
                      const key = `day-${dayNumber}-part-${partIndex}`;

                      return (
                        <PartCard
                          key={`${dayNumber}-${partIndex}`}
                          part={part}
                          progress={
                            doneParts[key] ?? {
                              done: false,
                              remaining: 0,
                            }
                          }
                          onClick={(event) =>
                            openProgressPopup(
                              dayNumber,
                              partIndex,
                              event
                            )
                          }
                        />
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* Empty state */}
        {days.length === 0 && !error && (
          <section className="surface-card mx-auto mt-8 flex max-w-xl flex-col items-center p-6 text-center sm:p-8">
            <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-teal-300/10 text-teal-200 ring-1 ring-teal-300/20">
              <Upload size={22} />
            </div>
            <h2 className="text-lg font-bold text-slate-100">
              برنامه‌ات را از کجا شروع می‌کنی؟
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">
              فایل خروجی برنامه‌ریز را بارگذاری کن، یا یک برنامهٔ تازه بساز و تست‌ها را روزانه پیگیری کن.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link className="btn-primary" href="/planner">
                ساخت برنامهٔ جدید
              </Link>
            </div>
          </section>
        )}

        {/* Footer */}
        {days.length > 0 && (
          <footer className="mt-3 flex items-center justify-between px-2 font-vazirmatn text-[9px] text-slate-600">
            <span>برنامه تست</span>

            <span>
              {days.length} روز · {totalTests} تست
            </span>
          </footer>
        )}
      </div>

      {/* Progress popup */}
      {progressPopup && (
        <div
          className="fixed inset-0 z-50"
          onMouseDown={() => setProgressPopup(null)}
        >
          <div
            className="fixed w-[280px] rounded-2xl border border-white/10 bg-[#101218] p-3 shadow-2xl shadow-black/50"
            style={{
              left: progressPopup.x,
              top: progressPopup.y,
            }}
            dir="rtl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="font-vazirmatn text-sm font-black text-white">
              تست‌های باقی‌مانده
            </div>

            <div className="mt-1 font-vazirmatn text-[10px] text-slate-500">
              چند تست از این بخش را امروز انجام ندادی؟
            </div>

            <input
              ref={remainingInputRef}
              type="number"
              min={0}
              step={1}
              value={progressPopup.value}
              onChange={(event) =>
                setProgressPopup((current) =>
                  current
                    ? {
                        ...current,
                        value: event.target.value,
                      }
                    : null
                )
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  saveProgress();
                }

                if (event.key === "Escape") {
                  setProgressPopup(null);
                }
              }}
              className="mt-3 w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2.5 text-center font-vazirmatn text-lg font-black text-white outline-none focus:border-emerald-400/30 focus:ring-2 focus:ring-emerald-400/10"
            />

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setProgressPopup(null)}
                className="flex-1 rounded-xl bg-white/[0.06] px-3 py-2 font-vazirmatn text-[10px] font-bold text-slate-400 transition hover:bg-white/[0.09]"
              >
                انصراف
              </button>

              <button
                type="button"
                onClick={saveProgress}
                className="flex-1 rounded-xl bg-emerald-500/15 px-3 py-2 font-vazirmatn text-[10px] font-black text-emerald-300 transition hover:bg-emerald-500/20"
              >
                ثبت
              </button>
            </div>

            {doneParts[
              `day-${progressPopup.dayNumber}-part-${progressPopup.partIndex}`
            ]?.done && (
              <button
                type="button"
                onClick={markAsNotDone}
                className="mt-2 w-full rounded-xl px-3 py-1.5 font-vazirmatn text-[9px] font-bold text-slate-500 transition hover:bg-white/[0.04] hover:text-slate-300"
              >
                علامت‌گذاری به عنوان انجام‌نشده
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
