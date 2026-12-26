"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Navbar() {
  const pathname = usePathname();
  const isExplore = pathname === "/explore" || pathname.startsWith("/explore/");

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/75 backdrop-blur-xl print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group inline-flex shrink-0 items-center gap-2.5 focus:outline-none"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-accent/40 bg-gradient-to-br from-accent/25 via-accent-secondary/25 to-accent-gold/20 shadow-[0_0_24px_-4px_rgba(255,107,74,0.55)] transition-transform duration-300 group-hover:scale-105 group-hover:rotate-6">
            <svg
              aria-hidden="true"
              viewBox="0 0 32 32"
              fill="none"
              className="h-5 w-5"
            >
              <circle
                cx="16"
                cy="16"
                r="12"
                stroke="var(--accent)"
                strokeWidth="2"
              />
              <path
                d="M21 11L18 18L11 21L14 14L21 11Z"
                stroke="var(--accent-gold)"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="16" cy="16" r="1.6" fill="var(--accent)" />
            </svg>
          </span>
          <span className="text-base font-semibold tracking-tight text-text sm:text-lg">
            Research<span className="bg-gradient-to-r from-accent via-pink-400 to-accent-secondary bg-clip-text text-transparent">Pilot</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1 rounded-full border border-border/80 bg-surface/80 p-1">
          <Link
            href="/"
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all sm:text-sm ${
              pathname === "/"
                ? "bg-accent text-background shadow-sm"
                : "text-text-muted hover:text-text"
            }`}
          >
            Discover
          </Link>
          <Link
            href="/explore"
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all sm:text-sm ${
              isExplore
                ? "bg-accent text-background shadow-sm"
                : "text-text-muted hover:text-text"
            }`}
          >
            Library
          </Link>
          <Link
            href="/#create"
            className="rounded-full px-3.5 py-1.5 text-xs font-medium text-text-muted transition-all hover:text-text sm:text-sm"
          >
            Create
          </Link>
        </nav>

        <div className="hidden items-center gap-2 rounded-full border border-border/80 bg-surface/70 px-3 py-1.5 text-[11px] font-medium text-text-muted md:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_#ff6b4a]" />
          <span>OpenAlex · Crossref · arXiv</span>
        </div>
      </div>
    </header>
  );
}
