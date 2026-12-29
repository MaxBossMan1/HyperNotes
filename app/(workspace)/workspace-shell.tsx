"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { AccentColor } from "../../lib/preferences";
import {
  ArchiveBoxIcon,
  BrandDocIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  HomeIcon,
  InboxIcon,
  LayersIcon,
  PlusIcon,
  PortabilityIcon,
  SearchIcon,
  TasksCheckIcon,
} from "./icons";
import { SignOut } from "./sign-out";

type WorkspaceThemeContextValue = {
  accent: AccentColor;
  setAccentPreview: (next: AccentColor | null) => void;
};

const WorkspaceThemeContext = createContext<WorkspaceThemeContextValue | null>(null);

export function useWorkspaceTheme() {
  return useContext(WorkspaceThemeContext);
}

const desktopMainNav = [
  { label: "Home", href: "/", Icon: HomeIcon },
  { label: "Inbox", href: "/inbox", Icon: InboxIcon },
  { label: "Today", href: "/today", Icon: CalendarIcon },
  { label: "Projects", href: "/projects", Icon: LayersIcon },
  { label: "Search", href: "/search", Icon: SearchIcon },
] as const;

const desktopSecondaryNav = [
  { label: "Tasks", href: "/tasks", Icon: TasksCheckIcon },
  { label: "Archive", href: "/archive", Icon: ArchiveBoxIcon },
  { label: "Portability", href: "/portability", Icon: PortabilityIcon },
] as const;

export function WorkspaceShell({
  initialAccent,
  children,
}: {
  initialAccent: AccentColor;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [accentOverride, setAccentOverride] = useState<{
    base: AccentColor;
    preview: AccentColor;
  } | null>(null);

  const activeAccent = accentOverride && accentOverride.base === initialAccent
    ? accentOverride.preview
    : initialAccent;

  function setAccentPreview(next: AccentColor | null) {
    if (!next) {
      setAccentOverride(null);
    } else {
      setAccentOverride({ base: initialAccent, preview: next });
    }
  }

  const isHome = pathname === "/";

  return (
    <WorkspaceThemeContext.Provider value={{ accent: activeAccent, setAccentPreview }}>
      <div
        id="workspace-shell"
        data-accent={activeAccent}
        className="flex min-h-screen bg-[#16171a] text-zinc-100"
      >
        {/* Collapsible Desktop Left Sidebar */}
        <aside
          aria-label="Workspace sidebar"
          className={`hidden shrink-0 border-r border-zinc-800/90 bg-[#141518] md:flex md:flex-col ${
            collapsed ? "w-[4.75rem]" : "w-60"
          }`}
        >
          <div className={`flex items-center pt-5 pb-4 ${collapsed ? "justify-center px-2" : "justify-between px-4"}`}>
            {!collapsed && (
              <Link href="/" className="inline-flex items-center gap-2.5 rounded-lg text-lg font-bold tracking-tight text-zinc-100">
                <BrandDocIcon className="size-6 shrink-0 text-[var(--accent-text)]" />
                <span>HyperNotes</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              className="inline-flex size-8 items-center justify-center rounded-full border border-zinc-800 bg-[#1c1d21] text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
            >
              {collapsed ? <ChevronRightIcon className="size-4" /> : <ChevronLeftIcon className="size-4" />}
            </button>
          </div>

          <nav aria-label="Main navigation" className="flex flex-col gap-1 px-3">
            {desktopMainNav.map(({ label, href, Icon }) => {
              const current = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={current ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    collapsed ? "justify-center px-0" : ""
                  } ${
                    current
                      ? "bg-[var(--accent-muted)] font-semibold text-zinc-100"
                      : "text-zinc-300 hover:bg-zinc-800/60 hover:text-zinc-100"
                  }`}
                >
                  <Icon
                    className={`size-5 shrink-0 ${
                      current ? "text-[var(--accent-text)]" : "text-zinc-400"
                    }`}
                  />
                  <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto space-y-2 border-t border-zinc-800/80 px-3 py-3">
            <nav aria-label="Workspace utilities" className="flex flex-col gap-1">
              {desktopSecondaryNav.map(({ label, href, Icon }) => {
                const current = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={current ? "page" : undefined}
                    title={collapsed ? label : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                      collapsed ? "justify-center px-0" : ""
                    } ${
                      current
                        ? "bg-[var(--accent-muted)] font-semibold text-zinc-100"
                        : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100"
                    }`}
                  >
                    <Icon
                      className={`size-4 shrink-0 ${
                        current ? "text-[var(--accent-text)]" : "text-zinc-400"
                      }`}
                    />
                    <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
                  </Link>
                );
              })}
            </nav>
            <SignOut compact={collapsed} />
          </div>
        </aside>

        {/* Main Workspace Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {isHome ? (
            <main id="main" className="flex min-w-0 flex-1 flex-col pb-24 md:pb-8">
              {children}
              <div className="mt-auto px-5 pt-6 md:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href="/tasks" className="note-button px-3 py-1.5 text-xs">Tasks</Link>
                    <Link href="/search" className="note-button px-3 py-1.5 text-xs">Search</Link>
                    <Link href="/archive" className="note-button px-3 py-1.5 text-xs">Archive</Link>
                    <Link href="/portability" className="note-button px-3 py-1.5 text-xs">Portability</Link>
                  </div>
                  <SignOut />
                </div>
              </div>
            </main>
          ) : (
            <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-5 pt-5 pb-28 sm:px-8 sm:pt-7 md:pb-10">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-4 sm:mb-8">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href="/notes/new" className="note-button note-primary">New note</Link>
                  <div className="flex flex-wrap items-center gap-2 md:hidden">
                    <Link href="/tasks" className="note-button">Tasks</Link>
                    <Link href="/search" className="note-button">Search</Link>
                    <Link href="/archive" className="note-button">Archive</Link>
                    <Link href="/portability" className="note-button">Portability</Link>
                  </div>
                </div>
                <div className="md:hidden">
                  <SignOut />
                </div>
              </div>
              {children}
            </main>
          )}
        </div>

        {/* Mobile Thumb-Reach Bottom Navigation */}
        <nav
          aria-label="Main navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-800/90 bg-[#141518]/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-5 items-end gap-1">
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium ${
                pathname === "/" ? "text-[var(--accent-text)]" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <HomeIcon className="size-5" />
              <span>Home</span>
            </Link>

            <Link
              href="/inbox"
              aria-current={pathname === "/inbox" ? "page" : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium ${
                pathname === "/inbox" ? "text-[var(--accent-text)]" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <InboxIcon className="size-5" />
              <span>Inbox</span>
            </Link>

            <Link
              href="/notes/new"
              aria-current={pathname === "/notes/new" ? "page" : undefined}
              className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-0.5 text-[11px] font-semibold text-zinc-100"
            >
              <span
                className="inline-flex size-10 items-center justify-center rounded-full shadow-md"
                style={{
                  backgroundColor: "var(--accent-solid)",
                  color: "var(--accent-on-solid)",
                }}
              >
                <PlusIcon className="size-5" />
              </span>
              <span>Capture</span>
            </Link>

            <Link
              href="/today"
              aria-current={pathname === "/today" ? "page" : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium ${
                pathname === "/today" ? "text-[var(--accent-text)]" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <CalendarIcon className="size-5" />
              <span>Today</span>
            </Link>

            <Link
              href="/projects"
              aria-current={pathname === "/projects" ? "page" : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[11px] font-medium ${
                pathname === "/projects" ? "text-[var(--accent-text)]" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <LayersIcon className="size-5" />
              <span>Projects</span>
            </Link>
          </div>
        </nav>
      </div>
    </WorkspaceThemeContext.Provider>
  );
}
