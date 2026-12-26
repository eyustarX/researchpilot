"use client";

export type CoverMotif =
  | "neural"
  | "energy"
  | "canopy"
  | "pulse"
  | "grid"
  | "prism";

export interface CoverTheme {
  gradient: string;
  accentHex: string;
  glowRgba: string;
  motif: CoverMotif;
  eyebrowColor: string;
}

const THEME_BY_CATEGORY: Record<string, CoverTheme> = {
  "AI & Vision": {
    gradient:
      "linear-gradient(155deg, #06323a 0%, #0b4f5c 38%, #071929 100%)",
    accentHex: "#2DD4BF",
    glowRgba: "rgba(45, 212, 191, 0.42)",
    motif: "neural",
    eyebrowColor: "#99F6E4",
  },
  "Clean Energy": {
    gradient:
      "linear-gradient(155deg, #3b2006 0%, #8a4b0c 40%, #16100a 100%)",
    accentHex: "#FBBF24",
    glowRgba: "rgba(251, 191, 36, 0.38)",
    motif: "energy",
    eyebrowColor: "#FDE68A",
  },
  Climate: {
    gradient:
      "linear-gradient(155deg, #092c25 0%, #156651 42%, #091820 100%)",
    accentHex: "#34D399",
    glowRgba: "rgba(52, 211, 153, 0.38)",
    motif: "canopy",
    eyebrowColor: "#A7F3D0",
  },
  Healthcare: {
    gradient:
      "linear-gradient(155deg, #3c0d24 0%, #881d4d 42%, #14091a 100%)",
    accentHex: "#FB7185",
    glowRgba: "rgba(251, 113, 133, 0.38)",
    motif: "pulse",
    eyebrowColor: "#FECDD3",
  },
  Agriculture: {
    gradient:
      "linear-gradient(155deg, #1d2d0a 0%, #4d6b18 42%, #0d160b 100%)",
    accentHex: "#A3E635",
    glowRgba: "rgba(163, 230, 53, 0.34)",
    motif: "grid",
    eyebrowColor: "#D9F99D",
  },
  Education: {
    gradient:
      "linear-gradient(155deg, #1f1747 0%, #4b31a3 42%, #0b0e26 100%)",
    accentHex: "#A78BFA",
    glowRgba: "rgba(167, 139, 250, 0.42)",
    motif: "prism",
    eyebrowColor: "#DDD6FE",
  },
  General: {
    gradient:
      "linear-gradient(155deg, #0e2442 0%, #1e4b85 42%, #081122 100%)",
    accentHex: "#38BDF8",
    glowRgba: "rgba(56, 189, 248, 0.38)",
    motif: "prism",
    eyebrowColor: "#BAE6FD",
  },
};

export function getCoverTheme(category: string): CoverTheme {
  return THEME_BY_CATEGORY[category] ?? THEME_BY_CATEGORY.General;
}

function MotifArt({ motif, color }: { motif: CoverMotif; color: string }) {
  switch (motif) {
    case "neural":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="h-full w-full opacity-35"
          fill="none"
        >
          <circle cx="120" cy="110" r="78" stroke={color} strokeWidth="0.9" strokeDasharray="4 6" />
          <circle cx="120" cy="110" r="50" stroke={color} strokeWidth="1.2" />
          <path d="M52 145 L100 84 L152 126 L195 66" stroke={color} strokeWidth="1.6" />
          <path d="M62 72 L120 110 L178 158" stroke={color} strokeWidth="1.1" />
          <path d="M100 84 L120 110 L152 126" stroke={color} strokeWidth="1.4" />
          {[
            [52, 145],
            [100, 84],
            [152, 126],
            [195, 66],
            [62, 72],
            [120, 110],
            [178, 158],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r={idx === 5 ? 6 : 4} fill={color} />
          ))}
        </svg>
      );
    case "energy":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="h-full w-full opacity-35"
          fill="none"
        >
          <circle cx="120" cy="108" r="68" stroke={color} strokeWidth="1.2" />
          <circle cx="120" cy="108" r="46" stroke={color} strokeWidth="0.8" strokeDasharray="3 5" />
          <path
            d="M128 52 L88 118 H120 L110 168 L156 98 H122 L128 52 Z"
            stroke={color}
            strokeWidth="2"
            fill={color}
            fillOpacity="0.18"
            strokeLinejoin="round"
          />
          <path d="M28 190 Q120 140 212 190" stroke={color} strokeWidth="1.1" />
        </svg>
      );
    case "canopy":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="h-full w-full opacity-35"
          fill="none"
        >
          {[36, 56, 76, 96].map((r, i) => (
            <circle
              key={r}
              cx="120"
              cy="115"
              r={r}
              stroke={color}
              strokeWidth={i % 2 === 0 ? "1.3" : "0.8"}
              strokeDasharray={i === 3 ? "5 6" : undefined}
            />
          ))}
          <path
            d="M120 44 C156 76 164 128 120 176 C76 128 84 76 120 44 Z"
            stroke={color}
            strokeWidth="1.8"
            fill={color}
            fillOpacity="0.14"
          />
          <path d="M120 56 V176" stroke={color} strokeWidth="1.2" />
          <path d="M120 96 L142 78 M120 120 L98 102 M120 142 L140 124" stroke={color} strokeWidth="1" />
        </svg>
      );
    case "pulse":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="h-full w-full opacity-40"
          fill="none"
        >
          <circle cx="120" cy="112" r="76" stroke={color} strokeWidth="0.9" strokeDasharray="3 6" />
          <path
            d="M16 116 H66 L84 82 L106 154 L132 62 L152 134 L168 116 H224"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="132" cy="62" r="5" fill={color} />
          <path d="M36 174 H204 M60 190 H180" stroke={color} strokeWidth="0.9" opacity="0.6" />
        </svg>
      );
    case "grid":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="h-full w-full opacity-35"
          fill="none"
        >
          <path
            d="M120 48 L202 96 L120 144 L38 96 Z"
            stroke={color}
            strokeWidth="1.6"
            fill={color}
            fillOpacity="0.14"
          />
          <path d="M38 122 L120 170 L202 122" stroke={color} strokeWidth="1.2" />
          <path d="M38 148 L120 196 L202 148" stroke={color} strokeWidth="0.9" />
          <path d="M79 72 L161 120 M161 72 L79 120" stroke={color} strokeWidth="0.9" />
        </svg>
      );
    default:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="h-full w-full opacity-35"
          fill="none"
        >
          <polygon
            points="120,40 192,158 48,158"
            stroke={color}
            strokeWidth="1.8"
            fill={color}
            fillOpacity="0.12"
          />
          <polygon
            points="120,70 166,144 74,144"
            stroke={color}
            strokeWidth="1"
            strokeDasharray="4 5"
          />
          <line x1="120" y1="40" x2="120" y2="188" stroke={color} strokeWidth="1" />
        </svg>
      );
  }
}

export default function CoverArtwork({
  title,
  category,
  sourceLabel,
  paperCount,
  yearSpan,
  isActive = false,
}: {
  title: string;
  category: string;
  sourceLabel: string;
  paperCount: number;
  yearSpan: string;
  isActive?: boolean;
}) {
  const theme = getCoverTheme(category);

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[22px] border border-white/15 p-5 text-white select-none"
      style={{
        background: theme.gradient,
      }}
    >
      {/* Book spine highlight + subtle glass border */}
      <div className="rp-cover-spine pointer-events-none absolute inset-0" />
      <div
        className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full blur-3xl"
        style={{ background: theme.glowRgba }}
      />

      {/* Bespoke scientific SVG artwork */}
      <div className="pointer-events-none absolute inset-x-0 top-12 bottom-10 flex items-center justify-center px-2">
        <MotifArt motif={theme.motif} color={theme.accentHex} />
      </div>

      {/* Top metadata header */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <span
          className="rounded-full border border-white/15 bg-black/25 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] backdrop-blur-md"
          style={{ color: theme.eyebrowColor }}
        >
          {category}
        </span>
        <span className="font-mono text-[10px] font-medium text-white/75">
          {yearSpan}
        </span>
      </div>

      {/* Editorial Journal Title */}
      <div className="relative z-10 my-auto py-4">
        <div
          className="mb-2.5 h-0.5 w-9 rounded-full"
          style={{ backgroundColor: theme.accentHex }}
        />
        <h3 className="line-clamp-4 font-serif text-[21px] font-bold leading-[1.16] tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:text-[23px]">
          {title}
        </h3>
      </div>

      {/* Bottom-center floating white pill badge (car-screen cover-flow signature) */}
      <div className="relative z-10 flex flex-col items-center gap-2 pb-0.5">
        <div
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold shadow-[0_10px_28px_-6px_rgba(0,0,0,0.6)] transition-all duration-300 ${
            isActive
              ? "bg-white text-slate-950 scale-100"
              : "bg-white/85 text-slate-900 scale-95"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            className="h-3.5 w-3.5 shrink-0"
          >
            <path
              d="M4.5 3.75A1.75 1.75 0 0 1 6.25 2h6.69c.46 0 .91.18 1.24.51l2.31 2.31c.33.33.51.78.51 1.24v10.19A1.75 1.75 0 0 1 15.25 18h-9A1.75 1.75 0 0 1 4.5 16.25V3.75Z"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <path
              d="M7.5 8.5h5M7.5 11.5h5M7.5 14.5h3"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span>{sourceLabel}</span>
          <span className="text-slate-500">·</span>
          <span>{paperCount}p</span>
        </div>
      </div>
    </div>
  );
}
