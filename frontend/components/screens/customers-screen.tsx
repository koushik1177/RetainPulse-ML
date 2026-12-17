"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
  Search,
  UsersRound,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  RefreshCw,
  Check,
  Lightbulb,
} from "lucide-react";
import { Customer, ScreenId } from "@/lib/mock-data";
import { RiskGauge } from "@/components/ui/risk-gauge";
import { fetchCustomersFromApi, fetchOverviewSummary } from "@/lib/api-client";

interface CustomersScreenProps {
  onSelectCustomer: (customer: Customer) => void;
  onSelectScreen?: (id: ScreenId) => void;
  selectedGroupFilter?: string;
  updatedCustomer?: Customer | null;
}

const PAGE_SIZE = 50;

export function CustomersScreen({
  onSelectCustomer,
  selectedGroupFilter,
  updatedCustomer,
}: CustomersScreenProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<string>(selectedGroupFilter || "All");
  const [page, setPage] = useState(1);
  const [riskThreshold, setRiskThreshold] = useState(35.0);

  // Sync external group filter
  useEffect(() => {
    if (selectedGroupFilter) {
      setSelectedGroup(selectedGroupFilter);
      setPage(1);
    }
  }, [selectedGroupFilter]);

  // Sync updated customer from drawer
  useEffect(() => {
    if (updatedCustomer) {
      setCustomers((prev) =>
        prev.map((c) => (c.id === updatedCustomer.id ? { ...c, ...updatedCustomer } : c))
      );
    }
  }, [updatedCustomer]);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);

    Promise.all([fetchCustomersFromApi(), fetchOverviewSummary()])
      .then(([customerData, summaryData]) => {
        if (customerData && Array.isArray(customerData)) {
          setCustomers(customerData);
        }
        if (summaryData?.risk_threshold) {
          setRiskThreshold(summaryData.risk_threshold);
        }
      })
      .catch((err) => {
        console.error("Customers screen load error:", err);
        setError("Unable to connect to backend service. Please ensure FastAPI server is running on port 8000.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filtered dataset
  const filteredCustomers = useMemo(() => {
    let result = customers;

    if (selectedGroup !== "All") {
      result = result.filter((c) => c.group === selectedGroup);
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter(
        (c) =>
          c.id?.toLowerCase().includes(q) ||
          c.driver?.toLowerCase().includes(q) ||
          c.plan?.toLowerCase().includes(q) ||
          c.company?.toLowerCase().includes(q) ||
          c.contract?.toLowerCase().includes(q) ||
          c.recommendedAction?.toLowerCase().includes(q)
      );
    }

    return result;
  }, [customers, selectedGroup, search]);

  useEffect(() => {
    setPage(1);
  }, [search, selectedGroup]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE));
  const paginatedCustomers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredCustomers.slice(start, start + PAGE_SIZE);
  }, [filteredCustomers, page]);

  // Derived KPIs from actual loaded dataset
  const atRiskCount = useMemo(() => {
    return customers.filter((c) => (c.risk || 0) >= riskThreshold).length;
  }, [customers, riskThreshold]);

  const annualRevenueAtRisk = useMemo(() => {
    return customers
      .filter((c) => (c.risk || 0) >= riskThreshold)
      .reduce((acc, c) => acc + (c.rawRevenue || 0) * 12.0, 0);
  }, [customers, riskThreshold]);

  const clearFilters = () => {
    setSearch("");
    setSelectedGroup("All");
  };

  const hasActiveFilters = search.trim() !== "" || selectedGroup !== "All";

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto overflow-hidden select-text">
      {/* Top Header & Console Metadata */}
      <div className="pb-3 border-b shrink-0 mb-3" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Customers
            </h1>
            <p className="text-xs sm:text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>
              This page lists all 7,043 Telco customers with their risk score, risk reasons, customer group, and recommended offer.
            </p>
          </div>

          {/* Search & Quadrant Filter Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5" style={{ color: "var(--text-faint)" }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, reason, or offer..."
                className="pl-9 pr-8 py-1.5 rounded-xl border text-xs focus:outline-none w-48 sm:w-60 font-medium transition"
                style={{
                  background: "var(--surface-primary)",
                  borderColor: "var(--border-medium)",
                  color: "var(--text-primary)",
                }}
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-2 text-[var(--text-faint)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Group Filter Pills */}
            <div
              className="flex p-1 rounded-xl border text-xs overflow-x-auto max-w-full"
              style={{
                background: "var(--surface-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {["All", "Save first", "Worth a call", "Watch", "Safe"].map((grp) => {
                const isSelected = selectedGroup === grp;
                return (
                  <button
                    key={grp}
                    onClick={() => setSelectedGroup(grp)}
                    className={`px-3 py-1 rounded-lg transition-all text-xs cursor-pointer whitespace-nowrap font-medium ${
                      isSelected ? "font-bold shadow-sm" : "hover:text-[var(--text-primary)]"
                    }`}
                    style={{
                      background: isSelected ? "var(--surface-primary)" : "transparent",
                      color: isSelected ? "var(--accent-primary)" : "var(--text-muted)",
                      border: isSelected ? "1px solid var(--border-medium)" : "1px solid transparent",
                    }}
                  >
                    {grp}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* How To Use Tip Box */}
        <div className="mt-3 p-2.5 rounded-xl border flex items-center gap-2.5 text-xs" style={{ background: "var(--soft-blue)", borderColor: "var(--border-subtle)" }}>
          <Lightbulb size={15} style={{ color: "var(--accent-primary)" }} className="shrink-0" />
          <span style={{ color: "var(--text-primary)" }}>
            <strong>How to use:</strong> Filter by customer group or search by ID. Click any customer row to open their 6-step journey drawer.
          </span>
        </div>

        {/* Filter State Pill Bar if Active */}
        {hasActiveFilters && (
          <div className="flex items-center gap-2 mt-2.5 pt-2 border-t text-xs" style={{ borderColor: "var(--border-subtle)" }}>
            <span className="text-[10px] font-mono uppercase font-bold" style={{ color: "var(--text-faint)" }}>
              Active Filters:
            </span>
            {selectedGroup !== "All" && (
              <span
                className="px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 border"
                style={{
                  background: "var(--soft-blue)",
                  borderColor: "var(--border-medium)",
                  color: "var(--accent-primary)",
                }}
              >
                Group: {selectedGroup}
                <button onClick={() => setSelectedGroup("All")} className="hover:opacity-75 cursor-pointer">
                  <X size={11} />
                </button>
              </span>
            )}
            {search.trim() && (
              <span
                className="px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 border"
                style={{
                  background: "var(--soft-blue)",
                  borderColor: "var(--border-medium)",
                  color: "var(--accent-primary)",
                }}
              >
                Query: &ldquo;{search}&rdquo;
                <button onClick={() => setSearch("")} className="hover:opacity-75 cursor-pointer">
                  <X size={11} />
                </button>
              </span>
            )}
            <button
              onClick={clearFilters}
              className="text-[11px] font-medium ml-1 cursor-pointer hover:underline"
              style={{ color: "var(--accent-primary)" }}
            >
              Reset all filters
            </button>
          </div>
        )}
      </div>

      {/* Backend Connection Error Banner */}
      {error && (
        <div
          className="mb-3 p-3.5 rounded-xl border flex items-start justify-between gap-4 shrink-0 text-xs"
          style={{
            background: "var(--soft-coral)",
            borderColor: "var(--border-subtle)",
            color: "var(--risk-text)",
          }}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="shrink-0 mt-0.5" size={16} />
            <div>
              <strong className="block font-semibold">Backend Connection Offline</strong>
              <p className="mt-0.5 opacity-90">{error}</p>
            </div>
          </div>
          <button
            onClick={loadData}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
            style={{
              background: "var(--surface-primary)",
              borderColor: "var(--border-medium)",
              color: "var(--risk-text)",
            }}
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            Retry
          </button>
        </div>
      )}

      {/* KPI Header Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3 shrink-0">
        <div
          className="p-3.5 rounded-xl border flex items-center justify-between soft-card"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Total Customer Accounts
            </span>
            <p className="text-xl font-bold font-mono mt-0.5" style={{ color: "var(--text-primary)" }}>
              {error ? "--" : customers.length.toLocaleString()}
            </p>
          </div>
          <UsersRound size={18} style={{ color: "var(--accent-primary)" }} />
        </div>

        <div
          className="p-3.5 rounded-xl border flex items-center justify-between soft-card"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: "var(--risk-text)" }}>
              Accounts at Risk (Risk &ge; {riskThreshold}%)
            </span>
            <p className="text-xl font-bold font-mono mt-0.5" style={{ color: "var(--risk-text)" }}>
              {error ? "--" : atRiskCount.toLocaleString()}
            </p>
          </div>
          <span className="text-xs font-mono font-bold" style={{ color: "var(--risk-text)" }}>
            {customers.length > 0 ? `${((atRiskCount / customers.length) * 100).toFixed(1)}%` : "0%"}
          </span>
        </div>

        <div
          className="p-3.5 rounded-xl border flex items-center justify-between soft-card"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Annual revenue at risk
            </span>
            <p className="text-lg sm:text-xl font-bold font-mono mt-0.5 whitespace-nowrap" style={{ color: "var(--accent-primary)" }}>
              {error
                ? "--"
                : `$${annualRevenueAtRisk.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`}
            </p>
          </div>
          <span className="text-[10px] font-mono" style={{ color: "var(--text-faint)" }}>
            12 MO RUN-RATE
          </span>
        </div>
      </div>

      {/* Main Customers Data Exploration Table with Horizontal Scroll Protection */}
      <div
        className="flex-1 border rounded-2xl overflow-hidden flex flex-col min-h-0 shadow-sm soft-card"
        style={{
          background: "var(--surface-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Scrollable Container with Minimum Width */}
        <div className="flex-1 overflow-x-auto overflow-y-auto">
          <div className="min-w-[860px]">
            {/* Table Header with Telemetry Step Badges */}
            <div
              className="grid grid-cols-12 gap-3 px-5 py-3 border-b text-xs font-semibold sticky top-0 z-10 items-center"
              style={{
                background: "var(--surface-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <div className="col-span-2">Customer ID</div>
              <div className="col-span-2 flex items-center gap-1.5">
                <span>Contract</span>
                <span className="px-1.5 py-0.5 text-[9px] font-bold rounded border font-mono" style={{ background: "var(--soft-blue)", borderColor: "var(--border-subtle)", color: "var(--accent-primary)" }}>
                  Step 1
                </span>
              </div>
              <div className="col-span-1">Tenure</div>
              <div className="col-span-1">Monthly bill</div>
              <div className="col-span-2 flex items-center gap-1.5">
                <span>Risk %</span>
                <span className="px-1.5 py-0.5 text-[9px] font-bold rounded border font-mono" style={{ background: "var(--soft-coral)", borderColor: "var(--border-subtle)", color: "var(--risk-text)" }}>
                  Step 3
                </span>
              </div>
              <div className="col-span-2 flex items-center gap-1.5">
                <span>Top reason</span>
                <span className="px-1.5 py-0.5 text-[9px] font-bold rounded border font-mono" style={{ background: "var(--soft-amber)", borderColor: "var(--border-subtle)", color: "var(--accent-amber)" }}>
                  Step 4
                </span>
              </div>
              <div className="col-span-2 flex items-center gap-1.5">
                <span>Offer</span>
                <span className="px-1.5 py-0.5 text-[9px] font-bold rounded border font-mono" style={{ background: "var(--soft-teal)", borderColor: "var(--border-subtle)", color: "var(--success-text)" }}>
                  Step 5
                </span>
              </div>
            </div>

            {/* Table Rows (Click opens drawer) */}
            <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
              {paginatedCustomers.map((customer) => {
                const isHigh = (customer.risk || 0) >= riskThreshold;

                return (
                  <div
                    key={customer.id}
                    onClick={() => onSelectCustomer(customer)}
                    className="grid grid-cols-12 gap-3 px-5 py-3 items-center transition-colors cursor-pointer group hover:bg-[var(--surface-secondary)]"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectCustomer(customer);
                      }
                    }}
                    aria-label={`Open retention journey for customer ${customer.id}`}
                  >
                    {/* ID + Quadrant Badge */}
                    <div className="col-span-2 flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-7 h-7 rounded-lg font-bold text-[10px] flex items-center justify-center font-mono shrink-0 border group-hover:scale-105 transition-transform"
                        style={{
                          background: "var(--soft-blue)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent-primary)",
                        }}
                      >
                        {customer.initials || "RQ"}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-xs font-mono truncate group-hover:text-[var(--accent-primary)] transition-colors" style={{ color: "var(--text-primary)" }}>
                          {customer.id}
                        </p>
                        <span
                          className="inline-block px-1.5 py-0.2 text-[9px] rounded font-bold border mt-0.5 font-mono"
                          style={{
                            background:
                              customer.group === "Save first"
                                ? "var(--soft-coral)"
                                : customer.group === "Worth a call"
                                ? "var(--soft-amber)"
                                : customer.group === "Watch"
                                ? "var(--soft-lavender)"
                                : "var(--soft-teal)",
                            color:
                              customer.group === "Save first"
                                ? "var(--risk-text)"
                                : customer.group === "Worth a call"
                                ? "var(--accent-amber)"
                                : customer.group === "Watch"
                                ? "var(--lavender-text)"
                                : "var(--success-text)",
                            borderColor: "transparent",
                          }}
                        >
                          {customer.group}
                        </span>
                      </div>
                    </div>

                    {/* Contract (Step 1) */}
                    <div className="col-span-2 text-xs min-w-0">
                      <p className="font-medium truncate" style={{ color: "var(--text-primary)" }}>{customer.contract}</p>
                      <p className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>{customer.plan}</p>
                    </div>

                    {/* Tenure */}
                    <div className="col-span-1 text-xs font-mono font-medium" style={{ color: "var(--text-primary)" }}>
                      {customer.tenure} mo
                    </div>

                    {/* Monthly Bill */}
                    <div className="col-span-1 text-xs font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
                      ${customer.monthlyCharges?.toFixed(2) || (customer.rawRevenue ? customer.rawRevenue.toFixed(2) : "--")}
                    </div>

                    {/* Risk % (Step 3) */}
                    <div className="col-span-2 flex items-center gap-2">
                      <RiskGauge value={customer.risk || 0} size={28} strokeWidth={3} showText={false} />
                      <div>
                        <span
                          className="font-bold text-xs font-mono"
                          style={{
                            color: (customer.risk || 0) >= 75
                              ? "var(--risk-text)"
                              : isHigh
                              ? "var(--accent-amber)"
                              : (customer.risk || 0) >= 20
                              ? "var(--accent-primary)"
                              : "var(--success-text)",
                          }}
                        >
                          {customer.risk}%
                        </span>
                        <span className="block text-[10px]" style={{ color: "var(--text-muted)" }}>
                          {customer.riskLevel || ((customer.risk ?? 0) >= 75 ? "Very High Risk" : (customer.risk ?? 0) >= 35 ? "High Risk" : (customer.risk ?? 0) >= 20 ? "Moderate Risk" : "Low Risk")}
                        </span>
                      </div>
                    </div>

                    {/* Key Risk Reason (Step 4) */}
                    <div className="col-span-2 min-w-0">
                      <span
                        className="inline-block px-2 py-0.5 rounded text-[11px] truncate max-w-full font-medium border"
                        style={{
                          background: "var(--surface-secondary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {customer.driver || (customer.reasons && customer.reasons[0]) || "Month-to-month contract"}
                      </span>
                    </div>

                    {/* Recommended Action (Step 5) & Status */}
                    <div className="col-span-2 flex items-center justify-between gap-1.5 min-w-0">
                      <p className="font-semibold text-xs truncate" style={{ color: "var(--text-primary)" }}>
                        {customer.recommendedAction || "Offer a 1-year contract"}
                      </p>
                      {customer.offerStatus === "Applied" ? (
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold font-mono border flex items-center gap-0.5 shrink-0"
                          style={{
                            background: "var(--soft-teal)",
                            color: "var(--success-text)",
                            borderColor: "transparent",
                          }}
                        >
                          <Check size={11} /> Applied
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {loading && (
                <div className="py-16 text-center text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                  RETRIEVING 7,043 TELCO CUSTOMER RECORDS FROM DATABASE...
                </div>
              )}

              {!loading && error && (
                <div className="py-16 text-center text-xs" style={{ color: "var(--risk-text)" }}>
                  Backend server unreachable. Click &quot;Retry&quot; above to re-establish connection.
                </div>
              )}

              {!loading && !error && filteredCustomers.length === 0 && (
                <div className="py-16 text-center text-xs space-y-2" style={{ color: "var(--text-muted)" }}>
                  <p>No customer accounts match &ldquo;{search}&rdquo; in quadrant &ldquo;{selectedGroup}&rdquo;.</p>
                  <button
                    onClick={clearFilters}
                    className="px-3 py-1.5 rounded-lg border font-bold text-xs transition cursor-pointer"
                    style={{
                      background: "var(--soft-blue)",
                      borderColor: "transparent",
                      color: "var(--accent-primary)",
                    }}
                  >
                    Clear Filter Criteria
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer info & Pagination Controls */}
        <div
          className="px-5 py-3 border-t flex flex-col sm:flex-row items-center justify-between gap-2 text-xs shrink-0 font-mono"
          style={{
            background: "var(--surface-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <span>
            {error
              ? "Telco Customer Churn Dataset · Disconnected"
              : `Showing ${
                  filteredCustomers.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
                }–${Math.min(page * PAGE_SIZE, filteredCustomers.length)} of ${filteredCustomers.length.toLocaleString()} matching accounts`}
          </span>

          {!error && filteredCustomers.length > 0 && (
            <div className="flex items-center gap-3">
              <span className="text-[11px]" style={{ color: "var(--text-faint)" }}>
                PAGE {page} OF {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-2.5 py-1 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed text-xs flex items-center gap-1 transition cursor-pointer"
                  style={{
                    background: "var(--surface-primary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={13} /> Prev
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-2.5 py-1 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed text-xs flex items-center gap-1 transition cursor-pointer"
                  style={{
                    background: "var(--surface-primary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  aria-label="Next page"
                >
                  Next <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
