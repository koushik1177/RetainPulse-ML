"use client";

import { ChevronRight, Moon, Search, Sun, Menu, CheckCircle2, FileText, Download } from "lucide-react";
import { SCREENS, ScreenId } from "@/lib/mock-data";

interface TopbarProps {
  activeScreen: ScreenId;
  isLight: boolean;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  onToggleMobileMenu?: () => void;
}

export function Topbar({
  activeScreen,
  isLight,
  onToggleTheme,
  onOpenCommandPalette,
  onToggleMobileMenu,
}: TopbarProps) {
  const activeConfig = SCREENS.find((s) => s.id === activeScreen);

  return (
    <header
      className="topbar h-14 px-4 sm:px-6 flex items-center justify-between border-b backdrop-blur-xl shrink-0 z-20 select-none"
      style={{
        background: "var(--panel)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Left: Mobile Menu Toggle + Breadcrumbs */}
      <div className="flex items-center gap-2.5 text-xs">
        {onToggleMobileMenu && (
          <button
            onClick={onToggleMobileMenu}
            className="md:hidden p-1.5 rounded-lg border transition text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            style={{
              background: "var(--surface-secondary)",
              borderColor: "var(--border-subtle)",
            }}
            aria-label="Open navigation menu"
          >
            <Menu size={16} />
          </button>
        )}

        <div className="flex items-center gap-1.5 font-mono text-[11px]">
          <span className="font-semibold" style={{ color: "var(--text-muted)" }}>
            RetainPulse
          </span>
          <ChevronRight size={12} style={{ color: "var(--text-faint)" }} />
          <span
            className="font-bold px-2 py-0.5 rounded border"
            style={{
              background: "var(--soft-blue)",
              borderColor: "var(--border-medium)",
              color: "var(--accent-primary)",
            }}
          >
            {activeConfig?.label || "Overview"}
          </span>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Signal Status Indicator */}
        <div
          className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono border"
          style={{
            background: "var(--soft-teal)",
            borderColor: "var(--border-subtle)",
            color: "var(--success-text)",
          }}
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: "var(--accent-secondary)" }} />
          <span className="font-semibold">Live System Online</span>
        </div>

        {/* Search Command Palette Trigger */}
        <button
          onClick={onOpenCommandPalette}
          className="h-8 px-2.5 sm:px-3 flex items-center gap-2 text-xs rounded-xl border transition-all duration-150 group cursor-pointer hover:border-[var(--accent-primary)] hover:bg-[var(--surface-secondary)]"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
          aria-label="Search customer accounts (Cmd+K)"
        >
          <Search size={14} className="group-hover:text-[var(--accent-primary)] transition-colors" />
          <span className="hidden sm:inline">Search customers or tools...</span>
          <kbd
            className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-mono rounded border ml-1"
            style={{
              background: "var(--surface-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            ⌘K
          </kbd>
        </button>

        {/* Download Report Button */}
        <a
          href="/RetainPulse_Project_Report.pdf"
          download="RetainPulse_Project_Report.pdf"
          target="_blank"
          rel="noopener noreferrer"
          className="h-8 px-2.5 sm:px-3 flex items-center gap-1.5 text-xs font-medium rounded-xl border transition-all duration-150 group cursor-pointer hover:border-[var(--accent-primary)] hover:bg-[var(--soft-blue)]"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent-primary)",
          }}
          title="Download Official 7-Page PDF Report"
        >
          <FileText size={13} className="text-[var(--accent-primary)]" />
          <span className="hidden md:inline font-semibold">Report (PDF)</span>
          <Download size={12} className="opacity-70 group-hover:opacity-100 group-hover:translate-y-0.5 transition-all" />
        </a>

        {/* Theme Toggle Button */}
        <button
          onClick={onToggleTheme}
          className="h-8 w-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer hover:border-[var(--accent-primary)] hover:bg-[var(--surface-secondary)]"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          aria-label={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
          title={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
        >
          {isLight ? (
            <Moon size={15} className="transition-transform rotate-0" style={{ color: "var(--accent-primary)" }} />
          ) : (
            <Sun size={15} className="transition-transform rotate-0" style={{ color: "var(--accent-amber)" }} />
          )}
        </button>
      </div>
    </header>
  );
}
