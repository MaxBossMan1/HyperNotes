"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sections } from "./workspace";

const destinations = [{ label: "Home", href: "/" }, ...Object.values(sections)];

export function Navigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main navigation" className="flex flex-wrap gap-1">
      {destinations.map(({ label, href }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 aria-[current=page]:bg-teal-300/10 aria-[current=page]:text-teal-200"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
