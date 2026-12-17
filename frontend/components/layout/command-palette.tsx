"use client";

import { useEffect, useState, useRef } from "react";
import {
  Activity,
  Gauge,
  Search,
  UsersRound,
  UserPlus,
  X,
  Zap,
  ArrowRight,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Customer, SCREENS, ScreenId } from "@/lib/mock-data";
import { fetchCustomersFromApi } from "@/lib/api-client";

const ICON_MAP: Record<string, React.ComponentType<{ size?: number }>> = {
  Gauge,
  UsersRound,
  UserPlus,
  Activity,
  Zap,
};

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectScreen: (id: ScreenId) => void;
  onSelectCustomer?: (customer: Customer) => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  onSelectScreen,
  onSelectCustomer,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setLoadingCustomers(true);
      fetchCustomersFromApi()
        .then((data) => {
          if (data && Array.isArray(data)) {
            setCustomers(data);
          }
        })
        .catch(() => {})
        .finally(() => {
          setLoadingCustomers(false);
        });
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();

  const filteredScreens = SCREENS.filter(
    (s) =>
      !q ||
      s.label.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.number.includes(q)
  );

  const filteredCustomers = q
    ? customers
        .filter(
          (c) =>
            c.id?.toLowerCase().includes(q) ||
            c.driver?.toLowerCase().includes(q) ||
            c.plan?.toLowerCase().includes(q) ||
            c.company?.toLowerCase().includes(q) ||
            c.group?.toLowerCase().includes(q)
        )
        .slice(0, 8)
    : [];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-md"
          aria-hidden="true"
        />

        {/* Modal Dialog */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: -10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -10 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="relative w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden z-10 flex flex-col soft-card"
          style={{
            background: "var(--surface-elevated)",
            borderColor: "var(--border-medium)",
            color: "var(--text-primary)",
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Command Palette"
        >
          {/* Search Header */}
          <div
            className="flex items-center gap-3 px-4 py-3.5 border-b"
            style={{
              borderColor: "var(--border-subtle)",
              background: "var(--surface-secondary)",
            }}
          >
            <Search size={18} style={{ color: "var(--accent-primary)" }} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search screen or subscriber account ID..."
              className="flex-1 bg-transparent border-0 outline-none text-xs sm:text-sm font-medium placeholder:text-[var(--text-faint)]"
              style={{ color: "var(--text-primary)" }}
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Clear query"
              >
                <X size={14} />
              </button>
            )}
            <kbd
              className="px-2 py-0.5 text-[9px] font-mono rounded border"
              style={{
                background: "var(--surface-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              ESC
            </kbd>
          </div>

          {/* Results Area */}
          <div className="max-h-80 overflow-y-auto p-2 space-y-3 text-xs">
            {/* Screens List */}
            {filteredScreens.length > 0 && (
              <div>
                <p
                  className="px-3 py-1 text-[9px] font-mono uppercase tracking-wider font-semibold"
                  style={{ color: "var(--text-faint)" }}
                >
                  PLATFORM CONSOLES
                </p>
                <div className="space-y-0.5 mt-1">
                  {filteredScreens.map((screen) => {
                    const Icon = ICON_MAP[screen.iconName] || Gauge;
                    return (
                      <button
                        key={screen.id}
                        onClick={() => {
                          onSelectScreen(screen.id);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors cursor-pointer group hover:bg-[var(--surface-secondary)]"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="p-1.5 rounded-lg transition-colors"
                            style={{
                              background: "var(--soft-blue)",
                              color: "var(--accent-primary)",
                            }}
                          >
                            <Icon size={16} />
                          </div>
                          <div>
                            <p className="font-semibold text-xs sm:text-sm" style={{ color: "var(--text-primary)" }}>
                              <span className="font-mono text-[10px] mr-1.5 opacity-60">
                                {screen.number}
                              </span>
                              {screen.label}
                            </p>
                            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                              {screen.description}
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          size={14}
                          className="opacity-0 group-hover:opacity-100 transition-opacity"
                          style={{ color: "var(--accent-primary)" }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Customers Search Results */}
            {filteredCustomers.length > 0 && (
              <div>
                <p
                  className="px-3 py-1 text-[9px] font-mono uppercase tracking-wider font-semibold"
                  style={{ color: "var(--text-faint)" }}
                >
                  SUBSCRIBER ACCOUNTS
                </p>
                <div className="space-y-0.5 mt-1">
                  {filteredCustomers.map((cust) => (
                    <button
                      key={cust.id}
                      onClick={() => {
                        onSelectScreen("customers");
                        if (onSelectCustomer) onSelectCustomer(cust);
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors cursor-pointer group hover:bg-[var(--surface-secondary)]"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-7 h-7 rounded-lg font-bold text-[10px] flex items-center justify-center font-mono border"
                          style={{
                            background: "var(--surface-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--accent-primary)",
                          }}
                        >
                          {cust.initials || "RQ"}
                        </div>
                        <div>
                          <p className="font-semibold font-mono text-xs" style={{ color: "var(--text-primary)" }}>
                            {cust.id}{" "}
                            <span className="font-sans font-normal text-[11px]" style={{ color: "var(--text-muted)" }}>
                              ({cust.plan} · {cust.group})
                            </span>
                          </p>
                          <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                            Driver: {cust.driver}
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <span
                          className="font-bold text-xs"
                          style={{
                            color:
                              (cust.risk || 0) >= 35
                                ? "var(--risk-text)"
                                : "var(--success-text)",
                          }}
                        >
                          {cust.risk}%
                        </span>
                        <p className="text-[10px]" style={{ color: "var(--text-faint)" }}>
                          {cust.revenue}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Loading indicator */}
            {loadingCustomers && query && (
              <div className="py-2 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
                Searching subscriber database...
              </div>
            )}

            {/* Empty state */}
            {filteredScreens.length === 0 && filteredCustomers.length === 0 && (
              <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                No consoles or customer accounts match &ldquo;{query}&rdquo;.
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
