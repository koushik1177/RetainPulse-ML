"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  ArrowRight,
  Lightbulb,
  UsersRound,
  UserPlus,
  AlertTriangle,
  RefreshCw,
  Calculator,
  TrendingDown,
  Activity,
  Layers,
  Sparkles,
} from "lucide-react";
import { ScreenId } from "@/lib/mock-data";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { fetchOverviewSummary, OverviewSummary } from "@/lib/api-client";

interface DashboardScreenProps {
  onSelectScreen: (id: ScreenId) => void;
  onFilterGroup?: (groupName: string) => void;
}

export function DashboardScreen({ onSelectScreen, onFilterGroup }: DashboardScreenProps) {
  const [summary, setSummary] = useState<OverviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchOverviewSummary()
      .then((data) => {
        setSummary(data);
      })
      .catch((err) => {
        console.error("Overview summary error:", err);
        setError("FastAPI server offline or unreachable. Please verify backend service on port 8000.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleGroupClick = (group: string) => {
    if (onFilterGroup) {
      onFilterGroup(group);
    }
    onSelectScreen("customers");
  };

  if (loading) {
    return (
      <div className="w-full flex-1 min-h-[420px] flex flex-col items-center justify-center p-12 space-y-4" style={{ color: "var(--text-muted)" }}>
        <div className="relative">
          <RefreshCw className="w-8 h-8 animate-spin" style={{ color: "var(--accent-primary)" }} />
        </div>
        <p className="text-xs font-mono uppercase tracking-wider font-semibold" style={{ color: "var(--text-muted)" }}>
          INITIALIZING RETAINPULSE SUBSCRIBER INTELLIGENCE...
        </p>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="w-full flex-1 min-h-[420px] flex flex-col items-center justify-center p-8 max-w-md mx-auto text-center space-y-4">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center border"
          style={{
            background: "var(--soft-coral)",
            color: "var(--risk-text)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold font-mono tracking-tight" style={{ color: "var(--text-primary)" }}>
          BACKEND DISCONNECTED
        </h2>
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
          {error || "Could not connect to FastAPI server. Please ensure the backend is running on http://127.0.0.1:8000."}
        </p>
        <button
          type="button"
          onClick={loadSummary}
          className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer text-white"
          style={{
            background: "var(--accent-primary)",
          }}
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry Connection
        </button>
      </div>
    );
  }

  const saveFirstCount = summary.group_counts["Save first"] || 0;
  const saveFirstPct = summary.total_customers > 0
    ? ((saveFirstCount / summary.total_customers) * 100).toFixed(1)
    : "0.0";

  const medianCharges = summary.median_monthly_charges || 70.35;
  const riskCutoff = summary.risk_threshold || 35.0;

  // Decision ledger calculation (transparent 10% baseline assumption)
  const defaultSaveRate = 0.10;
  const estimatedSavedEq = Math.round(summary.customers_at_risk * defaultSaveRate);
  const revenueProtectedEq = Math.round(summary.total_revenue_at_risk * defaultSaveRate);

  return (
    <div className="w-full flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20 select-text overflow-y-auto">
      {/* Top Editorial Header */}
      <div className="pb-4 border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Overview
            </h1>
            <p className="text-xs sm:text-sm mt-1" style={{ color: "var(--text-muted)" }}>
              This page shows your total customer count, how many customers are at risk of leaving, and potential revenue at risk.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => onSelectScreen("customers")}
              className="px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer shadow-sm text-white hover:opacity-95"
              style={{
                background: "var(--accent-primary)",
              }}
            >
              <UsersRound size={15} /> View Customers
            </button>
            <button
              onClick={() => onSelectScreen("add-customer")}
              className="px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2 border transition cursor-pointer hover:bg-[var(--surface-secondary)]"
              style={{
                background: "var(--surface-primary)",
                borderColor: "var(--border-medium)",
                color: "var(--text-primary)",
              }}
            >
              <UserPlus size={14} style={{ color: "var(--accent-primary)" }} /> Add Customer
            </button>
          </div>
        </div>

        {/* Operational Tip Strip */}
        <div
          className="mt-4 p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
          style={{
            background: "var(--soft-blue)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <Lightbulb size={16} className="shrink-0" style={{ color: "var(--accent-primary)" }} />
            <span style={{ color: "var(--text-primary)" }}>
              <strong>How to use:</strong> Use this high-level summary to track overall retention health and see how many customers need action.
            </span>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-mono shrink-0" style={{ color: "var(--text-muted)" }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: "var(--accent-primary)" }} />
            <span>Risk Cutoff: {riskCutoff}%</span>
            <span>·</span>
            <span>Median Bill: ${medianCharges.toFixed(2)}/mo</span>
          </div>
        </div>
      </div>

      {/* 4 Asymmetric Executive Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        {/* Metric 1: Total Subscribers */}
        <div
          className="p-5 rounded-2xl border flex flex-col justify-between soft-card"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Customers
            </span>
            <UsersRound size={16} style={{ color: "var(--accent-primary)" }} />
          </div>
          <div className="my-3">
            <div className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight" style={{ color: "var(--text-primary)" }}>
              <AnimatedNumber value={summary.total_customers} decimals={0} />
            </div>
          </div>
          <div className="pt-2.5 border-t text-[11px]" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            Total active Telco accounts in dataset
          </div>
        </div>

        {/* Metric 2: Capital At Risk (Soft Coral Highlight) */}
        <div
          className="p-5 rounded-2xl border flex flex-col justify-between relative soft-card"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: "var(--risk-text)" }}>
              Annual revenue at risk
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md"
                style={{
                  background: "var(--soft-coral)",
                  color: "var(--risk-text)",
                }}
              >
                ≈ ${(summary.total_revenue_at_risk / 1_000_000).toFixed(2)}M
              </span>
              <TrendingDown size={15} style={{ color: "var(--risk-text)" }} />
            </div>
          </div>
          <div className="my-2.5">
            <div
              className="text-2xl sm:text-2xl lg:text-[22px] xl:text-[26px] font-extrabold font-mono tracking-tight whitespace-nowrap overflow-x-auto no-scrollbar"
              style={{ color: "var(--risk-text)" }}
              title={`Exact value: $${summary.total_revenue_at_risk.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            >
              <AnimatedNumber value={summary.total_revenue_at_risk} decimals={2} prefix="$" />
            </div>
          </div>
          <div className="pt-2.5 border-t text-[11px]" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            From {summary.customers_at_risk.toLocaleString()} accounts with risk &ge; {riskCutoff}%
          </div>
        </div>

        {/* Metric 3: Top Risk Driver (Analytical Amber/Lavender) */}
        <div
          className="p-5 rounded-2xl border flex flex-col justify-between soft-card"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Top risk driver
            </span>
            <Activity size={16} style={{ color: "var(--accent-amber)" }} />
          </div>
          <div className="my-3">
            <div className="text-lg sm:text-xl font-bold tracking-tight leading-snug line-clamp-2" style={{ color: "var(--accent-amber)" }}>
              {summary.top_risk_driver}
            </div>
          </div>
          <div className="pt-2.5 border-t text-[11px]" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            Calculated from trained model feature weights
          </div>
        </div>

        {/* Metric 4: Customers to save first (Soft Blue Priority) */}
        <div
          className="p-5 rounded-2xl border flex flex-col justify-between soft-card"
          style={{
            background: "var(--surface-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: "var(--accent-primary)" }}>
              Customers to save first
            </span>
            <Sparkles size={16} style={{ color: "var(--accent-primary)" }} />
          </div>
          <div className="my-3 flex items-baseline gap-2">
            <div className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight" style={{ color: "var(--text-primary)" }}>
              <AnimatedNumber value={saveFirstCount} decimals={0} />
            </div>
            <span className="text-xs font-mono font-bold" style={{ color: "var(--accent-primary)" }}>
              ({saveFirstPct}%)
            </span>
          </div>
          <div className="pt-2.5 border-t text-[11px]" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            Risk &ge; {riskCutoff}% &amp; monthly bill &gt; ${medianCharges.toFixed(2)}
          </div>
        </div>
      </div>

      {/* The 4 Customer Retention Groups */}
      <div
        className="border rounded-2xl p-5 sm:p-6 space-y-4 shrink-0 soft-card"
        style={{
          background: "var(--surface-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
          <div>
            <div className="flex items-center gap-2">
              <Layers size={16} style={{ color: "var(--accent-primary)" }} />
              <h2 className="text-base font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                4 Customer Retention Groups
              </h2>
            </div>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Click any card to view and filter those accounts in the Customers table.
            </p>
          </div>
          <span className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>
            Median Bill: ${medianCharges.toFixed(2)}/mo · Risk Threshold: {riskCutoff}%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              group: "Save first",
              count: summary.group_counts["Save first"] || 0,
              color: "var(--risk-text)",
              bgBadge: "var(--soft-coral)",
              desc: `Risk ≥ ${riskCutoff}% and monthly bill above median ($${medianCharges.toFixed(2)})`,
              hint: "Highest priority: high churn risk & high revenue loss.",
              percentOfTotal: ((summary.group_counts["Save first"] || 0) / summary.total_customers) * 100,
            },
            {
              group: "Worth a call",
              count: summary.group_counts["Worth a call"] || 0,
              color: "var(--accent-amber)",
              bgBadge: "var(--soft-amber)",
              desc: `Risk ≥ ${riskCutoff}% and bill at or below median ($${medianCharges.toFixed(2)})`,
              hint: "High churn risk but lower monthly revenue impact.",
              percentOfTotal: ((summary.group_counts["Worth a call"] || 0) / summary.total_customers) * 100,
            },
            {
              group: "Watch",
              count: summary.group_counts["Watch"] || 0,
              color: "var(--accent-lavender)",
              bgBadge: "var(--soft-lavender)",
              desc: `Risk between 20% and ${riskCutoff}% threshold`,
              hint: "Moderate risk: monitor for service issues or plan changes.",
              percentOfTotal: ((summary.group_counts["Watch"] || 0) / summary.total_customers) * 100,
            },
            {
              group: "Safe",
              count: summary.group_counts["Safe"] || 0,
              color: "var(--success-text)",
              bgBadge: "var(--soft-teal)",
              desc: `Low risk (below 20% churn probability)`,
              hint: "Stable accounts with multi-year contracts or long tenure.",
              percentOfTotal: ((summary.group_counts["Safe"] || 0) / summary.total_customers) * 100,
            },
          ].map((item) => (
            <button
              key={item.group}
              type="button"
              onClick={() => handleGroupClick(item.group)}
              className="p-4 rounded-xl border text-left flex flex-col justify-between transition-all duration-150 group cursor-pointer hover:border-[var(--accent-primary)] hover:translate-y-[-2px] soft-card-interactive"
              style={{
                background: "var(--surface-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span
                    className="px-2.5 py-1 rounded-md text-xs font-bold font-mono border"
                    style={{
                      background: item.bgBadge,
                      color: item.color,
                      borderColor: "transparent",
                    }}
                  >
                    {item.group}
                  </span>
                  <ArrowRight
                    size={14}
                    className="opacity-40 group-hover:opacity-100 group-hover:translate-x-1 transition-all"
                    style={{ color: "var(--accent-primary)" }}
                  />
                </div>

                <div className="flex items-baseline justify-between mt-3 mb-1">
                  <p className="text-2xl font-bold font-mono" style={{ color: "var(--text-primary)" }}>
                    {item.count.toLocaleString()}
                  </p>
                  <span className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                    {item.percentOfTotal.toFixed(1)}%
                  </span>
                </div>

                {/* Tactical Distribution Bar */}
                <div className="w-full h-1.5 rounded-full overflow-hidden mb-2" style={{ background: "var(--surface-tertiary)" }}>
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${item.percentOfTotal}%`,
                      background: item.color,
                    }}
                  />
                </div>

                <p className="text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
                  {item.desc}
                </p>
              </div>

              <p className="text-[10px] mt-3 pt-2 border-t" style={{ borderColor: "var(--border-subtle)", color: "var(--text-faint)" }}>
                {item.hint}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Decision-Making Instrument: Retention Impact Equation */}
      <div
        className="p-5 sm:p-6 rounded-2xl border space-y-4 shrink-0 soft-card"
        style={{
          background: "var(--surface-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4" style={{ color: "var(--accent-primary)" }} />
            <h3 className="text-xs font-bold uppercase tracking-wider font-mono" style={{ color: "var(--text-primary)" }}>
              Retention Impact Decision Instrument
            </h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded" style={{ background: "var(--soft-blue)", color: "var(--accent-primary)" }}>
            BASELINE RETENTION MODEL
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-center">
          <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
            <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: "var(--text-muted)" }}>
              At-Risk Accounts
            </span>
            <span className="text-xl font-bold font-mono mt-1 block" style={{ color: "var(--risk-text)" }}>
              {summary.customers_at_risk.toLocaleString()}
            </span>
            <span className="text-[10px] block mt-0.5" style={{ color: "var(--text-faint)" }}>
              Probability &ge; {riskCutoff}%
            </span>
          </div>

          <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
            <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: "var(--text-muted)" }}>
              Assumed Save Rate
            </span>
            <span className="text-xl font-bold font-mono mt-1 block" style={{ color: "var(--accent-primary)" }}>
              10.0%
            </span>
            <span className="text-[10px] block mt-0.5" style={{ color: "var(--text-faint)" }}>
              Baseline outreach success
            </span>
          </div>

          <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
            <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: "var(--text-muted)" }}>
              Estimated Retained
            </span>
            <span className="text-xl font-bold font-mono mt-1 block" style={{ color: "var(--success-text)" }}>
              ~{estimatedSavedEq.toLocaleString()}
            </span>
            <span className="text-[10px] block mt-0.5" style={{ color: "var(--text-faint)" }}>
              Accounts saved from churn
            </span>
          </div>

          <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
            <span className="text-[10px] uppercase font-bold tracking-wider block" style={{ color: "var(--text-muted)" }}>
              Revenue Protected
            </span>
            <span className="text-xl font-bold font-mono mt-1 block" style={{ color: "var(--accent-primary)" }}>
              ~${revenueProtectedEq.toLocaleString()}
            </span>
            <span className="text-[10px] block mt-0.5" style={{ color: "var(--text-faint)" }}>
              Annual subscription value preserved
            </span>
          </div>
        </div>

        <p className="text-[11px] text-center pt-1" style={{ color: "var(--text-muted)" }}>
          Mathematical formulation: At-risk cohort ({summary.customers_at_risk.toLocaleString()}) &times; 10% expected save rate = ~{estimatedSavedEq} accounts saved &rarr; ~${revenueProtectedEq.toLocaleString()} annual subscription value preserved.
        </p>
      </div>
    </div>
  );
}
