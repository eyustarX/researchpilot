"use client";

import { useState, type MouseEvent, type ReactNode } from "react";

export default function TiltCard3D({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const [style, setStyle] = useState({ rx: 0, ry: 0, gx: 50, gy: 30, active: false });

  function handleMove(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    setStyle({
      rx: Math.max(-7, Math.min(7, (0.5 - py) * 14)),
      ry: Math.max(-8, Math.min(8, (px - 0.5) * 16)),
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  }

  function handleLeave() {
    setStyle({ rx: 0, ry: 0, gx: 50, gy: 30, active: false });
  }

  return (
    <div
      className="rp-stage-3d"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      <div
        className={`relative transition-transform duration-300 ease-out will-change-transform ${className}`}
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateX(${style.rx}deg) rotateY(${style.ry}deg) translateZ(${style.active ? 10 : 0}px)`,
        }}
      >
        {children}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[22px] transition-opacity duration-300"
          style={{
            opacity: style.active ? 0.55 : 0,
            background: `radial-gradient(circle at ${style.gx}% ${style.gy}%, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 58%)`,
          }}
        />
      </div>
    </div>
  );
}
