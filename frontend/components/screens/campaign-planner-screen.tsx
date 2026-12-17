"use client";

import React, { useState, useEffect, useId, useCallback, useRef } from "react";
import {
  SlidersHorizontal,
  RotateCcw,
  Download,
  AlertCircle,
  Lightbulb,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { Customer, ScreenId } from "@/lib/mock-data";
import { AnimatedNumber } from "@/components/ui/animated-number";
import {
  runCampaignSimulation,
  fetchCampaignTargets,
  getCampaignTargetsExportUrl,
  CampaignSimulationResult,
} from "@/lib/api-client";

interface CampaignPlannerScreenProps {
  onSelectScreen?: (id: ScreenId) => void;
  onSelectCustomer?: (customer: Customer) => void;
  updatedCustomer?: Customer | null;
}

export function CampaignPlannerScreen({
  onSelectCustomer,
  updatedCustomer,
}: CampaignPlannerScreenProps) {
  const [budget, setBudget] = useState(10000);
  const [costPerCustomer, setCostPerCustomer] = useState(10);
  const [saveRate, setSaveRate] = useState(10);
  const [strategy, setStrategy] = useState<"highest_risk" | "highest_expected_loss">("highest_risk");
  const [group, setGroup] = useState("All");

  const [simulation, setSimulation] = useState<CampaignSimulationResult | null>(null);
  const [isLoadingSim, setIsLoadingSim] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  const [targets, setTargets] = useState<Customer[]>([]);
  const [targetTotal, setTargetTotal] = useState(0);
  const [targetPage, setTargetPage] = useState(1);
  const targetPageSize = 10;
  const [isLoadingTargets, setIsLoadingTargets] = useState(false);

  const gradientId = useId();
  const simRequestRef = useRef(0);
  const targetsRequestRef = useRef(0);

  // Handle updated customer sync
  useEffect(() => {
    if (updatedCustomer) {
      setTargets((prev) =>
        prev.map((c) => (c.id === updatedCustomer.id ? { ...c, ...updatedCustomer } : c))
      );
    }
  }, [updatedCustomer]);

  const handleReset = () => {
    setBudget(10000);
    setCostPerCustomer(10);
    setSaveRate(10);
    setStrategy("highest_risk");
    setGroup("All");
    setTargetPage(1);
  };

  const fetchSimulation = useCallback(async () => {
    const requestId = ++simRequestRef.current;
    setIsLoadingSim(true);
    setSimError(null);
    try {
      const data = await runCampaignSimulation({
        budget,
        cost_per_customer: costPerCustomer,
        expected_save_rate: saveRate,
        strategy,
        group,
      });
      if (requestId !== simRequestRef.current) return; // newer settings already requested
      setSimulation(data);
    } catch (err: unknown) {
      if (requestId !== simRequestRef.current) return;
      console.warn("Failed to simulate campaign:", err);
      setSimError("Failed to calculate simulation economics. Verify backend service.");
    } finally {
      if (requestId === simRequestRef.current) setIsLoadingSim(false);
    }
  }, [budget, costPerCustomer, saveRate, strategy, group]);

  const fetchTargets = useCallback(async () => {
    const requestId = ++targetsRequestRef.current;
    setIsLoadingTargets(true);
    try {
      const data = await fetchCampaignTargets({
        budget,
        cost_per_customer: costPerCustomer,
        strategy,
        group,
        page: targetPage,
        pageSize: targetPageSize,
      });
      if (requestId !== targetsRequestRef.current) return;
      setTargets(data.items || []);
      setTargetTotal(data.total || 0);
    } catch (err: unknown) {
      if (requestId !== targetsRequestRef.current) return;
      console.warn("Failed to fetch campaign targets:", err);
      setTargets([]);
      setTargetTotal(0);
    } finally {
      if (requestId === targetsRequestRef.current) setIsLoadingTargets(false);
    }
  }, [budget, costPerCustomer, strategy, group, targetPage, targetPageSize]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSimulation();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchSimulation]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTargets();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchTargets]);

  useEffect(() => {
    setTargetPage(1);
  }, [budget, costPerCustomer, strategy, group]);

  const isBudgetTooSmall = costPerCustomer > budget;
  const totalPages = Math.max(1, Math.ceil(targetTotal / targetPageSize));

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto overflow-y-auto space-y-6 pb-24 select-text">
      {/* Top Header */}
      <div className="pb-3 border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Campaign Planner
            </h1>
            <p className="text-xs sm:text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>
              Simulate retention campaign ROI, compare strategies, and target high-risk or high-value accounts.
            </p>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer hover:bg-[var(--surface-secondary)] shrink-0 self-start sm:self-auto soft-card"
            style={{
              background: "var(--surface-primary)",
              borderColor: "var(--border-medium)",
              color: "var(--text-primary)",
            }}
          >
            <RotateCcw size={13} style={{ color: "var(--accent-primary)" }} /> Reset to defaults
          </button>
        </div>

        <div
          className="mt-3 p-3.5 rounded-xl border flex items-center gap-2.5 text-xs soft-card"
          style={{
            background: "var(--soft-blue)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Lightbulb size={16} className="shrink-0" style={{ color: "var(--accent-primary)" }} />
          <span style={{ color: "var(--text-primary)" }}>
            <strong>Decision-ready planner:</strong> Adjust budget, cost, and assumptions. Ranking can optimize for pure Churn Risk or Expected Annual Revenue Loss.
          </span>
        </div>
      </div>

      {/* Error state */}
      {simError && (
        <div
          className="p-4 rounded-xl border flex items-center justify-between text-xs"
          style={{
            background: "var(--soft-coral)",
            borderColor: "var(--border-subtle)",
            color: "var(--risk-text)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle size={16} className="shrink-0" />
            <span>{simError}</span>
          </div>
          <button
            onClick={() => fetchSimulation()}
            className="px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition cursor-pointer text-white"
            style={{
              background: "var(--accent-coral)",
            }}
          >
            <RefreshCw size={12} /> Retry
          </button>
        </div>
      )}

      {/* 2-Column Allocation Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Input Assumptions & Strategy (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          <div
            className="p-5 rounded-2xl border space-y-5 shadow-sm soft-card"
            style={{
              background: "var(--surface-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="pb-2 border-b flex items-center justify-between" style={{ borderColor: "var(--border-subtle)" }}>
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={16} style={{ color: "var(--accent-primary)" }} />
                <div>
                  <h2 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                    Campaign Inputs
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Adjust sliders or enter numbers directly.
                  </p>
                </div>
              </div>
            </div>

            {/* Input 1: Budget */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="budget-num-input" className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Campaign Budget:
                </label>
                <div className="flex items-center gap-1">
                  <span className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>$</span>
                  <input
                    id="budget-num-input"
                    type="number"
                    min={0}
                    max={500000}
                    step={500}
                    value={budget}
                    onChange={(e) => setBudget(Math.max(0, Number(e.target.value) || 0))}
                    className="w-24 px-2 py-1 rounded-lg border text-right font-mono font-bold text-xs focus:outline-none"
                    style={{
                      background: "var(--surface-secondary)",
                      borderColor: "var(--border-medium)",
                      color: "var(--accent-primary)",
                    }}
                  />
                </div>
              </div>
              <input
                type="range"
                min={500}
                max={50000}
                step={500}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full cursor-pointer accent-[var(--accent-primary)]"
              />
              <div className="flex justify-between text-[10px] font-mono" style={{ color: "var(--text-faint)" }}>
                <span>$500</span>
                <span>$25,000</span>
                <span>$50,000</span>
              </div>
            </div>

            {/* Input 2: Cost Per Customer */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cost-num-input" className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Cost per Contacted Customer:
                </label>
                <div className="flex items-center gap-1">
                  <span className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>$</span>
                  <input
                    id="cost-num-input"
                    type="number"
                    min={1}
                    max={500}
                    step={1}
                    value={costPerCustomer}
                    onChange={(e) => setCostPerCustomer(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 px-2 py-1 rounded-lg border text-right font-mono font-bold text-xs focus:outline-none"
                    style={{
                      background: "var(--surface-secondary)",
                      borderColor: "var(--border-medium)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={50}
                step={1}
                value={costPerCustomer}
                onChange={(e) => setCostPerCustomer(Number(e.target.value))}
                className="w-full cursor-pointer accent-[var(--accent-primary)]"
              />
              <div className="flex justify-between text-[10px] font-mono" style={{ color: "var(--text-faint)" }}>
                <span>$1</span>
                <span>$25</span>
                <span>$50</span>
              </div>
            </div>

            {/* Input 3: Expected Save Rate */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="save-rate-num-input" className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Expected Save Rate Assumption:
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="save-rate-num-input"
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={saveRate}
                    onChange={(e) => setSaveRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                    className="w-16 px-2 py-1 rounded-lg border text-right font-mono font-bold text-xs focus:outline-none"
                    style={{
                      background: "var(--surface-secondary)",
                      borderColor: "var(--border-medium)",
                      color: "var(--accent-secondary)",
                    }}
                  />
                  <span className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>%</span>
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={50}
                step={1}
                value={saveRate}
                onChange={(e) => setSaveRate(Number(e.target.value))}
                className="w-full cursor-pointer accent-[var(--accent-secondary)]"
              />
              <div className="flex justify-between text-[10px] font-mono" style={{ color: "var(--text-faint)" }}>
                <span>1%</span>
                <span>25%</span>
                <span>50%</span>
              </div>
              <p className="text-[10px] font-mono" style={{ color: "var(--accent-amber)" }}>
                *Simulation assumption: update with your historical retention conversion
              </p>
            </div>

            {/* Targeting Strategy Toggle */}
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <span className="text-xs font-semibold block" style={{ color: "var(--text-primary)" }}>
                Targeting Priority Strategy:
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStrategy("highest_risk")}
                  className={`p-3 rounded-xl text-xs text-left border transition cursor-pointer ${
                    strategy === "highest_risk"
                      ? "font-bold shadow-sm"
                      : "hover:bg-[var(--surface-secondary)]"
                  }`}
                  style={{
                    background:
                      strategy === "highest_risk"
                        ? "var(--soft-blue)"
                        : "var(--surface-primary)",
                    borderColor:
                      strategy === "highest_risk"
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <strong className="block text-xs" style={{ color: strategy === "highest_risk" ? "var(--accent-primary)" : "inherit" }}>
                    Highest Churn Risk
                  </strong>
                  <span className="text-[10px] block mt-0.5 opacity-80" style={{ color: "var(--text-muted)" }}>
                    Sort by probability &darr;
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setStrategy("highest_expected_loss")}
                  className={`p-3 rounded-xl text-xs text-left border transition cursor-pointer ${
                    strategy === "highest_expected_loss"
                      ? "font-bold shadow-sm"
                      : "hover:bg-[var(--surface-secondary)]"
                  }`}
                  style={{
                    background:
                      strategy === "highest_expected_loss"
                        ? "var(--soft-blue)"
                        : "var(--surface-primary)",
                    borderColor:
                      strategy === "highest_expected_loss"
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <strong className="block text-xs" style={{ color: strategy === "highest_expected_loss" ? "var(--accent-primary)" : "inherit" }}>
                    Highest Expected Loss
                  </strong>
                  <span className="text-[10px] block mt-0.5 opacity-80" style={{ color: "var(--text-muted)" }}>
                    Sort by risk &times; annual bill &darr;
                  </span>
                </button>
              </div>
            </div>

            {/* Quadrant Group Filter */}
            <div className="space-y-1.5 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <label htmlFor="target-group-field" className="text-xs font-semibold block" style={{ color: "var(--text-primary)" }}>
                Eligible Customer Quadrant:
              </label>
              <select
                id="target-group-field"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none cursor-pointer"
                style={{
                  background: "var(--surface-secondary)",
                  borderColor: "var(--border-medium)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="All">All Customer Groups</option>
                <option value="Save first">Save first (High risk &amp; high bill)</option>
                <option value="Worth a call">Worth a call (High risk &amp; low bill)</option>
                <option value="Watch">Watch (Moderate risk)</option>
                <option value="Safe">Safe (Low risk)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Right Column: Outcomes & Decision Economics (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Edge Case Banner */}
          {isBudgetTooSmall && (
            <div
              className="p-4 rounded-2xl border flex items-center gap-3 text-xs"
              style={{
                background: "var(--soft-amber)",
                borderColor: "transparent",
                color: "var(--accent-amber)",
              }}
            >
              <AlertCircle size={18} className="shrink-0" />
              <div>
                <strong className="block font-semibold">Budget insufficient to contact any subscriber</strong>
                <span>The cost per contact (${costPerCustomer}) exceeds total campaign capital (${budget.toLocaleString()}).</span>
              </div>
            </div>
          )}

          {/* Decision Verdict Banner */}
          {simulation && !isBudgetTooSmall && (
            <div
              className="p-4 rounded-2xl border flex items-center gap-3 text-xs soft-card"
              style={{
                background:
                  (simulation.net_benefit ?? 0) >= 0
                    ? "var(--soft-teal)"
                    : "var(--soft-coral)",
                borderColor: "transparent",
                color:
                  (simulation.net_benefit ?? 0) >= 0
                    ? "var(--success-text)"
                    : "var(--risk-text)",
              }}
            >
              {(simulation.net_benefit ?? 0) >= 0 ? (
                <CheckCircle2 size={20} className="shrink-0" />
              ) : (
                <AlertCircle size={20} className="shrink-0" />
              )}
              <div className="flex-1">
                <span className="font-bold text-sm block font-mono" style={{ color: "var(--text-primary)" }}>
                  DECISION VERDICT: {(simulation.net_benefit ?? 0) >= 0 ? "PROFITABLE INVESTMENT" : "DEFICIT EXPOSURE"}
                </span>
                <p className="mt-0.5 leading-relaxed text-xs opacity-90" style={{ color: "var(--text-primary)" }}>
                  {simulation.verdict || "Simulation calculated successfully."}
                </p>
              </div>
            </div>
          )}

          {/* 6 Key Campaign Metrics */}
          <div
            className="p-5 rounded-2xl border space-y-4 shadow-sm soft-card"
            style={{
              background: "var(--surface-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
              <h2 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                Projected Campaign Results
              </h2>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded" style={{ background: "var(--soft-blue)", color: "var(--accent-primary)" }}>
                {strategy === "highest_risk" ? "Highest Churn Risk" : "Highest Expected Loss"}
              </span>
            </div>

            {isLoadingSim && !simulation ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 animate-pulse">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-20 rounded-xl" style={{ background: "var(--surface-secondary)" }} />
                ))}
              </div>
            ) : simulation ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {/* 1. Contacted */}
                <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
                  <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
                    Customers Contacted
                  </span>
                  <p className="text-xl font-bold font-mono mt-1" style={{ color: "var(--text-primary)" }}>
                    <AnimatedNumber value={simulation.customers_contacted} />
                  </p>
                  <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    of {simulation.total_eligible?.toLocaleString()} eligible
                  </span>
                </div>

                {/* 2. Expected Saves */}
                <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
                  <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
                    Estimated Customers Saved
                  </span>
                  <p className="text-xl font-bold font-mono mt-1" style={{ color: "var(--success-text)" }}>
                    <AnimatedNumber value={simulation.estimated_saved} />
                  </p>
                  <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    from {simulation.expected_churners?.toFixed(0)} churners
                  </span>
                </div>

                {/* 3. Spend */}
                <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
                  <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
                    Campaign Spend
                  </span>
                  <p className="text-xl font-bold font-mono mt-1" style={{ color: "var(--text-primary)" }}>
                    ${simulation.spend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    {simulation.customers_contacted} &times; ${simulation.cost_per_customer}
                  </span>
                </div>

                {/* 4. Revenue Protected */}
                <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
                  <span className="text-xs font-semibold" style={{ color: "var(--accent-primary)" }}>
                    Revenue Protected
                  </span>
                  <p className="text-xl font-bold font-mono mt-1" style={{ color: "var(--accent-primary)" }}>
                    ${simulation.revenue_protected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    Annual subscription value
                  </span>
                </div>

                {/* 5. Net Benefit */}
                <div
                  className="p-3.5 rounded-xl border"
                  style={{
                    background: "var(--surface-secondary)",
                    borderColor: (simulation.net_benefit ?? 0) >= 0 ? "transparent" : "var(--border-subtle)",
                  }}
                >
                  <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
                    Net Benefit
                  </span>
                  <p
                    className="text-xl font-bold font-mono mt-1"
                    style={{
                      color: (simulation.net_benefit ?? 0) >= 0 ? "var(--success-text)" : "var(--risk-text)",
                    }}
                  >
                    ${(simulation.net_benefit ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    Revenue protected &minus; Spend
                  </span>
                </div>

                {/* 6. Break-Even Save Rate */}
                <div className="p-3.5 rounded-xl border" style={{ background: "var(--surface-secondary)", borderColor: "var(--border-subtle)" }}>
                  <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
                    Break-Even Save Rate
                  </span>
                  <p className="text-xl font-bold font-mono mt-1" style={{ color: "var(--accent-amber)" }}>
                    {(simulation.break_even_save_rate ?? 0).toFixed(1)}%
                  </p>
                  <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                    Min save rate to break even
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          {/* SVG Net Benefit Curve vs Budget */}
          {simulation && simulation.curve && simulation.curve.length > 0 && !isBudgetTooSmall && (
            <div
              className="p-5 rounded-2xl border space-y-3 shadow-sm soft-card"
              style={{
                background: "var(--surface-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                <div>
                  <h3 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                    Net Benefit vs. Campaign Budget Curve
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                    Models diminishing marginal returns as outreach scales to lower-risk cohorts.
                  </p>
                </div>
              </div>

              {/* Chart */}
              <div className="w-full overflow-hidden pt-2">
                {(() => {
                  const curve = simulation.curve || [];
                  const w = 560;
                  const h = 180;
                  const padLeft = 60;
                  const padRight = 30;
                  const padTop = 20;
                  const padBottom = 30;
                  const chartW = w - padLeft - padRight;
                  const chartH = h - padTop - padBottom;

                  const maxB = Math.max(...curve.map((p) => p.budget), budget, 1000);
                  const minBen = Math.min(0, ...curve.map((p) => p.net_benefit));
                  const maxBen = Math.max(1000, ...curve.map((p) => p.net_benefit));
                  const benRange = maxBen - minBen || 1;

                  const getX = (bVal: number) => padLeft + (bVal / maxB) * chartW;
                  const getY = (benVal: number) => padTop + chartH - ((benVal - minBen) / benRange) * chartH;

                  const yZero = getY(0);

                  const pathD = curve
                    .map((pt, i) => `${i === 0 ? "M" : "L"} ${getX(pt.budget).toFixed(1)} ${getY(pt.net_benefit).toFixed(1)}`)
                    .join(" ");

                  const areaD = `${pathD} L ${getX(curve[curve.length - 1].budget).toFixed(1)} ${yZero.toFixed(1)} L ${getX(curve[0].budget).toFixed(1)} ${yZero.toFixed(1)} Z`;

                  const curX = getX(Math.min(budget, maxB));
                  const curY = getY(simulation.net_benefit ?? 0);

                  return (
                    <svg
                      viewBox={`0 0 ${w} ${h}`}
                      className="w-full h-44 select-none"
                      aria-label="Net benefit versus budget chart"
                    >
                      <defs>
                        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--accent-secondary)" stopOpacity="0.30" />
                          <stop offset="100%" stopColor="var(--accent-secondary)" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {/* Zero line */}
                      <line
                        x1={padLeft}
                        y1={yZero}
                        x2={w - padRight}
                        y2={yZero}
                        stroke="var(--border-medium)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />

                      {/* Area Fill */}
                      <path d={areaD} fill={`url(#${gradientId})`} />

                      {/* Curve */}
                      <path d={pathD} fill="none" stroke="var(--accent-secondary)" strokeWidth="2.5" />

                      {/* Current Budget Marker */}
                      <line
                        x1={curX}
                        y1={padTop}
                        x2={curX}
                        y2={padTop + chartH}
                        stroke="var(--accent-primary)"
                        strokeDasharray="2 2"
                        strokeWidth="1.2"
                      />
                      <circle cx={curX} cy={curY} r="5" fill="var(--accent-primary)" stroke="var(--canvas)" strokeWidth="2" />

                      {/* Marker Label */}
                      <text
                        x={Math.min(curX + 8, w - padRight - 80)}
                        y={Math.max(curY - 8, padTop + 12)}
                        fill="var(--accent-primary)"
                        fontSize="10"
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        ${(simulation.net_benefit ?? 0) >= 0 ? "+" : ""}${Math.round(simulation.net_benefit ?? 0).toLocaleString()}
                      </text>

                      {/* Axis Labels */}
                      <text x={padLeft - 8} y={padTop + 10} fill="var(--text-muted)" fontSize="9" textAnchor="end" fontFamily="monospace">
                        ${Math.round(maxBen / 1000)}k
                      </text>
                      <text x={padLeft - 8} y={yZero + 3} fill="var(--text-muted)" fontSize="9" textAnchor="end" fontFamily="monospace">
                        $0
                      </text>
                      {minBen < 0 && (
                        <text x={padLeft - 8} y={padTop + chartH} fill="var(--risk-text)" fontSize="9" textAnchor="end" fontFamily="monospace">
                          -${Math.round(Math.abs(minBen) / 1000)}k
                        </text>
                      )}

                      <text x={padLeft} y={h - 8} fill="var(--text-muted)" fontSize="9" textAnchor="start" fontFamily="monospace">
                        $0
                      </text>
                      <text x={padLeft + chartW / 2} y={h - 8} fill="var(--text-muted)" fontSize="9" textAnchor="middle" fontFamily="monospace">
                        ${Math.round(maxB / 2000)}k budget
                      </text>
                      <text x={w - padRight} y={h - 8} fill="var(--text-muted)" fontSize="9" textAnchor="end" fontFamily="monospace">
                        ${Math.round(maxB / 1000)}k
                      </text>
                    </svg>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Scenario Sensitivity Analysis (Low / Base / High) */}
          {simulation && simulation.scenarios && !isBudgetTooSmall && (
            <div
              className="p-5 rounded-2xl border space-y-3 shadow-sm soft-card"
              style={{
                background: "var(--surface-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                <h3 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                  Scenario Sensitivity Analysis
                </h3>
                <span className="text-[10px] font-mono" style={{ color: "var(--text-faint)" }}>
                  DOWNSIDE VS. UPSIDE TOLERANCE
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[500px]">
                  <thead>
                    <tr className="border-b font-mono font-bold" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                      <th className="py-2 px-3">SCENARIO</th>
                      <th className="py-2 px-3">ASSUMED SAVE RATE</th>
                      <th className="py-2 px-3">EXPECTED SAVES</th>
                      <th className="py-2 px-3">REVENUE PROTECTED</th>
                      <th className="py-2 px-3">NET BENEFIT</th>
                      <th className="py-2 px-3">ROI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-subtle)" }}>
                    {/* Low */}
                    <tr>
                      <td className="py-2.5 px-3 font-sans font-semibold" style={{ color: "var(--risk-text)" }}>
                        Conservative (50% of assumption)
                      </td>
                      <td className="py-2.5 px-3">{simulation.scenarios.low.save_rate}%</td>
                      <td className="py-2.5 px-3">{simulation.scenarios.low.expected_saves}</td>
                      <td className="py-2.5 px-3" style={{ color: "var(--accent-primary)" }}>
                        ${simulation.scenarios.low.revenue_protected.toLocaleString()}
                      </td>
                      <td
                        className="py-2.5 px-3 font-bold"
                        style={{
                          color: simulation.scenarios.low.net_benefit >= 0 ? "var(--success-text)" : "var(--risk-text)",
                        }}
                      >
                        ${simulation.scenarios.low.net_benefit.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">{(simulation.scenarios.low.roi * 100).toFixed(0)}%</td>
                    </tr>

                    {/* Base */}
                    <tr style={{ background: "var(--soft-blue)" }}>
                      <td className="py-2.5 px-3 font-sans font-bold" style={{ color: "var(--accent-primary)" }}>
                        Baseline ({saveRate}%)
                      </td>
                      <td className="py-2.5 px-3 font-bold">{simulation.scenarios.base.save_rate}%</td>
                      <td className="py-2.5 px-3 font-bold">{simulation.scenarios.base.expected_saves}</td>
                      <td className="py-2.5 px-3 font-bold" style={{ color: "var(--accent-primary)" }}>
                        ${simulation.scenarios.base.revenue_protected.toLocaleString()}
                      </td>
                      <td
                        className="py-2.5 px-3 font-bold"
                        style={{
                          color: simulation.scenarios.base.net_benefit >= 0 ? "var(--success-text)" : "var(--risk-text)",
                        }}
                      >
                        ${simulation.scenarios.base.net_benefit.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-bold">{(simulation.scenarios.base.roi * 100).toFixed(0)}%</td>
                    </tr>

                    {/* High */}
                    <tr>
                      <td className="py-2.5 px-3 font-sans font-semibold" style={{ color: "var(--success-text)" }}>
                        Optimistic (150% of assumption)
                      </td>
                      <td className="py-2.5 px-3">{simulation.scenarios.high.save_rate}%</td>
                      <td className="py-2.5 px-3">{simulation.scenarios.high.expected_saves}</td>
                      <td className="py-2.5 px-3" style={{ color: "var(--accent-primary)" }}>
                        ${simulation.scenarios.high.revenue_protected.toLocaleString()}
                      </td>
                      <td
                        className="py-2.5 px-3 font-bold"
                        style={{
                          color: simulation.scenarios.high.net_benefit >= 0 ? "var(--success-text)" : "var(--risk-text)",
                        }}
                      >
                        ${simulation.scenarios.high.net_benefit.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">{(simulation.scenarios.high.roi * 100).toFixed(0)}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Target Customer List & CSV Export */}
      <div
        className="p-5 rounded-2xl border space-y-4 shadow-sm soft-card"
        style={{
          background: "var(--surface-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
          <div>
            <h2 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Campaign Target Accounts ({targetTotal.toLocaleString()})
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Customers prioritized for outreach based on your current budget and strategy settings.
            </p>
          </div>

          <a
            href={getCampaignTargetsExportUrl({
              budget,
              cost_per_customer: costPerCustomer,
              strategy,
              group,
            })}
            download="targeted_campaign_customers.csv"
            className="px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition self-start sm:self-auto shrink-0 shadow-sm text-white hover:opacity-95 cursor-pointer"
            style={{
              background: "var(--accent-primary)",
            }}
          >
            <Download size={13} /> Export Cohort (CSV)
          </a>
        </div>

        {isBudgetTooSmall ? (
          <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            Increase budget or lower cost per customer to view targeted accounts.
          </div>
        ) : isLoadingTargets ? (
          <div className="space-y-2 py-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-10 rounded-lg animate-pulse" style={{ background: "var(--surface-secondary)" }} />
            ))}
          </div>
        ) : targets.length === 0 ? (
          <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            No customer accounts match the current strategy and quadrant criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[700px]">
              <thead>
                <tr className="border-b font-mono font-bold" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                  <th className="py-2.5 px-3">CUSTOMER ID</th>
                  <th className="py-2.5 px-3">TENURE</th>
                  <th className="py-2.5 px-3">MONTHLY BILL</th>
                  <th className="py-2.5 px-3">CHURN RISK</th>
                  <th className="py-2.5 px-3">ANNUAL VALUE</th>
                  <th className="py-2.5 px-3">EXPECTED LOSS</th>
                  <th className="py-2.5 px-3">ACTION DIRECTIVE</th>
                </tr>
              </thead>
              <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-subtle)" }}>
                {targets.map((c) => {
                  const riskVal = typeof c.risk === "number" ? c.risk : 0;
                  const annRev = c.annualRevenueAtRisk ?? Math.round((c.rawRevenue || 0) * 12);
                  const expLoss = c.expectedLoss ?? Math.round((riskVal / 100) * annRev);

                  return (
                    <tr
                      key={c.id}
                      onClick={() => onSelectCustomer && onSelectCustomer(c)}
                      className="transition cursor-pointer group hover:bg-[var(--surface-secondary)]"
                    >
                      <td className="py-2.5 px-3 font-semibold group-hover:underline" style={{ color: "var(--accent-primary)" }}>
                        {c.id}
                      </td>
                      <td className="py-2.5 px-3 font-sans" style={{ color: "var(--text-primary)" }}>
                        {c.tenure} mo
                      </td>
                      <td className="py-2.5 px-3" style={{ color: "var(--text-primary)" }}>
                        ${c.rawRevenue?.toFixed(2) || "0.00"}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold border"
                          style={{
                            background:
                              riskVal >= 35
                                ? "var(--soft-coral)"
                                : "var(--soft-teal)",
                            color:
                              riskVal >= 35
                                ? "var(--risk-text)"
                                : "var(--success-text)",
                            borderColor: "transparent",
                          }}
                        >
                          {riskVal.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3" style={{ color: "var(--text-muted)" }}>
                        ${annRev.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-bold" style={{ color: "var(--risk-text)" }}>
                        ${expLoss.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-sans truncate max-w-[200px]" style={{ color: "var(--text-primary)" }}>
                        {c.recommendedAction || "Loyalty check-in"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between pt-4 border-t text-xs font-mono" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
              <span>
                PAGE {targetPage} OF {totalPages} ({targetTotal.toLocaleString()} TOTAL TARGETED ACCOUNTS)
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTargetPage((p) => Math.max(1, p - 1))}
                  disabled={targetPage <= 1}
                  className="px-2.5 py-1.5 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1 transition cursor-pointer"
                  style={{
                    background: "var(--surface-secondary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <ChevronLeft size={13} /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => setTargetPage((p) => Math.min(totalPages, p + 1))}
                  disabled={targetPage >= totalPages}
                  className="px-2.5 py-1.5 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1 transition cursor-pointer"
                  style={{
                    background: "var(--surface-secondary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  Next <ChevronRight size={13} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
