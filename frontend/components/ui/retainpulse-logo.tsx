"use client";

import React from "react";

interface RetainPulseLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
}

export function RetainPulseLogo({
  className = "",
  size = "md",
  showSubtitle = true,
}: RetainPulseLogoProps) {
  const iconDimensions = {
    sm: 24,
    md: 32,
    lg: 40,
  }[size];

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      {/* Geometric Retention Signal Icon */}
      <div
        className="relative shrink-0 flex items-center justify-center rounded-xl p-1.5 transition-transform duration-200 group-hover:scale-105"
        style={{
          width: iconDimensions + 8,
          height: iconDimensions + 8,
          background: "var(--soft-blue)",
          border: "1px solid var(--border-medium)",
        }}
      >
        <svg
          width={iconDimensions}
          height={iconDimensions}
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Signal retention loop */}
          <path
            d="M8 25V7C8 7 14 5 19 7C23.5 8.8 24 13.2 21 16.5C18 19.8 13.5 19.5 13.5 19.5"
            stroke="var(--accent-primary)"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Forward retention vector / return loop */}
          <path
            d="M13.5 19.5L24 25"
            stroke="var(--accent-primary)"
            strokeWidth="2.75"
            strokeLinecap="round"
          />
          {/* Signal telemetry pulse nodes */}
          <circle
            cx="8"
            cy="7"
            r="2.25"
            fill="var(--accent-secondary)"
          />
          <circle
            cx="24"
            cy="25"
            r="2"
            fill="var(--accent-primary)"
          />
          <circle
            cx="21"
            cy="16.5"
            r="1.75"
            fill="var(--accent-secondary)"
          />
        </svg>
      </div>

      {/* Brand Wordmark & Descriptor */}
      <div className="flex flex-col">
        <div className="flex items-center gap-1 leading-none">
          <span
            className="font-extrabold tracking-tight text-base sm:text-lg"
            style={{ color: "var(--text-primary)" }}
          >
            Retain<span style={{ color: "var(--accent-primary)" }}>Pulse</span>
          </span>
          <span
            className="w-1.5 h-1.5 rounded-full ml-0.5 inline-block"
            style={{ background: "var(--accent-secondary)" }}
            title="Telemetry Active"
          />
        </div>
        {showSubtitle && (
          <span
            className="text-[10px] tracking-wide mt-0.5 font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            Customer Retention Platform
          </span>
        )}
      </div>
    </div>
  );
}
