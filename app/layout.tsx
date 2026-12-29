import type { Metadata } from "next";
import type { ReactNode } from "react";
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
        {children}
      </body>
    </html>
  );
}
