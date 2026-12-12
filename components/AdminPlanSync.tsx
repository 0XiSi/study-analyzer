'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, LockKeyhole, Upload } from 'lucide-react';

const SECRET_KEY = 'study-admin-plan-secret';
const PENDING_KEY = 'study-admin-plan-pending';
const SYNC_ENABLED_KEY = 'study-admin-plan-enabled';

export type SyncedProgress = {
  doneParts: Record<string, { done: boolean; remaining: number }>;
  doneCarryovers: Record<string, boolean>;
};

type Snapshot = {
  plan: string;
  progress: SyncedProgress;
};

type Props = {
  mode: 'save' | 'load';
  plan?: string;
  progress?: SyncedProgress;
  onLoad?: (snapshot: Snapshot) => void;
  hidden?: boolean;
};

export default function AdminPlanSync({
  mode,
  plan = '',
  progress = { doneParts: {}, doneCarryovers: {} },
  onLoad,
  hidden = false,
}: Props) {
  const [secret, setSecret] = useState('');
  const [remember, setRemember] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [syncEnabled, setSyncEnabled] = useState(false);
  const [syncReady, setSyncReady] = useState(false);
  const lastSnapshot = useRef('');
  const autoLoadStarted = useRef(false);
  const sendQueue = useRef<Promise<unknown>>(Promise.resolve());
  const onLoadRef = useRef(onLoad);

  useEffect(() => {
    onLoadRef.current = onLoad;
  }, [onLoad]);

  useEffect(() => {
    const saved = localStorage.getItem(SECRET_KEY);
    const currentSession = sessionStorage.getItem(SECRET_KEY);
    if (saved) {
      // Browser-only credentials are restored after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSecret(saved);
      setRemember(true);
    } else if (currentSession) {
      setSecret(currentSession);
    }
    if (mode === 'load' && localStorage.getItem(SYNC_ENABLED_KEY) === 'true') {
      // Restore the opt-in background sync preference after hydration.
      setSyncEnabled(true);
    }
  }, [mode]);

  const rememberSecret = useCallback((value: string) => {
    sessionStorage.setItem(SECRET_KEY, value);
    if (remember) localStorage.setItem(SECRET_KEY, value);
    else localStorage.removeItem(SECRET_KEY);
  }, [remember]);

  const sendSnapshot = useCallback(async (snapshot: Snapshot, key: string) => {
    const serialized = JSON.stringify(snapshot);
    localStorage.setItem(PENDING_KEY, serialized);
    if (!navigator.onLine) {
      setStatus('اینترنت در دسترس نیست؛ تغییرات برای همگام‌سازی ذخیره شد.');
      return false;
    }

    try {
      const request = sendQueue.current.catch(() => undefined).then(() =>
        fetch('/api/admin-plan', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: serialized,
          cache: 'no-store',
        }),
      );
      sendQueue.current = request;
      const response = await request;

      if (!response.ok) {
        if (response.status >= 500) {
          setStatus('همگام‌سازی موقتاً ناموفق بود؛ تغییرات برای تلاش دوباره نگه داشته شد.');
          return false;
        }
        setStatus(
          response.status === 401
            ? 'کلید مدیر معتبر نیست.'
            : 'همگام‌سازی انجام نشد. تنظیم ADMIN_PLAN_SECRET و دسترسی سرور را بررسی کنید.',
        );
        return false;
      }

      if (localStorage.getItem(PENDING_KEY) === serialized) {
        localStorage.removeItem(PENDING_KEY);
        lastSnapshot.current = serialized;
        setStatus('پیشرفت با فضای خصوصی مدیر همگام شد.');
      } else {
        setStatus('در حال همگام‌سازی تازه‌ترین تغییرات…');
      }
      localStorage.setItem(SYNC_ENABLED_KEY, 'true');
      setSyncReady(true);
      return true;
    } catch {
      setStatus('اتصال برقرار نشد؛ تغییرات برای همگام‌سازی ذخیره شد.');
      return false;
    }
  }, []);

  const loadSnapshot = useCallback(async (key: string) => {
    setBusy(true);
    setStatus('');
    rememberSecret(key);

    try {
      const response = await fetch('/api/admin-plan', {
        headers: { Authorization: `Bearer ${key}` },
        cache: 'no-store',
      });
      const data = await response.json();

      if (!response.ok) {
        setStatus(
          response.status === 404
            ? 'هنوز برنامه‌ای در فضای خصوصی ذخیره نشده است.'
            : response.status === 401
              ? 'کلید مدیر معتبر نیست.'
              : 'بارگذاری برنامه انجام نشد. تنظیم ADMIN_PLAN_SECRET سرور را بررسی کنید.',
        );
        return;
      }

      if (typeof data.plan !== 'string' || !data.progress) {
        setStatus('دادهٔ برنامهٔ همگام‌شده معتبر نیست.');
        return;
      }

      const snapshot: Snapshot = {
        plan: data.plan,
        progress: {
          doneParts: data.progress.doneParts ?? {},
          doneCarryovers: data.progress.doneCarryovers ?? {},
        },
      };
      lastSnapshot.current = JSON.stringify(snapshot);
      localStorage.removeItem(PENDING_KEY);
      localStorage.setItem(SYNC_ENABLED_KEY, 'true');
      onLoadRef.current?.(snapshot);
      setSyncEnabled(true);
      setSyncReady(true);
      setStatus('برنامه و پیشرفت بارگذاری شد؛ تغییرات بعدی خودکار همگام می‌شوند.');
    } catch {
      setStatus('اتصال برقرار نشد؛ برای بارگذاری برنامه به اینترنت نیاز است.');
    } finally {
      setBusy(false);
    }
  }, [rememberSecret]);

  useEffect(() => {
    if (
      mode !== 'load' ||
      !secret ||
      !syncEnabled ||
      !navigator.onLine ||
      autoLoadStarted.current
    ) {
      return;
    }
    autoLoadStarted.current = true;
    const pending = localStorage.getItem(PENDING_KEY);
    if (pending) {
      try {
        const queued = JSON.parse(pending) as Snapshot;
        window.setTimeout(() => {
          void sendSnapshot(queued, secret);
        }, 0);
        return;
      } catch {
        localStorage.removeItem(PENDING_KEY);
      }
    }
    window.setTimeout(() => {
      void loadSnapshot(secret);
    }, 0);
  }, [mode, secret, syncEnabled, loadSnapshot, sendSnapshot]);

  useEffect(() => {
    if (mode !== 'load' || !syncEnabled || !secret || !plan) return;
    const snapshot: Snapshot = { plan, progress };
    const serialized = JSON.stringify(snapshot);
    if (serialized === lastSnapshot.current) return;

    if (!syncReady) {
      if (!navigator.onLine) localStorage.setItem(PENDING_KEY, serialized);
      return;
    }

    const timeout = window.setTimeout(() => {
      void sendSnapshot(snapshot, secret);
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [mode, syncEnabled, syncReady, secret, plan, progress, sendSnapshot]);

  useEffect(() => {
    const handleOnline = () => {
      const pending = localStorage.getItem(PENDING_KEY);
      if (!secret || !syncEnabled) return;
      if (!pending) {
        if (mode === 'load') void loadSnapshot(secret);
        return;
      }
      try {
        void sendSnapshot(JSON.parse(pending) as Snapshot, secret);
      } catch {
        localStorage.removeItem(PENDING_KEY);
        setStatus('اطلاعات همگام‌سازی آفلاین قابل خواندن نبود.');
      }
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [mode, secret, syncEnabled, sendSnapshot, loadSnapshot]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = secret.trim();
    if (!key) {
      setStatus('کلید مدیر را وارد کنید.');
      return;
    }
    if (mode === 'save' && !plan.trim()) {
      setStatus('ابتدا یک برنامهٔ معتبر بسازید.');
      return;
    }

    rememberSecret(key);
    setStatus('');
    setBusy(true);
    setSyncEnabled(true);
    localStorage.setItem(SYNC_ENABLED_KEY, 'true');
    try {
      if (mode === 'save') {
        const saved = await sendSnapshot(
          { plan, progress: { doneParts: {}, doneCarryovers: {} } },
          key,
        );
        if (saved) setStatus('برنامه در فضای خصوصی مدیر ذخیره شد.');
      } else {
        await loadSnapshot(key);
      }
    } finally {
      setBusy(false);
    }
  }

  if (hidden) return null;

  return (
    <section className="surface-card mb-5 p-4 sm:p-5">
      <div className="mb-3 flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-300/10 text-teal-200">
          <LockKeyhole size={18} />
        </span>
        <div>
          <h2 className="font-bold text-slate-100">
            فضای خصوصی مدیر
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            {mode === 'save'
              ? 'برنامه را با کلید محرمانهٔ مدیر بین دستگاه‌ها در دسترس قرار دهید.'
              : 'برنامه و پیگیری انجام تست‌ها را با کلید مدیر از فضای خصوصی دریافت کنید.'}
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <label className="field-label" htmlFor={`admin-secret-${mode}`}>
            کلید محرمانهٔ مدیر
          </label>
          <input
            id={`admin-secret-${mode}`}
            type="password"
            autoComplete="current-password"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            className="field-input"
            placeholder="کلید تنظیم‌شده در Vercel"
            required
          />
          <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="accent-teal-400"
            />
            ذخیرهٔ کلید روی همین دستگاه
          </label>
        </div>
        <button
          type="submit"
          disabled={busy || (mode === 'save' && !plan.trim())}
          className="btn-primary min-h-11 self-end"
        >
          {mode === 'save' ? <Upload size={16} /> : <Download size={16} />}
          {busy
            ? 'در حال انجام…'
            : mode === 'save'
              ? 'ذخیرهٔ برنامهٔ مدیر'
              : 'بارگذاری برنامهٔ مدیر'}
        </button>
      </form>

      <p className="mt-3 text-xs leading-5 text-slate-400" role="status" aria-live="polite">
        {status || 'این بخش فقط برای دارندهٔ کلید محرمانه فعال است.'}
      </p>
    </section>
  );
}
