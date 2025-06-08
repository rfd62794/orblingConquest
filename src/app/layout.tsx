
import type { Metadata } from 'next';
import { AppShell } from '@/components/layout/app-shell';
import './globals.css';
import { OrblingsProvider } from '@/contexts/OrblingsContext';
import { DebugProvider } from '@/contexts/DebugContext'; // Import DebugProvider

export const metadata: Metadata = {
  title: 'Orbling Conquest',
  description: 'An MVP Web App for the Orbling Conquest game.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;700&family=Roboto:wght@400;500;700&display=swap" rel="stylesheet" />
      </head>
      <body className="font-body antialiased">
        <DebugProvider> {/* Wrap OrblingsProvider with DebugProvider */}
          <OrblingsProvider>
            <AppShell>{children}</AppShell>
          </OrblingsProvider>
        </DebugProvider>
      </body>
    </html>
  );
}
