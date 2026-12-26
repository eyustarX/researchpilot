"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";

export default function Navbar() {
  const pathname = usePathname();
  const isExplore = pathname === "/explore" || pathname.startsWith("/explore/");
  const isCreate = pathname === "/create";

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur-xl print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group focus:outline-none">
          <BrandLogo size={38} />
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
          <span className="h-2 w-2 rounded-full bg-accent-secondary" />
          <span>OpenAlex · Crossref · arXiv</span>
        </div>
      </div>
    </header>
  );
}
