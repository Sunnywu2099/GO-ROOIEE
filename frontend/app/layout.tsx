import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import CookieConsent from '@/components/CookieConsent';

export const metadata: Metadata = {
  title: 'ROOIEE — MAKE LIFE PLAYABLE.',
  description:
    'A real-world playground. Discover quests, explore your city, collect XP and unlock Mystery Drops. Discover more. Do more. Live more.',
};

// Fonts are linked (not next/font/google downloaded at build time) so the repo
// stays clone-and-run offline; the brand stack falls back to system UI fonts.
export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en" data-theme="quest">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Space+Grotesk:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-rx-paper font-sans text-rx-ink antialiased">
        <Header />
        <main className="min-h-[calc(100vh-9rem)]">{children}</main>
        <Footer />
        <CookieConsent />
      </body>
    </html>
  );
}
