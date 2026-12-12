'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen } from 'lucide-react';

const navItems = [
  { href: '/', label: 'نمایشگر برنامه' },
  { href: '/planner', label: 'برنامه‌ریز' },
  { href: '/admin', label: 'مدیریت' },
  { href: '/timer', label: 'تایمر' },
  { href: '/analyze', label: 'روند مطالعه' },
  { href: '/train', label: 'تمرین شیمی' },
  { href: '/learn', label: 'نقشه عناصر' },
];

export default function Header() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#08111f]/90 shadow-lg shadow-black/10 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[80rem] flex-col gap-2 px-3 py-2 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 self-start rounded-lg py-1 text-slate-100 transition hover:text-white lg:self-auto"
          aria-label="سامانه مطالعه، نمایشگر برنامه"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-400/10 text-teal-300 ring-1 ring-teal-300/20">
            <BookOpen size={19} />
          </span>
          <span>
            <span className="block text-sm font-bold leading-5">سامانهٔ مطالعه</span>
            <span className="block text-[10px] leading-4 text-slate-400">ابزارهای یادگیری</span>
          </span>
        </Link>

        <nav
          dir="rtl"
          aria-label="ناوبری اصلی"
          className="-mx-3 flex max-w-full items-center gap-1 overflow-x-auto px-3 pb-0.5 sm:mx-0 sm:px-0 lg:justify-end"
        >
          {navItems.map(({ href, label }) => {
            const active =
              pathname === href ||
              (href !== '/' && pathname.startsWith(`${href}/`));

            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'bg-teal-300/10 text-teal-200 ring-1 ring-teal-300/20'
                    : 'text-slate-300 hover:bg-white/[.06] hover:text-white'
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
