"use client";

import { useMemo, useState } from "react";

import { FileUploader } from "@/app/components/FileUploader";
import { StatsGrid } from "@/app/components/StatsGrid";
import { TagFilter } from "@/app/components/TagFilter";
import { TagStatistics } from "@/app/components/TagStatistics";
import { SessionTable } from "@/app/components/SessionTable";

import { parseCSV } from "@/app/lib/parser";
import { calculateStats } from "@/app/lib/statistics";

import type { Session } from "@/app/lib/types";

export default function Home() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [excludedTags, setExcludedTags] = useState<string[]>([]);

  const filteredSessions = useMemo(
    () =>
      sessions.filter(
        (session) => !excludedTags.includes(session.name)
      ),
    [sessions, excludedTags]
  );

  const stats = useMemo(
    () => calculateStats(filteredSessions),
    [filteredSessions]
  );

  function handleFile(file: File) {
    const reader = new FileReader();

    reader.onload = () => {
      const content = String(reader.result ?? "");

      if (file.name.toLowerCase().endsWith(".csv")) {
        setSessions(parseCSV(content));
      }

      // Reset excluded tags when a new file is loaded
      setExcludedTags([]);
    };

    reader.readAsText(file);
  }

  return (
    <div
      dir="rtl"
      className="app-page"
    >
      <div className="page-container">
        <header className="page-intro">
          <p className="page-eyebrow">تحلیل و پیگیری</p>
          <h1 className="page-title">گزارش روند مطالعه</h1>
          <p className="page-description">
            فایل ثبت مطالعه‌ات را بارگذاری کن تا زمان، تداوم و روند درس‌ها را بررسی کنی.
          </p>
        </header>
        {sessions.length === 0 ? (
          <section className="surface-card p-4 sm:p-6">
            <FileUploader onFile={handleFile} />
          </section>
        ) : (
          <>
            <TagFilter
              sessions={sessions}
              excludedTags={excludedTags}
              onChange={setExcludedTags}
            />

            <StatsGrid stats={stats} />

            <TagStatistics
              sessions={filteredSessions}
              totalSeconds={stats.totalSeconds}
            />


            <SessionTable
              sessions={filteredSessions}
              dailyStats={stats.daily}
            />

          </>
        )}
      </div>
    </div>
  );
}