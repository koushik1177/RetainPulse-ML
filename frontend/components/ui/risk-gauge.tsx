"use client";

import React from "react";

interface RiskGaugeProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  showText?: boolean;
  className?: string;
}

export function RiskGauge({
  value,
  size = 80,
  strokeWidth = 6,
  label,
  sublabel = "churn risk",
  showText = true,
  className = "",
}: RiskGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = Math.max(1, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped / 100);

  // Dynamic semantic signal color matching centralized 4-level risk classification:
  // < 20%:  Low Risk     → teal
  // 20-34.9%: Moderate Risk → indigo/blue
  // 35-74.9%: High Risk   → amber
  // >= 75%: Very High Risk → coral
  let strokeColor = "var(--accent-coral)"; // Very High Risk (>= 75%)
  if (clamped < 20) {
    strokeColor = "var(--accent-secondary)"; // Low Risk: calm teal
  } else if (clamped < 35) {
    strokeColor = "var(--accent-primary)"; // Moderate Risk: soft indigo/blue
  } else if (clamped < 75) {
    strokeColor = "var(--accent-amber)"; // High Risk: soft amber (35–74.9%)
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      aria-label={`${clamped.toFixed(1)}% ${sublabel}`}
      role="meter"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg
        className="w-full h-full -rotate-90 transform overflow-visible"
        viewBox={`0 0 ${size} ${size}`}
      >
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={strokeWidth}
        />
        {/* Animated fill track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className="transition-all duration-700 ease-out"
        />
      </svg>

      {showText && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none pointer-events-none">
          <span
            className="font-mono font-extrabold tracking-tight"
            style={{
              fontSize: size >= 80 ? "1.15rem" : "0.75rem",
              color: "var(--text-primary)",
            }}
          >
            {label ? label : `${Math.round(clamped)}%`}
          </span>
          {sublabel && size >= 80 && (
            <span
              className="text-[9px] uppercase tracking-wider font-mono mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {sublabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
