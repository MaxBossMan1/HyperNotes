import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Navigation } from "./navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "HyperNotes", template: "%s · HyperNotes" },
  description: "A notebook for everyday tasks and projects.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded focus:bg-zinc-900 focus:p-3">
          Skip to content
        </a>
        <header className="border-b border-zinc-800 bg-[#1d1e20]">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p className="text-lg font-semibold tracking-tight">Hyper<span className="text-teal-200">Notes</span></p>
            <Navigation />
          </div>
        </header>
        <main id="main" className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-16">
          {children}
        </main>
      </body>
    </html>
  );
}
