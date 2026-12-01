import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';

export const metadata: Metadata = {
  title: 'ROOIEE — Turn a 5-min quest into a real-life reward',
  description:
    'Explore real-life quests, snap a photo, earn points and open virtual blind boxes.',
};

// 字体走 globals.css 的 --font-sans（Inter 优先，系统字体回退），
// 不在构建期用 next/font/google 下载，保证 clone 后离线可 npm run dev。
export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en" data-theme="quest">
      <body className="min-h-screen bg-surface font-sans text-ink-900 antialiased">
        <Header />
        <main className="min-h-[calc(100vh-9rem)]">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
