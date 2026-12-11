'use client';

import {
  type ChangeEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Download,
  FileUp,
  Plus,
  Save,
  Trash2,
  WandSparkles,
  Copy,
  BookOpen,
  CalendarDays,
  FileText,
  Send,
} from 'lucide-react';
import {
  generatePlan,
  type PlannerConfig,
  type SubjectConfig,
} from '@/app/lib/planner';
import LivelyButton from "@/components/TutorialButton";
import Link from "next/link";
import FirstVisitDialog from "@/components/TutorialDialog";

const starter: PlannerConfig = {
  days: 5,
  subjects: {
    calculus: {
      name: 'حسابان',
      ranges: [
        { range: '1724-1800', step: 2 },
        { range: '1459-1511', step: 2 },
      ],
    },
    physics: { name: 'فیزیک', ranges: [{ range: '850-1010', step: 2 }] },
    chemistry: { name: 'شیمی', ranges: [{ range: '155-256', step: 1 }] },
    geometry: { name: 'هندسه', ranges: [{ range: '783-888', step: 1 }] },
  },
  schedule: [
    { subject: 'calculus' },
    { subject: 'physics' },
    { one_of: ['chemistry', 'geometry'] },
  ],
};

type RangeDraft = { range: string; step: string };

type SubjectDraft = {
  id: string;
  name: string;
  ranges: RangeDraft[];
};

const toDraft = (id: string, subject: SubjectConfig): SubjectDraft => {
  const ranges: RangeDraft[] = Array.isArray(subject.ranges)
    ? subject.ranges.map((item) => ({
        range: item.range,
        step: String(item.step ?? 1),
      }))
    : (Array.isArray(subject.range)
        ? subject.range
        : subject.range
          ? [subject.range]
          : subject.start !== undefined && subject.end !== undefined
            ? [`${subject.start}-${subject.end}`]
            : [''])
      .map((range) => ({
        range,
        step: String(subject.step ?? 1),
      }));

  return {
    id,
    name: subject.name,
    ranges: ranges.length ? ranges : [{ range: '', step: String(subject.step ?? 1) }],
  };
};

const RETURNED_OUTPUT_KEY = 'study-planner-returned-output';
const PLANNER_STORAGE_KEY = 'study-planner-config';

type SavedPlannerState = {
  config: PlannerConfig;
  selected: string;
  draft: SubjectDraft;
};

function decodeBase64Utf8(encoded: string): string {
  const binary = window.atob(decodeURIComponent(encoded));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export default function PlannerPage() {
  const [config, setConfig] = useState<PlannerConfig>(starter);
  const [returnedOutput, setReturnedOutput] = useState('');
  const [selected, setSelected] = useState(
    Object.keys(starter.subjects)[0],
  );
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<SubjectDraft>(
    toDraft('calculus', starter.subjects.calculus),
  );
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [groupSelection, setGroupSelection] = useState<string[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PLANNER_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (
          parsed &&
          typeof parsed === 'object' &&
          'config' in parsed &&
          'selected' in parsed &&
          'draft' in parsed
        ) {
          const saved = parsed as SavedPlannerState;
          // Read browser-only state after hydration to keep server and client markup aligned.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setConfig(saved.config);
          setSelected(saved.selected);
          setDraft(saved.draft);
        } else if (
          parsed &&
          typeof parsed === 'object' &&
          'subjects' in parsed &&
          'schedule' in parsed
        ) {
          const savedConfig = parsed as PlannerConfig;
          const id = Object.keys(savedConfig.subjects)[0] ?? '';
          setConfig(savedConfig);
          setSelected(id);
          if (id) setDraft(toDraft(id, savedConfig.subjects[id]));
        }
      }
    } catch {
      setError('خواندن پیکربندی ذخیره‌شده امکان‌پذیر نبود.');
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;

    try {
      const saved: SavedPlannerState = { config, selected, draft };
      localStorage.setItem(PLANNER_STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError('ذخیرهٔ خودکار پیکربندی در این مرورگر انجام نشد.');
    }
  }, [config, selected, draft, storageReady]);

  function countTestsInRange(range: string, step: string | number) {
    const match = range.match(/^\s*(-?\d+)\s*-\s*(-?\d+)\s*$/);

    if (!match) return 0;

    const start = Number(match[1]);
    const end = Number(match[2]);
    const stepValue = Math.abs(Number(step));

    if (!stepValue || !Number.isFinite(stepValue)) return 0;

    return Math.floor(Math.abs(end - start) / stepValue) + 1;
  }

  const generated = useMemo(() => {
    try {
      return { output: generatePlan(config), error: '' };
    } catch (e) {
      return {
        output: '',
        error:
          e instanceof Error
            ? e.message
            : 'پیکربندی برنامه معتبر نیست.',
      };
    }
  }, [config]);

  // A plan returned from the viewer takes precedence until config is edited.
  const output = returnedOutput || generated.output;
  const visibleError = generated.error || error;

  useEffect(() => {
    try {
      const prefix = '#plan=';
      let incoming = '';

      if (window.location.hash.startsWith(prefix)) {
        incoming = decodeBase64Utf8(window.location.hash.slice(prefix.length));

        if (!incoming.trim() || !/^\s*\d+\s{2,}/m.test(incoming)) {
          throw new Error('Invalid output.txt content');
        }

        sessionStorage.setItem(RETURNED_OUTPUT_KEY, incoming);
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search,
        );
      } else {
        // Keep a returned plan available after refresh in this tab.
        incoming = sessionStorage.getItem(RETURNED_OUTPUT_KEY) ?? '';
      }

      if (incoming) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setReturnedOutput(incoming);
        setError('');
        setNotice('خروجی فعلی از نمایشگر مطالعه به استودیو برگشت داده شد.');
      }
    } catch {
      sessionStorage.removeItem(RETURNED_OUTPUT_KEY);
      setError('خواندن خروجی برگشتی ناموفق بود.');
    }
  }, []);

  function setConfigAndResetOutput(nextConfig: PlannerConfig) {
    setReturnedOutput('');
    sessionStorage.removeItem(RETURNED_OUTPUT_KEY);
    setConfig(nextConfig);
  }

  function updateSubjectDraft(id: string) {
    setSelected(id);
    setDraft(toDraft(id, config.subjects[id]));
  }

  function updateSubjectRanges(ranges: RangeDraft[]) {
    const nextDraft = { ...draft, ranges };
    setDraft(nextDraft);

    const currentSubject = config.subjects[selected];
    if (!currentSubject) return;

    setConfigAndResetOutput({
      ...config,
      subjects: {
        ...config.subjects,
        [selected]: {
          ...currentSubject,
          ranges: ranges.map((item) => ({
            range: item.range.trim(),
            step: Number(item.step),
          })),
        },
      },
    });
  }

  function saveSubject() {
    const id = draft.id.trim();

    if (!id || !draft.name.trim()) {
      setError('شناسه و نام نمایشی درس الزامی است.');
      return;
    }

    const ranges = draft.ranges.map((item) => ({
      range: item.range.trim(),
      step: Number(item.step),
    }));

    if (!ranges.length || ranges.some((item) => !item.range)) {
      setError('برای هر ردیف یک بازه وارد کنید؛ مثلاً 1724-1800.');
      return;
    }

    const invalidRange = ranges.find(
      (item) => !/^\d+\s*[-–—]\s*\d+$/.test(item.range),
    );
    if (invalidRange) {
      setError(`بازهٔ «${invalidRange.range}» معتبر نیست. از قالب 1724-1800 استفاده کنید.`);
      return;
    }

    const invalidStep = ranges.find(
      (item) => !Number.isInteger(item.step) || item.step <= 0,
    );
    if (invalidStep) {
      setError('گام هر بازه باید یک عدد صحیح بزرگ‌تر از صفر باشد.');
      return;
    }

    const next = { ...config.subjects };

    if (id !== selected && id in next) {
      setError('این شناسه قبلاً برای درس دیگری استفاده شده است.');
      return;
    }

    if (id !== selected) delete next[selected];

    next[id] = {
      name: draft.name.trim(),
      ranges,
    };

    setConfigAndResetOutput({
      ...config,
      subjects: next,
      schedule: config.schedule.map((item) =>
        'subject' in item
          ? { subject: item.subject === selected ? id : item.subject }
          : {
              one_of: item.one_of.map((subjectId) =>
                subjectId === selected ? id : subjectId,
              ),
            },
      ),
    });

    setSelected(id);
    setDraft({ ...draft, id });
    setError('');
    setNotice('تغییرات درس ذخیره شد.');
  }

  function addSubject() {
    const id = newId.trim();

    if (!id || !newName.trim() || id in config.subjects) {
      setError('یک شناسهٔ یکتا و نام برای درس جدید وارد کنید.');
      return;
    }

    const subject = { name: newName.trim(), ranges: [{ range: '1-20', step: 1 }] };

    setConfigAndResetOutput({
      ...config,
      subjects: { ...config.subjects, [id]: subject },
    });
    setSelected(id);
    setDraft(toDraft(id, subject));
    setNewId('');
    setNewName('');
    setError('');
    setNotice('درس اضافه شد. پیش از ساخت برنامه، بازه‌های تست آن را ویرایش کنید.');
  }

  function removeSubject(id: string) {
    const subjects = { ...config.subjects };
    delete subjects[id];

    const schedule = config.schedule
      .map((item) =>
        'subject' in item
          ? item
          : { one_of: item.one_of.filter((subjectId) => subjectId !== id) },
      )
      .filter((item) =>
        'subject' in item
          ? item.subject !== id
          : item.one_of.length > 0 && item.one_of.length > 1,
      );

    setConfigAndResetOutput({ ...config, subjects, schedule });

    const nextId = Object.keys(subjects)[0];
    if (nextId) {
      updateSubjectDraft(nextId);
    } else {
      setSelected('');
      setDraft({ id: '', name: '', ranges: [{ range: '', step: '1' }] });
    }

    setError('');
    setNotice('درس حذف شد.');
  }

  function addRegular(id: string) {
    if (
      !id ||
      config.schedule.some((item) =>
        'subject' in item ? item.subject === id : item.one_of.includes(id),
      )
    ) {
      setError('این درس از قبل در ترتیب برنامه وجود دارد.');
      return;
    }

    setConfigAndResetOutput({
      ...config,
      schedule: [...config.schedule, { subject: id }],
    });
    setError('');
    setNotice('درس به ترتیب برنامه اضافه شد.');
  }

  function addGroup() {
    if (groupSelection.length < 2) {
      setError('برای گروه «یکی از این درس‌ها»، دست‌کم دو درس انتخاب کنید.');
      return;
    }

    const already = config.schedule.flatMap((item) =>
      'subject' in item ? [item.subject] : item.one_of,
    );

    if (groupSelection.some((id) => already.includes(id))) {
      setError('هر درس فقط یک‌بار می‌تواند در ترتیب برنامه قرار بگیرد.');
      return;
    }

    setConfigAndResetOutput({
      ...config,
      schedule: [...config.schedule, { one_of: groupSelection }],
    });
    setGroupSelection([]);
    setError('');
    setNotice('گروه به ترتیب برنامه اضافه شد.');
  }

  function removeSchedule(index: number) {
    setConfigAndResetOutput({
      ...config,
      schedule: config.schedule.filter((_, i) => i !== index),
    });
    setError('');
    setNotice('مورد از ترتیب برنامه حذف شد.');
  }

  function download(
    filename: string,
    content: string,
    type = 'text/plain;charset=utf-8',
  ) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function importConfig(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PlannerConfig;
        setConfigAndResetOutput(parsed);
        const id = Object.keys(parsed.subjects)[0];
        if (id) {
          setSelected(id);
          setDraft(toDraft(id, parsed.subjects[id]));
        }
        setError('');
        setNotice('فایل پیکربندی وارد شد.');
      } catch {
        setError('فایل JSON پیکربندی معتبر نیست.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  //const VIEWER_URL = 'http://localhost:3000';
  // برای انتشار، خط بالا را با نشانی سایت جایگزین کنید:
   const VIEWER_URL = 'https://study-analyzer-one.vercel.app';

  function openInViewer() {
    if (!output || visibleError) return;

    // کدگذاری UTF-8 برای پشتیبانی از متن فارسی
    const bytes = new TextEncoder().encode(output);
    let binary = '';

    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }

    const encoded = btoa(binary);

    window.open(
      `${VIEWER_URL}#plan=${encodeURIComponent(encoded)}`,
      '_blank',
      'noopener,noreferrer',
    );

    fetch("/api/plans", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ plan: output }),
    }).catch((error) => {
      console.error("Plan analytics save failed:", error);
    });

    setNotice('برنامه برای نمایشگر مطالعه ارسال شد.');
  }

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(output);
      setError('');
      setNotice('خروجی در کلیپ‌بورد کپی شد.');
    } catch {
      setError('دسترسی به کلیپ‌بورد ممکن نیست؛ از گزینهٔ دانلود فایل استفاده کنید.');
    }
  }

  const scheduledIds = config.schedule.flatMap((item) =>
    'subject' in item ? [item.subject] : item.one_of,
  );

  return (
    <main
  dir="rtl"
  lang="fa"
  className="box-border min-h-[100dvh] w-full min-w-0 max-w-full overflow-x-hidden bg-[#080d18] font-vazirmatn text-slate-100"
><FirstVisitDialog/>
  <div className="box-border mx-auto w-full min-w-0 max-w-[1500px] px-3 py-4 pb-28 sm:px-6 sm:py-6 sm:pb-28 lg:px-8">
        <header className="mb-7 flex min-w-0 flex-col justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-center">
          <div className="flex items-center gap-3 sm:gap-4">
  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/25 sm:h-12 sm:w-12">
    <WandSparkles size={22} />
  </div>

  <div className="min-w-0">
    <p className="text-xs font-semibold tracking-wide text-blue-300">
      سامانهٔ مطالعه
    </p>

    <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-3xl">
      برنامه‌ریز کنکور
    </h1>

    <p className="mt-1 text-xs leading-6 text-slate-400 sm:text-sm">
      نوشتن برنامه مطالعه در کمترین زمان بطور بهینه{' '}
    </p>
  </div>
</div>

          <div className="grid w-full min-w-0 grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap">
   <Link href={"https://www.aparat.com/v/nuc77z5"} target="_blank">
     <LivelyButton>
      آموزش استفاده
    </LivelyButton>
   </Link>

  <span className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200">
    ذخیرهٔ خودکار فعال است
  </span>

  <button
    onClick={() => importRef.current?.click()}
    className="btn-secondary w-full sm:w-auto"
  >
    <FileUp size={16} /> ورود فایل JSON
  </button>

  <input
    ref={importRef}
    type="file"
    accept=".json,application/json"
    className="hidden"
    onChange={importConfig}
  />

  <button
    onClick={() =>
      download(
        'planner-config.json',
        JSON.stringify(config, null, 2),
        'application/json',
      )
    }
    className="btn-secondary w-full sm:w-auto"
  >
    <Download size={16} /> خروجی پیکربندی
  </button>
</div>
        </header>

        {(visibleError || notice) && (
          <div
            className={`mb-5 rounded-xl border px-4 py-3 text-sm ${
              visibleError
                ? 'border-rose-400/25 bg-rose-400/10 text-rose-200'
                : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200'
            }`}
            role="status"
          >
            {visibleError || notice}
            <button
              className="float-left mr-3 opacity-70"
              aria-label="بستن پیام"
              onClick={() => {
                setError('');
                setNotice('');
              }}
            >
              ×
            </button>
          </div>
        )}



        <div className="grid w-full min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)]">
          <div className="w-full min-w-0 space-y-6">
          <section className="mb-6 grid w-full min-w-0 grid-cols-[repeat(2,minmax(0,1fr))] gap-2 sm:gap-3 lg:grid-cols-3">
          <Stat
            icon={<CalendarDays size={18} />}
            label="روزهای برنامه"
            value={String(config.days)}
          />
          <Stat
            icon={<BookOpen size={18} />}
            label="تعداد کل درس‌ها"
            value={String(Object.keys(config.subjects).length)}
          />
          <Stat
            icon={<FileText size={18} />}
            label="تعداد دروس در یک روز"
            value={String(config.schedule.length)}
          />
        </section>
            <Panel
              title="تنظیمات برنامه"
              subtitle="تعداد روزهای برنامه را مشخص کنید."
            >
              <label className="field-label" htmlFor="days">
                تعداد روزها
              </label>
              <input
                id="days"
                type="number"
                min={1}
                max={60}
                value={config.days}
                onChange={(event) =>
                  setConfigAndResetOutput({ ...config, days: Number(event.target.value) })
                }
                className="field-input max-w-40"
                dir="ltr"
              />
              <p className="mt-2 text-xs text-slate-500">
                تست‌های هر درس به‌صورت متوازن بین تمام روزها تقسیم می‌شوند.
              </p>
            </Panel>

            <Panel
              title="درس‌ها"
              subtitle="برای ویرایش بازه‌ها و گام تست، یک درس را انتخاب کنید."
            >
              <div className="mb-4 flex flex-wrap gap-2">
                {Object.entries(config.subjects).map(([id, subject]) => (
                  <button
                    key={id}
                    onClick={() => updateSubjectDraft(id)}
                    className={`rounded-xl border px-3 py-2 text-sm transition ${
                      selected === id
                        ? 'border-blue-400/50 bg-blue-500/15 text-blue-200'
                        : 'border-white/10 bg-white/[.025] text-slate-300 hover:bg-white/[.06]'
                    }`}
                  >
                    {subject.name}
                  </button>
                ))}
              </div>

              {selected && config.subjects[selected] ? (
                <div className="box-border w-full min-w-0 max-w-full rounded-2xl border border-white/10 bg-[#0b1220] p-3 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-xs text-slate-500">شناسهٔ درس</p>
                      <input
                        value={draft.id}
                        onChange={(event) =>
                          setDraft({ ...draft, id: event.target.value })
                        }
                        className="mt-1 w-full bg-transparent text-sm font-semibold text-slate-200 outline-none"
                        dir="ltr"
                      />
                    </div>

                    <button
                      aria-label="حذف درس"
                      title="حذف درس"
                      onClick={() => removeSubject(selected)}
                      className="icon-button text-rose-300"
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>

                  <div>
                    <label className="field-label">نام نمایشی درس</label>
                    <input
                      value={draft.name}
                      onChange={(event) =>
                        setDraft({ ...draft, name: event.target.value })
                      }
                      className="field-input"
                      placeholder="مثلاً حسابان"
                    />

                    {/* Subject total */}
                    <p className="mt-1.5 text-xs font-vazirmatn text-slate-400">
                      مجموع تست‌های این درس:{' '}
                      <span className="font-bold tabular-nums text-blue-300">
                        {draft.ranges.reduce(
                          (total, range) =>
                            total + countTestsInRange(range.range, range.step),
                          0
                        )}
                      </span>{' '}
                      تست
                    </p>
                  </div>

                  <div className="mt-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <label className="field-label mb-0 min-w-0 break-words">
                        بازه‌های تست و گام هر بازه
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          updateSubjectRanges([
                            ...draft.ranges,
                            { range: '', step: '1' },
                          ])
                        }
                        className="btn-secondary"
                      >
                        <Plus size={15} /> افزودن بازه
                      </button>
                    </div>

                    <div className="space-y-2">
                      {draft.ranges.map((range, index) => {
                        const testCount = countTestsInRange(range.range, range.step);

                        return (
                          <div
                            key={index}
                            className="grid min-w-0 items-end gap-3 rounded-xl border border-white/10 bg-white/[.02] p-3 min-[420px]:grid-cols-[minmax(0,1fr)_92px_auto] sm:grid-cols-[minmax(0,1fr)_112px_auto]"
                          >
                            <div className="min-w-0">
                              <label className="field-label">
                                بازهٔ {index + 1}
                                <span className="mr-1.5 text-blue-300">
                                  ({testCount} تست)
                                </span>
                              </label>

                              <input
                                value={range.range}
                                onChange={(event) =>
                                  updateSubjectRanges(
                                    draft.ranges.map((item, itemIndex) =>
                                      itemIndex === index
                                        ? { ...item, range: event.target.value }
                                        : item
                                    ),
                                  )
                                }
                                className="field-input"
                                placeholder="1724-1800"
                                dir="ltr"
                              />
                            </div>

                            <div>
                              <label className="field-label">گام این بازه</label>
                              <input
                                type="number"
                                min={1}
                                step={1}
                                value={range.step}
                                onChange={(event) =>
                                  updateSubjectRanges(
                                    draft.ranges.map((item, itemIndex) =>
                                      itemIndex === index
                                        ? { ...item, step: event.target.value }
                                        : item
                                    ),
                                  )
                                }
                                className="field-input"
                                dir="ltr"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                updateSubjectRanges(
                                  draft.ranges.filter(
                                    (_, itemIndex) => itemIndex !== index
                                  ),
                                )
                              }
                              disabled={draft.ranges.length === 1}
                              className="icon-button mb-0.5 disabled:cursor-not-allowed disabled:opacity-30"
                              aria-label={`حذف بازهٔ ${index + 1}`}
                              title="حذف این بازه"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      برای هر بازه، گام مستقل تعیین کنید. مثلاً بازهٔ 100-120 با
                      گام 2، تست‌های 100، 102، 104 و ... را شامل می‌شود.
                    </p>
                  </div>

                  <button onClick={saveSubject} className="btn-primary mt-4">
                    <Save size={16} /> اعمال شناسه و نام درس
                  </button>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  از بخش زیر اولین درس خود را اضافه کنید.
                </p>
              )}

              <div className="mt-4 grid w-full min-w-0 grid-cols-1 gap-2 rounded-2xl border border-dashed border-white/15 p-3 sm:p-4 min-[480px]:grid-cols-2 sm:grid-cols-[minmax(0,.8fr)_minmax(0,1fr)_auto]">
                <input
                  value={newId}
                  onChange={(event) => setNewId(event.target.value)}
                  className="field-input"
                  placeholder="شناسهٔ جدید (مثلاً algebra)"
                  dir="ltr"
                />

                <input
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  className="field-input"
                  placeholder="نام نمایشی درس"
                />

                <button onClick={addSubject} className="btn-secondary">
                  <Plus size={16} /> افزودن درس
                </button>
              </div>
            </Panel>

            <Panel
              title="ترتیب برنامه"
              subtitle="اینجا اولویت درس ها رو مشخص میکنید"
            >
              <div className="space-y-2">
                {config.schedule.map((item, index) => (
                  <div
                    key={`${index}-${'subject' in item ? item.subject : item.one_of.join('-')}`}
                    className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.025] p-3"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/[.06] text-xs text-slate-400">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {'subject' in item
                          ? config.subjects[item.subject]?.name ?? item.subject
                          : item.one_of
                              .map((id) => config.subjects[id]?.name ?? id)
                              .join(' یا ')}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {'subject' in item
                          ? `هر روز · ${item.subject}`
                          : 'یکی از این درس‌ها · دقیقاً یک درس در هر روز'}
                      </p>
                    </div>
                    <button
                      onClick={() => removeSchedule(index)}
                      className="icon-button"
                      aria-label="حذف این مورد از برنامه"
                      title="حذف از برنامه"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                {!config.schedule.length && (
                  <p className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-500">
                    ترتیب برنامه خالی است. یک درس یا گروه «یکی از این درس‌ها» اضافه کنید.
                  </p>
                )}
              </div>

              <div className="mt-4 rounded-2xl bg-[#0b1220] p-4">
                <label className="field-label" htmlFor="regular-subject">
                  افزودن یک درس که هر روز قراره داشته باشمش
                </label>
                <div className="flex flex-col gap-2 min-[420px]:flex-row">
                  <select
                    id="regular-subject"
                    className="field-input"
                    defaultValue=""
                  >
                    <option value="">انتخاب درس…</option>
                    {Object.entries(config.subjects)
                      .filter(([id]) => !scheduledIds.includes(id))
                      .map(([id, subject]) => (
                        <option key={id} value={id}>
                          {subject.name} ({id})
                        </option>
                      ))}
                  </select>
                  <button
                    onClick={() => {
                      const element = document.getElementById(
                        'regular-subject',
                      ) as HTMLSelectElement;
                      addRegular(element.value);
                      element.value = '';
                    }}
                    className="btn-secondary w-full shrink-0 min-[420px]:w-auto"
                  >
                    افزودن
                  </button>
                </div>

                <div className="mt-4">
                  <label className="field-label">
                    با انتخاب هر درس و تایید اونها با دکمه زیر، الگوریتم یکی از درس های انتخاب شده رو بر حسب تعادل برای یک پارت در روز مشخص میکنه
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {Object.entries(config.subjects)
                      .filter(([id]) => !scheduledIds.includes(id))
                      .map(([id, subject]) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300"
                        >
                          <input
                            type="checkbox"
                            checked={groupSelection.includes(id)}
                            onChange={(event) =>
                              setGroupSelection(
                                event.target.checked
                                  ? [...groupSelection, id]
                                  : groupSelection.filter((value) => value !== id),
                              )
                            }
                            className="accent-blue-500"
                          />
                          {subject.name}
                        </label>
                      ))}
                  </div>
                  <button onClick={addGroup} className="btn-secondary mt-3">
                    <Plus size={16} /> افزودن درس‌های انتخاب‌شده به‌صورت یک گروه
                  </button>
                </div>
              </div>
            </Panel>
          </div>

          <div className="w-full min-w-0 max-w-full xl:sticky xl:top-5">
            <section className="box-border w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-blue-400/20 bg-[#0b1220] shadow-2xl shadow-black/20">
              <div className="flex w-full min-w-0 flex-col gap-3 border-b border-white/10 px-3 py-3 sm:px-5 sm:py-4 xl:flex-row xl:items-center xl:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-emerald-400" />
                    <h2 className="font-semibold">پیش‌نمایش خروجی</h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                  </p>
                  {returnedOutput && (
                    <button
                      type="button"
                      onClick={() => {
                        setReturnedOutput('');
                        sessionStorage.removeItem(RETURNED_OUTPUT_KEY);
                        setNotice('پیش‌نمایش به خروجی تولیدشده از تنظیمات فعلی برگشت.');
                      }}
                      className="mt-2 text-xs font-semibold text-blue-300 transition hover:text-blue-200"
                    >
                      نمایش خروجی تولیدشده از تنظیمات
                    </button>
                  )}
                </div>

                <div className="grid w-full min-w-0 grid-cols-1 gap-2 min-[420px]:grid-cols-2 xl:flex xl:w-auto xl:flex-wrap">
                  <button
                    onClick={copyOutput}
                    disabled={!output || !!visibleError}
                    className="btn-secondary w-full xl:w-auto"
                  >
                    <Copy size={15} /> کپی
                  </button>
                  <button
                    onClick={() => download('output.txt', output)}
                    disabled={!output || !!visibleError}
                    className="btn-primary w-full xl:w-auto"
                  >
                    <Download size={15} /> دانلود فایل txt
                  </button>
                  <button
                    onClick={openInViewer}
                    disabled={!output || !!visibleError}
                    className="btn-primary w-full min-[420px]:col-span-2 xl:col-span-1 xl:w-auto"
                  >
                    <Send size={15} /> ارسال به نمایشگر مطالعه
                  </button>
                </div>
              </div>

              <div className="border-b border-white/[.06] bg-[#080d18] px-3 py-3 sm:px-5">
                <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span dir="ltr">output.txt</span>
                  <span>
                    {output
                      ? `${new Blob([output]).size} بایت`
                      : 'خروجی‌ای وجود ندارد'}
                  </span>
                </div>
              </div>

              <pre
                className="block min-h-[300px] w-full min-w-0 max-w-full overflow-x-auto overflow-y-auto p-3 font-mono text-[11px] leading-6 text-slate-200 sm:min-h-[380px] sm:p-5 sm:text-[13px] sm:leading-7"
                dir="ltr"
              >
                {output ||
                  (visibleError
                    ? 'برای ساخت خروجی، خطاهای پیکربندی را برطرف کنید.'
                    : 'برنامهٔ شما در این قسمت نمایش داده می‌شود.')}
              </pre>

              <div className="border-t border-white/10 px-5 py-3 text-xs leading-5 text-slate-500">
              </div>
            </section>

            <div className="mt-4 rounded-xl border border-white/10 bg-white/[.025] p-4">
              <p className="text-sm font-medium text-slate-300">
                نسخهٔ پشتیبان پیکربندی
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                پیکربندی را در مرورگر ذخیره کنید یا برای انتقال به دستگاه دیگر، فایل
                JSON بگیرید. وارد کردن یک پیکربندی، تنظیمات فعلی ویرایشگر را جایگزین
                می‌کند.
              </p>
            </div>
          </div>
        </div>

        <footer className="mt-8 border-t border-white/10 pt-4 text-center text-xs text-slate-600">
          برنامه‌ریز کنکور · با صرف زمان کمتر برنامه بهتر بنویس
          با زدن دکمه ارسال به نمایشگر، برنامه ای که ساختید برای آنالیز ذخیره میشه.
        </footer>
      </div>

      <style jsx global>{`
        main, main *, main *::before, main *::after {
          box-sizing: border-box;
        }

        main > div {
          width: 100%;
          min-width: 0;
          max-width: 100%;
        }

        .field-label {
          display: block;
          margin-bottom: 7px;
          color: #94a3b8;
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.02em;
        }

        .field-input {
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
          max-width: 100%;
          border: 1px solid rgba(148, 163, 184, 0.18);
          border-radius: 10px;
          background: #080d18;
          padding: 10px 12px;
          color: #e2e8f0;
          font-size: 13px;
          font-family: inherit;
          outline: none;
          transition: border-color 0.15s, box-shadow 0.15s;
        }

        .field-input:focus {
          border-color: rgba(96, 165, 250, 0.7);
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12);
        }

        .field-input option {
          background: #0b1220;
        }

        .field-label,
        .btn-primary,
        .btn-secondary,
        .icon-button {
          font-family: inherit;
        }

        .btn-primary,
        .btn-secondary,
        .icon-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          border-radius: 10px;
          font-size: 12px;
          font-weight: 600;
          transition: all 0.15s;
        }

        .btn-primary {
          border: 1px solid rgba(96, 165, 250, 0.35);
          background: #2563eb;
          padding: 10px 13px;
          color: white;
        }

        .btn-primary:hover {
          background: #1d4ed8;
        }

        .btn-primary:disabled {
          cursor: not-allowed;
          opacity: 0.4;
        }

        .btn-secondary {
          border: 1px solid rgba(148, 163, 184, 0.18);
          background: rgba(255, 255, 255, 0.035);
          padding: 9px 11px;
          color: #cbd5e1;
        }

        .btn-secondary:hover {
          border-color: rgba(148, 163, 184, 0.35);
          background: rgba(255, 255, 255, 0.07);
        }

        .icon-button {
          padding: 8px;
          color: #94a3b8;
        }

        .icon-button:hover {
          background: rgba(255, 255, 255, 0.07);
          color: #fda4af;
        }

        .btn-primary,
        .btn-secondary {
          min-width: 0;
          max-width: 100%;
          white-space: normal;
          text-align: center;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .btn-primary svg,
        .btn-secondary svg,
        .icon-button svg {
          flex-shrink: 0;
        }

        @media (max-width: 420px) {
          .btn-primary,
          .btn-secondary {
            min-height: 42px;
            padding: 9px 10px;
          }
        }
      `}</style>
    </main>
  );
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="box-border w-full min-w-0 max-w-full rounded-2xl border border-white/10 bg-[#0e1626] p-3 shadow-xl shadow-black/10 sm:p-5">
      <div className="mb-5">
        <h2 className="break-words font-semibold tracking-tight text-slate-100">{title}</h2>
        <p className="mt-1 break-words text-xs leading-5 text-slate-500">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="box-border w-full min-w-0 max-w-full rounded-2xl border border-white/10 bg-[#0e1626] p-3 sm:p-4">
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2 text-blue-300">
        {icon}
        <span className="min-w-0 break-words text-xs text-slate-500">{label}</span>
      </div>
      <p className="text-2xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}
