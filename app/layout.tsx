
import type { Metadata } from 'next';
import './globals.css';
import localFont from 'next/font/local';
import Header from '@/components/Header';
import OfflineSupport from '@/components/OfflineSupport';
import SitePreferences from '@/components/SitePreferences';
import { Analytics } from '@vercel/analytics/next';

const vazirmatn = localFont({
  src: [
    {
      path: './fonts/Vazirmatn-Regular.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: './fonts/Vazirmatn-Medium.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './fonts/Vazirmatn-SemiBold.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: './fonts/Vazirmatn-Bold.woff2',
      weight: '700',
      style: 'normal',
    },
    {
      path: './fonts/Vazirmatn-Black.woff2',
      weight: '900',
      style: 'normal',
    },
  ],
  variable: '--font-vazirmatn',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'سامانهٔ مطالعه',
  description: 'ابزارهای برنامه‌ریزی و تحلیل مطالعه برای کنکور',
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-vazirmatn">
        <OfflineSupport />
        <SitePreferences />
        <Header />

        <main className="w-full flex-1">
          {children}
        </main>
        <Analytics />
      </body>
    </html>
  );
}
