"use client";

import React from "react";
import {
  Activity,
  Gauge,
  UsersRound,
  UserPlus,
  Zap,
  Radio,
  X,
  LucideIcon,
  ShieldCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { SCREENS, ScreenId } from "@/lib/mock-data";
import { RetainPulseLogo } from "@/components/ui/retainpulse-logo";

const ICON_MAP: Record<string, LucideIcon> = {
  Gauge,
  UsersRound,
  UserPlus,
  Activity,
  Zap,
};

interface SideRailProps {
  activeScreen: ScreenId;
  onSelectScreen: (id: ScreenId) => void;
  totalCustomers?: number | null;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function SideRail({
  activeScreen,
  onSelectScreen,
  totalCustomers,
  isMobileOpen = false,
  onCloseMobile,
}: SideRailProps) {
  const navContent = (
    <div className="flex flex-col h-full justify-between select-none">
      {/* Brand & RetainPulse Header */}
      <div>
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--border-subtle)]">
          <button
            onClick={() => {
              onSelectScreen("overview");
              if (onCloseMobile) onCloseMobile();
            }}
            className="flex items-center text-left group cursor-pointer focus:outline-none"
            aria-label="RetainPulse Overview"
          >
            <RetainPulseLogo size="md" showSubtitle={true} />
          </button>

          {/* Close button for mobile drawer */}
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg hover:bg-[var(--surface-secondary)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Section Label */}
        <div className="px-2 mb-2.5 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            Main Menu
          </span>
          <Radio size={12} style={{ color: "var(--accent-secondary)" }} className="beacon-pulse" />
        </div>

        {/* Exactly 5 Navigation Items */}
        <nav className="flex flex-col gap-1" aria-label="Main consoles navigation">
          {SCREENS.map((item) => {
            const Icon = ICON_MAP[item.iconName] || Gauge;
            const isActive = activeScreen === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectScreen(item.id);
                  if (onCloseMobile) onCloseMobile();
                }}
                className={`relative flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all duration-150 text-left cursor-pointer group ${
                  isActive
                    ? "font-semibold shadow-sm"
                    : "hover:bg-[var(--surface-secondary)]"
                }`}
                style={{
                  background: isActive ? "var(--soft-blue)" : "transparent",
                  color: isActive ? "var(--accent-primary)" : "var(--text-muted)",
                  border: isActive ? "1px solid var(--border-medium)" : "1px solid transparent",
                }}
                aria-current={isActive ? "page" : undefined}
                aria-label={`${item.number} ${item.label}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="font-mono text-[10px] shrink-0 font-bold"
                    style={{
                      color: isActive ? "var(--accent-primary)" : "var(--text-faint)",
                    }}
                  >
                    {item.number}
                  </span>
                  <Icon
                    size={16}
                    strokeWidth={isActive ? 2.2 : 1.7}
                    className="shrink-0 transition-colors"
                    style={{
                      color: isActive ? "var(--accent-primary)" : "inherit",
                    }}
                  />
                  <span className="truncate">{item.label}</span>
                </div>

                {/* Soft Signal Active Pip Indicator */}
                {isActive && (
                  <motion.div
                    layoutId="activeSideBarSignal"
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ background: "var(--accent-primary)" }}
                    transition={{ type: "spring", stiffness: 450, damping: 30 }}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer System Status */}
      <div
        className="pt-3 pb-1 border-t border-[var(--border-subtle)] text-[11px] font-mono leading-relaxed"
        style={{ color: "var(--text-muted)" }}
      >
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-faint)" }}>
            DATABASE
          </span>
          <span className="font-semibold text-[10px] px-2 py-0.5 rounded" style={{ background: "var(--soft-teal)", color: "var(--success-text)" }}>
            7,043 Customers
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          <ShieldCheck size={12} style={{ color: "var(--accent-secondary)" }} />
          <span>{totalCustomers ? `${totalCustomers.toLocaleString()} Active Telco Accounts` : "Live Dataset Loaded"}</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className="hidden md:flex h-full w-60 flex-col p-4 border-r shrink-0 z-30"
        style={{
          background: "var(--surface-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        aria-label="Main navigation rail"
      >
        {navContent}
      </aside>

      {/* Mobile Drawer Slide-Over */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm"
              aria-hidden="true"
            />
            {/* Sliding Panel */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 350, damping: 32 }}
              className="relative w-72 max-w-[85vw] h-full p-4 flex flex-col z-10 border-r shadow-2xl"
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation drawer"
            >
              {navContent}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
