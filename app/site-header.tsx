import type { ReactNode } from "react";

export function SiteHeader({ navigation, actions }: { navigation?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="border-b border-zinc-800 bg-[#1d1e20]">
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-3 px-5 py-4 sm:grid-cols-[1fr_auto_auto] sm:gap-4 sm:px-8">
        <p className="text-lg font-semibold tracking-tight">Hyper<span className="text-teal-200">Notes</span></p>
        {navigation && (
          <div className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            {navigation}
          </div>
        )}
        {actions && <div className="col-start-2 row-start-1 sm:col-start-3">{actions}</div>}
      </div>
    </header>
  );
}
