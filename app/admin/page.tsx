'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AdminPlanSync, { type SyncedProgress } from '@/components/AdminPlanSync';
import { generatePlan, type PlannerConfig } from '@/app/lib/planner';

const PLANNER_STORAGE_KEY = 'study-planner-config';
const CACHE_KEY = 'test-plan-output-cache';
const DONE_KEY = 'test-plan-done-cache';
const CARRYOVER_DONE_KEY = 'test-plan-carryover-done-cache';

export default function AdminPage() {
  const [plan, setPlan] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PLANNER_STORAGE_KEY);
      if (!saved) {
        // Read browser-only planner state after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMessage('برای ذخیرهٔ برنامه، ابتدا آن را در برنامه‌ریز بسازید.');
        return;
      }

      const parsed: unknown = JSON.parse(saved);
      const config =
        parsed && typeof parsed === 'object' && 'config' in parsed
          ? parsed.config
          : parsed;
      if (
        !config ||
        typeof config !== 'object' ||
        !('subjects' in config) ||
        !('schedule' in config)
      ) {
        throw new Error('پیکربندی برنامه معتبر نیست.');
      }
      setPlan(generatePlan(config as PlannerConfig));
      setMessage('');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'خواندن برنامهٔ ذخیره‌شده انجام نشد.',
      );
    }
  }, []);

  function cacheLoadedPlan(snapshot: {
    plan: string;
    progress: SyncedProgress;
  }) {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        text: snapshot.plan,
        fileName: 'برنامهٔ خصوصی مدیر',
        savedAt: Date.now(),
      }),
    );
    localStorage.setItem(DONE_KEY, JSON.stringify(snapshot.progress.doneParts));
    localStorage.setItem(
      CARRYOVER_DONE_KEY,
      JSON.stringify(snapshot.progress.doneCarryovers),
    );
    setMessage('برنامه برای نمایشگر همین دستگاه بارگذاری شد.');
  }

  return (
    <div className="page-container py-6 sm:py-8" dir="rtl">
      <header className="page-intro mb-6 px-1 pb-4">
        <p className="page-eyebrow">مدیریت</p>
        <h1 className="page-title text-2xl">فضای خصوصی مدیر</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          برنامه را بین دستگاه‌ها منتشر کنید یا برنامه و پیشرفت ذخیره‌شده را بارگذاری کنید.
        </p>
      </header>

      {message && (
        <p className="mb-4 rounded-xl border border-white/10 bg-white/[.04] px-4 py-3 text-sm text-slate-300" role="status">
          {message}
        </p>
      )}

      <AdminPlanSync mode="save" plan={plan} />
      <AdminPlanSync mode="load" onLoad={cacheLoadedPlan} />

      <Link href="/" className="btn-secondary mt-2">
        بازگشت به نمایشگر برنامه
      </Link>
    </div>
  );
}
