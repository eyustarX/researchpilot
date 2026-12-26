"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Navbar() {
  const pathname = usePathname();
  const isExplore = pathname === "/explore" || pathname.startsWith("/explore/");
  const isCreate = pathname === "/create";

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur-xl print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group inline-flex shrink-0 items-center gap-2.5 focus:outline-none"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-md transition-transform duration-300 group-hover:scale-105 group-hover:rotate-6">
            <svg
              aria-hidden="true"
              viewBox="0 0 32 32"
              fill="none"
              className="h-5 w-5"
            >
              <circle cx="16" cy="16" r="11.5" stroke="currentColor" strokeWidth="2" />
              <path
                d="M21 11L18 18L11 21L14 14L21 11Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="16" cy="16" r="1.6" fill="currentColor" />
            </svg>
          </span>
          <span className="font-serif text-lg font-bold tracking-tight text-text sm:text-xl">
            Research<span className="text-accent">Pilot</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-sm">
          <Link
            href="/"
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
              pathname === "/"
                ? "bg-accent text-white shadow-sm"
                : "text-text-muted hover:text-text"
            }`}
          >
            Discover
          </Link>
          <Link
            href="/explore"
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
              isExplore
                ? "bg-accent text-white shadow-sm"
                : "text-text-muted hover:text-text"
            }`}
          >
            Library
          </Link>
          <Link
            href="/create"
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all sm:text-sm ${
              isCreate
                ? "bg-accent-secondary text-white shadow-sm"
                : "text-text-muted hover:text-text"
            }`}
          >
            Create
          </Link>
        </nav>

        <div className="hidden items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] font-medium text-text-muted shadow-sm md:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          <span>OpenAlex · Crossref · arXiv</span>
        </div>
      </div>
    </header>
  );
}
