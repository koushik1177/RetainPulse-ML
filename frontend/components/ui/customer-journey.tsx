"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ArrowLeft,
  Presentation,
  Check,
  TrendingDown,
  TrendingUp,
  ShieldCheck,
  Zap,
  Target,
  Sparkles,
} from "lucide-react";
import { CustomerJourneyData } from "@/lib/mock-data";

interface CustomerJourneyProps {
  journey: CustomerJourneyData;
  className?: string;
  initialPresenterMode?: boolean;
}

export function CustomerJourney({
  journey,
  className = "",
  initialPresenterMode = false,
}: CustomerJourneyProps) {
  const [presenterMode, setPresenterMode] = useState(initialPresenterMode);
  const [activeStep, setActiveStep] = useState(0); // 0 to 5
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({
    0: false,
    1: false,
    2: false,
    3: false,
    4: false,
    5: false,
  });

  const toggleCollapse = (stepIndex: number) => {
    if (presenterMode) return;
    setCollapsed((prev) => ({ ...prev, [stepIndex]: !prev[stepIndex] }));
  };

  const isHighRisk = journey.risk.risk_pct >= journey.risk.threshold;

  const stepsMeta = [
    { number: 1, title: "Data", question: "Who is this customer?" },
    { number: 2, title: "Model", question: "What looked at them?" },
    { number: 3, title: "Risk Score", question: "How likely are they to leave?" },
    { number: 4, title: "Reasons", question: "Why are they at risk?" },
    { number: 5, title: "Offer", question: "What should we do?" },
    { number: 6, title: "Campaign", question: "Is it worth contacting them?" },
  ];

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Presenter Mode Controls Header */}
      <div
        className="flex items-center justify-between p-3 rounded-xl border"
        style={{
          background: "var(--surface-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <Presentation className="w-4 h-4" style={{ color: "var(--accent-primary)" }} />
          <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
            Classroom Presenter Mode
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPresenterMode(!presenterMode)}
          className={`px-3 py-1 text-xs font-medium rounded-full transition-all cursor-pointer ${
            presenterMode ? "font-bold shadow-sm" : ""
          }`}
          style={{
            background: presenterMode ? "var(--accent-primary)" : "var(--surface-tertiary)",
            color: presenterMode ? "#FFFFFF" : "var(--text-muted)",
          }}
        >
          {presenterMode ? "ACTIVE (Step-by-step)" : "OFF (All steps)"}
        </button>
      </div>

      {/* Presenter Stepper Controls */}
      {presenterMode && (
        <div
          className="p-3.5 rounded-xl border space-y-3"
          style={{
            background: "var(--surface-secondary)",
            borderColor: "var(--border-medium)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold font-mono" style={{ color: "var(--accent-primary)" }}>
              STEP {activeStep + 1} OF 6: {stepsMeta[activeStep].title.toUpperCase()}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveStep((prev) => Math.max(0, prev - 1))}
                disabled={activeStep === 0}
                className="flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border transition disabled:opacity-30 cursor-pointer"
                style={{
                  background: "var(--surface-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <ArrowLeft className="w-3 h-3" /> Back
              </button>
              <button
                type="button"
                onClick={() => setActiveStep((prev) => Math.min(5, prev + 1))}
                disabled={activeStep === 5}
                className="flex items-center gap-1 px-3 py-1 text-xs font-bold rounded-lg border transition disabled:opacity-30 cursor-pointer"
                style={{
                  background: "var(--accent-primary)",
                  borderColor: "transparent",
                  color: "#FFFFFF",
                }}
              >
                Next <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Step Selector Pills */}
          <div className="grid grid-cols-6 gap-1.5">
            {stepsMeta.map((s, idx) => (
              <button
                key={s.number}
                type="button"
                onClick={() => setActiveStep(idx)}
                className={`py-1 text-[10px] font-mono rounded font-semibold transition cursor-pointer border ${
                  activeStep === idx
                    ? "font-bold"
                    : idx < activeStep
                    ? ""
                    : "opacity-60"
                }`}
                style={{
                  background:
                    activeStep === idx
                      ? "var(--accent-primary)"
                      : idx < activeStep
                      ? "var(--soft-blue)"
                      : "transparent",
                  borderColor:
                    activeStep === idx
                      ? "transparent"
                      : "var(--border-subtle)",
                  color:
                    activeStep === idx
                      ? "#FFFFFF"
                      : idx < activeStep
                      ? "var(--accent-primary)"
                      : "var(--text-muted)",
                }}
              >
                {idx < activeStep ? `✓ S${s.number}` : `S${s.number}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Stepper Timeline */}
      <div className="space-y-3 relative">
        {/* STEP 1: DATA */}
        {(!presenterMode || activeStep === 0) && (
          <div className="rounded-xl border overflow-hidden" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
            <button
              type="button"
              onClick={() => toggleCollapse(0)}
              className="w-full p-3.5 flex items-center justify-between text-left cursor-pointer transition hover:bg-[var(--surface-tertiary)]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border" style={{ background: "var(--surface-tertiary)", borderColor: "var(--border-medium)", color: "var(--text-muted)" }}>
                    01
                  </span>
                  <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Data Profile</span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>“Who is this customer?”</span>
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Verified customer profile attributes and 3 engineered ML features.
                </p>
              </div>
              {!presenterMode && (collapsed[0] ? <ChevronDown size={14} /> : <ChevronUp size={14} />)}
            </button>

            {!collapsed[0] && (
              <div className="p-3.5 pt-0 space-y-3 text-xs border-t" style={{ borderColor: "var(--border-subtle)" }}>
                {/* Key churn-relevant fields only */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Tenure</span>
                    <span className="font-semibold font-mono">{journey.data.tenure} months</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Contract</span>
                    <span className="font-semibold">{journey.data.contract}</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Internet Service</span>
                    <span className="font-semibold">{journey.data.internet_service}</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Monthly Bill</span>
                    <span className="font-semibold font-mono">${journey.data.monthly_charges.toFixed(2)}/mo</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Payment Method</span>
                    <span className="font-semibold truncate block">{journey.data.payment_method}</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Paperless Billing</span>
                    <span className="font-semibold">{journey.data.paperless_billing}</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Tech Support</span>
                    <span className="font-semibold">{journey.data.tech_support}</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Online Security</span>
                    <span className="font-semibold">{journey.data.online_security}</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Phone Service</span>
                    <span className="font-semibold">{journey.data.phone_service}</span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Senior Citizen</span>
                    <span className="font-semibold">{journey.data.senior_citizen ? "Yes" : "No"}</span>
                  </div>
                </div>

                {/* 3 Engineered Features */}
                <div className="p-2.5 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-medium)" }}>
                  <span className="text-[10px] font-mono uppercase font-bold tracking-wider block mb-1.5" style={{ color: "var(--accent-primary)" }}>
                    3 Engineered Features
                  </span>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Add-on Services</span>
                      <span className="font-bold font-mono">{journey.data.addon_services_count} active</span>
                    </div>
                    <div>
                      <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Avg Monthly Paid</span>
                      <span className="font-bold font-mono">${journey.data.avg_monthly_charges.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Tenure Cohort</span>
                      <span className="font-bold">
                        {journey.data.is_new_customer ? "New (≤ 6 mo)" : "Established"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: MODEL */}
        {(!presenterMode || activeStep === 1) && (
          <div className="rounded-xl border overflow-hidden" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
            <button
              type="button"
              onClick={() => toggleCollapse(1)}
              className="w-full p-3.5 flex items-center justify-between text-left cursor-pointer transition hover:bg-[var(--surface-tertiary)]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border" style={{ background: "var(--surface-tertiary)", borderColor: "var(--border-medium)", color: "var(--text-muted)" }}>
                    02
                  </span>
                  <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Model Architecture</span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>“What looked at them?”</span>
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Trained ML pipeline and rigorous cross-validation methodology.
                </p>
              </div>
              {!presenterMode && (collapsed[1] ? <ChevronDown size={14} /> : <ChevronUp size={14} />)}
            </button>

            {!collapsed[1] && (
              <div className="p-3.5 pt-0 space-y-2.5 text-xs border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="p-2.5 rounded-lg border flex items-center justify-between mt-2" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                  <div>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Production Model</span>
                    <span className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>{journey.model.name}</span>
                  </div>
                  <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-md border font-mono" style={{ background: "var(--soft-lavender)", color: "var(--accent-lavender)", borderColor: "var(--border-subtle)" }}>
                    5-Fold Stratified CV
                  </span>
                </div>
                <div className="p-2.5 rounded-lg border text-[11px] leading-relaxed" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                  <strong className="block mb-0.5" style={{ color: "var(--text-primary)" }}>Scoring Guarantee:</strong>
                  {journey.model.note}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: RISK SCORE */}
        {(!presenterMode || activeStep === 2) && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{
              background: isHighRisk ? "var(--soft-coral)" : "var(--surface-secondary)",
              borderColor: isHighRisk ? "var(--border-subtle)" : "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => toggleCollapse(2)}
              className="w-full p-3.5 flex items-center justify-between text-left cursor-pointer transition hover:bg-[var(--surface-tertiary)]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border"
                    style={{
                      background: isHighRisk ? "var(--accent-coral)" : "var(--accent-secondary)",
                      color: "#FFFFFF",
                      borderColor: "transparent",
                    }}
                  >
                    03
                  </span>
                  <span
                    className="text-sm font-bold"
                    style={{ color: isHighRisk ? "var(--risk-text)" : "var(--accent-secondary)" }}
                  >
                    Risk Score &amp; Grouping
                  </span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>“How likely to churn?”</span>
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Predicted probability, decision cutoff, and dataset risk ranking.
                </p>
              </div>
              {!presenterMode && (collapsed[2] ? <ChevronDown size={14} /> : <ChevronUp size={14} />)}
            </button>

            {!collapsed[2] && (
              <div className="p-3.5 pt-0 space-y-3 text-xs border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="grid grid-cols-3 gap-2 text-center pt-2">
                  <div className="p-2.5 rounded-xl border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Probability</span>
                    <span
                      className="text-xl font-black font-mono mt-0.5 block"
                      style={{ color: isHighRisk ? "var(--risk-text)" : "var(--accent-secondary)" }}
                    >
                      {journey.risk.risk_pct.toFixed(1)}%
                    </span>
                    <span className="text-[9px] block mt-0.5" style={{ color: "var(--text-faint)" }}>
                      Cutoff: {journey.risk.threshold}%
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Retention Group</span>
                    <span className="font-bold text-xs mt-1 block" style={{ color: "var(--text-primary)" }}>
                      {journey.risk.customer_group}
                    </span>
                    <span className="text-[9px] block" style={{ color: "var(--text-faint)" }}>
                      {journey.risk.risk_level}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Dataset Rank</span>
                    <span className="font-bold text-xs font-mono mt-1 block" style={{ color: "var(--accent-amber)" }}>
                      {journey.risk.risk_rank}
                    </span>
                    <span className="text-[9px] block" style={{ color: "var(--text-faint)" }}>
                      Across 7,043 total
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: REASONS */}
        {(!presenterMode || activeStep === 3) && (
          <div className="rounded-xl border overflow-hidden" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
            <button
              type="button"
              onClick={() => toggleCollapse(3)}
              className="w-full p-3.5 flex items-center justify-between text-left cursor-pointer transition hover:bg-[var(--surface-tertiary)]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border" style={{ background: "var(--surface-tertiary)", borderColor: "var(--border-medium)", color: "var(--text-muted)" }}>
                    04
                  </span>
                  <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Model-Derived Reasons</span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>“Why are they at risk?”</span>
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Top 3 feature contributors computed from mathematical model weights.
                </p>
              </div>
              {!presenterMode && (collapsed[3] ? <ChevronDown size={14} /> : <ChevronUp size={14} />)}
            </button>

            {!collapsed[3] && (
              <div className="p-3.5 pt-0 space-y-2 text-xs border-t" style={{ borderColor: "var(--border-subtle)" }}>
                {journey.reasons.map((r, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg border flex items-start gap-2.5 mt-2"
                    style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}
                  >
                    <span
                      className="w-5 h-5 rounded-full font-bold text-[10px] font-mono flex items-center justify-center shrink-0 mt-0.5"
                      style={{
                        background: "var(--soft-amber)",
                        color: "var(--accent-amber)",
                      }}
                    >
                      {i + 1}
                    </span>
                    <div className="space-y-0.5">
                      <span className="font-semibold block" style={{ color: "var(--text-primary)" }}>
                        {r.reason}
                      </span>
                      <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                        {r.explanation}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 5: OFFER */}
        {(!presenterMode || activeStep === 4) && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{
              background: "var(--surface-secondary)",
              borderColor: "var(--border-medium)",
            }}
          >
            <button
              type="button"
              onClick={() => toggleCollapse(4)}
              className="w-full p-3.5 flex items-center justify-between text-left cursor-pointer transition hover:bg-[var(--surface-tertiary)]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border"
                    style={{
                      background: "var(--accent-primary)",
                      color: "#FFFFFF",
                      borderColor: "transparent",
                    }}
                  >
                    05
                  </span>
                  <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                    Recommended Retention Offer
                  </span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>“What action to take?”</span>
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Tailored action and the deterministic business rule behind it.
                </p>
              </div>
              {!presenterMode && (collapsed[4] ? <ChevronDown size={14} /> : <ChevronUp size={14} />)}
            </button>

            {!collapsed[4] && (
              <div className="p-3.5 pt-0 space-y-2.5 text-xs border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div
                  className="p-3 rounded-xl border flex items-center justify-between mt-2"
                  style={{ background: "var(--surface-elevated)", borderColor: "var(--border-medium)" }}
                >
                  <div>
                    <span className="text-[9px] uppercase font-mono font-bold tracking-wider block" style={{ color: "var(--accent-primary)" }}>
                      ACTION DIRECTIVE
                    </span>
                    <span className="text-sm font-bold block mt-0.5" style={{ color: "var(--text-primary)" }}>
                      {journey.offer.recommended_offer}
                    </span>
                  </div>
                  {journey.offer.offer_status === "Applied" ? (
                    <span
                      className="px-2.5 py-1 text-xs font-bold rounded-full border flex items-center gap-1 font-mono"
                      style={{
                        background: "var(--soft-teal)",
                        color: "var(--success-text)",
                        borderColor: "var(--accent-secondary)",
                      }}
                    >
                      <Check size={12} /> APPLIED
                    </span>
                  ) : (
                    <span
                      className="px-2 py-0.5 text-[10px] font-medium rounded border font-mono"
                      style={{
                        background: "var(--surface-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      NOT YET APPLIED
                    </span>
                  )}
                </div>
                <div
                  className="p-2 rounded-lg border text-[11px]"
                  style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
                >
                  <strong className="block mb-0.5" style={{ color: "var(--text-primary)" }}>Trigger Rule:</strong>
                  {journey.offer.rule}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 6: CAMPAIGN */}
        {(!presenterMode || activeStep === 5) && (
          <div className="rounded-xl border overflow-hidden" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
            <button
              type="button"
              onClick={() => toggleCollapse(5)}
              className="w-full p-3.5 flex items-center justify-between text-left cursor-pointer transition hover:bg-[var(--surface-tertiary)]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border" style={{ background: "var(--surface-tertiary)", borderColor: "var(--border-medium)", color: "var(--text-muted)" }}>
                    06
                  </span>
                  <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Campaign Economics</span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>“Is it worth contacting?”</span>
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Targeting eligibility, annual revenue at stake, and estimated contact cost.
                </p>
              </div>
              {!presenterMode && (collapsed[5] ? <ChevronDown size={14} /> : <ChevronUp size={14} />)}
            </button>

            {!collapsed[5] && (
              <div className="p-3.5 pt-0 space-y-2.5 text-xs border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div
                  className="p-2.5 rounded-lg border flex items-center justify-between mt-2"
                  style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}
                >
                  <div>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Campaign Allocation</span>
                    <span className="font-bold text-xs" style={{ color: "var(--text-primary)" }}>{journey.campaign.campaign_name}</span>
                  </div>
                  {journey.campaign.in_campaign ? (
                    <span
                      className="px-2.5 py-1 text-[10px] font-bold rounded-full border font-mono"
                      style={{
                        background: "var(--soft-teal)",
                        color: "var(--success-text)",
                        borderColor: "var(--accent-secondary)",
                      }}
                    >
                      INSIDE TARGET
                    </span>
                  ) : (
                    <span
                      className="px-2.5 py-1 text-[10px] font-medium rounded-full border font-mono"
                      style={{
                        background: "var(--surface-tertiary)",
                        color: "var(--text-faint)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      OUTSIDE TARGET
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Annual Revenue at Stake</span>
                    <span className="font-bold font-mono text-sm block mt-0.5" style={{ color: "var(--risk-text)" }}>
                      ${journey.campaign.annual_revenue_at_stake.toLocaleString()}/yr
                    </span>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ background: "var(--surface-elevated)", borderColor: "var(--border-subtle)" }}>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>Cost to Contact</span>
                    <span className="font-bold font-mono text-sm block mt-0.5" style={{ color: "var(--text-primary)" }}>
                      ${journey.campaign.cost_to_contact}
                    </span>
                    <span className="text-[9px] block" style={{ color: "var(--text-faint)" }}>
                      {journey.campaign.cost_label}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
