'use client';

import { useEffect, useState } from 'react';

const PALETTE_KEY = 'study-site-palette';

const palettes = [
  { name: 'فیروزه‌ای', accent: '#18b8a8', strong: '#0f9f92', soft: '#82e8da', glow: '24,184,168' },
  { name: 'آبی', accent: '#55a7ff', strong: '#2879d0', soft: '#a4d2ff', glow: '85,167,255' },
  { name: 'بنفش', accent: '#b28aff', strong: '#8055d6', soft: '#d3baff', glow: '178,138,255' },
  { name: 'کهربایی', accent: '#f0ad55', strong: '#c27b24', soft: '#ffd08e', glow: '240,173,85' },
  { name: 'صورتی', accent: '#f17cac', strong: '#c44d7b', soft: '#ffb2d0', glow: '241,124,172' },
  { name: 'سبز', accent: '#65c987', strong: '#32985a', soft: '#a7edbd', glow: '101,201,135' },
] as const;

function applyPalette(index: number) {
  const palette = palettes[index];
  const root = document.documentElement;
  root.dataset.palette = String(index);
  root.style.setProperty('--theme-accent', palette.accent);
  root.style.setProperty('--theme-strong', palette.strong);
  root.style.setProperty('--theme-soft', palette.soft);
  root.style.setProperty('--theme-glow', palette.glow);

  for (const prefix of ['teal', 'indigo', 'blue', 'violet', 'sky']) {
    root.style.setProperty(`--color-${prefix}-600`, palette.strong);
    root.style.setProperty(`--color-${prefix}-500`, palette.accent);
    root.style.setProperty(`--color-${prefix}-400`, palette.accent);
    root.style.setProperty(`--color-${prefix}-300`, palette.soft);
    root.style.setProperty(`--color-${prefix}-200`, palette.soft);
  }
}

export default function SitePreferences() {
  const [paletteName, setPaletteName] = useState('');
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const saved = Number(localStorage.getItem(PALETTE_KEY));
    const initial = Number.isInteger(saved) && saved >= 0 && saved < palettes.length
      ? saved
      : 0;
    applyPalette(initial);
    // Navigator connectivity is only available after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOffline(!navigator.onLine);

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const page = target.closest('.app-page');
      if (!page) return;
      if (
        target.closest(
          'header, nav, section, article, button, a, input, select, textarea, label, [role="dialog"], [data-no-palette]',
        )
      ) {
        return;
      }

      const previous = Number(document.documentElement.dataset.palette ?? 0);
      let next = Math.floor(Math.random() * palettes.length);
      if (palettes.length > 1 && next === previous) {
        next = (next + 1 + Math.floor(Math.random() * (palettes.length - 1))) % palettes.length;
      }
      applyPalette(next);
      localStorage.setItem(PALETTE_KEY, String(next));
      setPaletteName(palettes[next].name);
      window.setTimeout(() => setPaletteName(''), 1800);
    };

    const updateConnection = () => setOffline(!navigator.onLine);
    document.addEventListener('click', handleClick);
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      document.removeEventListener('click', handleClick);
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);

  return (
    <>
      {(paletteName || offline) && (
        <div
          className="fixed bottom-20 left-3 z-[100] rounded-xl border border-white/10 bg-slate-900/95 px-3 py-2 text-xs text-slate-200 shadow-xl backdrop-blur sm:bottom-4"
          role="status"
          aria-live="polite"
          data-no-palette
        >
          {offline ? 'حالت آفلاین؛ تغییرات محلی ذخیره می‌شوند' : `رنگ تازه: ${paletteName}`}
        </div>
      )}
    </>
  );
}
