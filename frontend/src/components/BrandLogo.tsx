export default function BrandLogo({
  size = 38,
  showWordmark = true,
}: {
  size?: number;
  showWordmark?: boolean;
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
      >
        <defs>
          <linearGradient id="rp-nav-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
          <linearGradient id="rp-nav-orange" x1="28" y1="14" x2="49" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#F97316" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#rp-nav-bg)" />
        <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="15.25" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1.5" />
        <path d="M14 25.5C19 23.2 25.5 23.6 31.5 27.2V45.5C25.5 42.2 19.2 41.8 14 44V25.5Z" fill="#FFFFFF" fillOpacity="0.96" />
        <path d="M50 25.5C45 23.2 38.5 23.6 32.5 27.2V45.5C38.5 42.2 44.8 41.8 50 44V25.5Z" fill="#FFFFFF" fillOpacity="0.72" />
        <path d="M49 14L27.5 24.5L35 29L39.5 36.5L49 14Z" fill="url(#rp-nav-orange)" stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="20.5" cy="32.5" r="1.8" fill="#1E40AF" />
        <path d="M17.5 37.5H25.5" stroke="#1E40AF" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {showWordmark && (
        <span className="font-serif text-lg font-bold tracking-tight text-text sm:text-xl">
          Research<span className="text-accent-secondary">Pilot</span>
        </span>
      )}
    </span>
  );
}
