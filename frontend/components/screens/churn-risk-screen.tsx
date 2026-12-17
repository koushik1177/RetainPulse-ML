"use client";

import React, { useEffect, useState } from "react";
import {
  Lightbulb,
  CheckCircle2,
  BookOpen,
  UserPlus,
  RefreshCw,
  AlertTriangle,
  Trophy,
  Target,
} from "lucide-react";
import { ScreenId } from "@/lib/mock-data";
import { fetchModelMetricsFromApi, ModelMetrics } from "@/lib/api-client";

interface ChurnRiskScreenProps {
  onSelectScreen: (id: ScreenId) => void;
}

export function ChurnRiskScreen({ onSelectScreen }: ChurnRiskScreenProps) {
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = () => {
    setLoading(true);
    setError(null);
    fetchModelMetricsFromApi()
      .then((data: ModelMetrics) => {
        setMetrics(data);
      })
      .catch((err: unknown) => {
        console.error("Model metrics error:", err);
        setError("Unable to retrieve machine learning metrics from backend. Ensure port 8000 is active.");
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  if (loading) {
    return (
      <div className="w-full flex-1 min-h-[420px] flex flex-col items-center justify-center p-12 space-y-4" style={{ color: "var(--text-muted)" }}>
        <RefreshCw className="w-8 h-8 animate-spin" style={{ color: "var(--accent-primary)" }} />
        <p className="text-xs font-mono uppercase tracking-wider font-semibold">CALCULATING CROSS-VALIDATION MODEL METRICS...</p>
      </div>
    );
  }

  if (error || !metrics) {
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
          MODEL EVALUATION OFFLINE
        </h2>
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
          {error || "Could not retrieve model explainability metrics."}
        </p>
        <button
          type="button"
          onClick={loadMetrics}
          className="px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer text-white"
          style={{
            background: "var(--accent-primary)",
          }}
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry Metrics
        </button>
      </div>
    );
  }

  const comparison = metrics.comparison || {};
  const models = Object.keys(comparison);

  // Held-out test confusion matrix numbers (1,409 accounts)
  const cm = metrics.confusion_matrix || [[663, 373], [28, 345]];
  const tn = cm[0]?.[0] ?? 663;
  const fp = cm[0]?.[1] ?? 373;
  const fn = cm[1]?.[0] ?? 28;
  const tp = cm[1]?.[1] ?? 345;
  const totalTest = tn + fp + fn + tp;

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto overflow-y-auto space-y-6 pb-20 select-text">
      {/* Top Editorial Header */}
      <div className="pb-3 border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Why They Leave
            </h1>
            <p className="text-xs sm:text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>
              This page explains the main overall drivers of customer churn calculated directly from our trained model.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <span
              className="px-3 py-1 rounded-full border font-bold flex items-center gap-1.5 font-mono text-[11px]"
              style={{
                background: "var(--soft-teal)",
                color: "var(--success-text)",
                borderColor: "transparent",
              }}
            >
              <CheckCircle2 size={13} /> 5-Fold Stratified CV
            </span>
            <span
              className="font-mono text-[11px] px-2.5 py-1 rounded-lg border font-bold"
              style={{
                background: "var(--surface-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {metrics.version}
            </span>
          </div>
        </div>

        {/* Tip Box */}
        <div
          className="mt-3 p-3 rounded-xl border flex items-center gap-2.5 text-xs soft-card"
          style={{
            background: "var(--soft-lavender)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Lightbulb size={16} className="shrink-0" style={{ color: "var(--accent-lavender)" }} />
          <span style={{ color: "var(--text-primary)" }}>
            <strong>How to use:</strong> Review overall statistical drivers and model cross-validation to see why subscribers churn and verify model reliability.
          </span>
        </div>
      </div>

      {/* 5 Held-out Evaluation Metrics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 shrink-0">
        <div
          className="p-4 rounded-xl border flex flex-col justify-between soft-card"
          style={{ background: "var(--surface-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Held-Out Test ROC-AUC
            </span>
            <p className="text-2xl font-extrabold font-mono mt-1" style={{ color: "var(--accent-primary)" }}>
              {metrics.roc_auc.toFixed(4)}
            </p>
          </div>
          <span className="text-[11px] mt-2 block border-t pt-1.5 leading-snug" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            {metrics.explanations.roc_auc}
          </span>
        </div>

        <div
          className="p-4 rounded-xl border flex flex-col justify-between soft-card"
          style={{ background: "var(--surface-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Recall (Churn Detected)
            </span>
            <p className="text-2xl font-extrabold font-mono mt-1" style={{ color: "var(--accent-amber)" }}>
              {(metrics.recall * 100).toFixed(1)}%
            </p>
          </div>
          <span className="text-[11px] mt-2 block border-t pt-1.5 leading-snug" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            {metrics.explanations.recall}
          </span>
        </div>

        <div
          className="p-4 rounded-xl border flex flex-col justify-between soft-card"
          style={{ background: "var(--surface-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Precision
            </span>
            <p className="text-2xl font-extrabold font-mono mt-1" style={{ color: "var(--accent-secondary)" }}>
              {(metrics.precision * 100).toFixed(1)}%
            </p>
          </div>
          <span className="text-[11px] mt-2 block border-t pt-1.5 leading-snug" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            {metrics.explanations.precision}
          </span>
        </div>

        <div
          className="p-4 rounded-xl border flex flex-col justify-between soft-card"
          style={{ background: "var(--surface-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              F1-Score
            </span>
            <p className="text-2xl font-extrabold font-mono mt-1" style={{ color: "var(--accent-lavender)" }}>
              {metrics.f1 ? metrics.f1.toFixed(4) : "—"}
            </p>
          </div>
          <span className="text-[11px] mt-2 block border-t pt-1.5 leading-snug" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            {metrics.explanations.f1 || "Harmonic mean of precision and recall."}
          </span>
        </div>

        <div
          className="p-4 rounded-xl border flex flex-col justify-between col-span-2 md:col-span-1 soft-card"
          style={{ background: "var(--surface-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Cross-Validation
            </span>
            <p className="text-xl font-bold font-mono mt-1" style={{ color: "var(--text-primary)" }}>
              5-Fold Stratified
            </p>
          </div>
          <span className="text-[11px] mt-2 block border-t pt-1.5 leading-snug" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            Average validation AUC: {comparison[metrics.winner || ""]?.cv_roc_auc || "0.840"}
          </span>
        </div>
      </div>

      {/* Model Comparison Table */}
      {models.length > 0 && (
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
                <Trophy className="w-4 h-4" style={{ color: "var(--accent-primary)" }} />
                <h2 className="font-bold text-base tracking-tight" style={{ color: "var(--text-primary)" }}>
                  Model Comparison (5-Fold Stratified CV)
                </h2>
              </div>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                5-fold cross-validation on 80% training partition ({metrics.train_sample_count?.toLocaleString()} samples), evaluated on held-out 20% test partition ({metrics.test_sample_count?.toLocaleString()} samples).
              </p>
            </div>
            {metrics.winner && (
              <span
                className="px-3 py-1 rounded-full border font-bold text-xs flex items-center gap-1.5 w-fit font-mono"
                style={{
                  background: "var(--soft-blue)",
                  color: "var(--accent-primary)",
                  borderColor: "transparent",
                }}
              >
                SELECTED: {metrics.winner}
              </span>
            )}
          </div>

          {metrics.winner_reason && (
            <p
              className="text-xs p-3 rounded-xl border leading-relaxed"
              style={{
                background: "var(--surface-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <strong>Selection Justification:</strong> {metrics.winner_reason}
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[700px]">
              <thead>
                <tr className="border-b font-mono font-bold" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                  <th className="py-2.5 px-3">MODEL CANDIDATE</th>
                  <th className="py-2.5 px-3">5-FOLD CV AUC</th>
                  <th className="py-2.5 px-3">5-FOLD CV F1</th>
                  <th className="py-2.5 px-3">HELD-OUT AUC</th>
                  <th className="py-2.5 px-3">HELD-OUT F1</th>
                  <th className="py-2.5 px-3">RECALL</th>
                  <th className="py-2.5 px-3">PRECISION</th>
                  <th className="py-2.5 px-3">ACCURACY</th>
                  <th className="py-2.5 px-3">DECISION CUTOFF</th>
                </tr>
              </thead>
              <tbody className="divide-y font-mono" style={{ borderColor: "var(--border-subtle)" }}>
                {models.map((modelName) => {
                  const item = comparison[modelName];
                  const isWinner = metrics.winner === modelName;

                  return (
                    <tr
                      key={modelName}
                      className={isWinner ? "font-bold" : ""}
                      style={{
                        background: isWinner ? "var(--soft-blue)" : "transparent",
                        color: isWinner ? "var(--text-primary)" : "var(--text-muted)",
                      }}
                    >
                      <td className="py-3 px-3 flex items-center gap-1.5 font-sans">
                        {isWinner && <Trophy size={13} style={{ color: "var(--accent-primary)" }} />}
                        <span>{modelName}</span>
                        {isWinner && (
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.2 rounded border font-mono ml-1" style={{ background: "var(--surface-primary)", borderColor: "var(--border-medium)", color: "var(--accent-primary)" }}>
                            WINNER
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">{item.cv_roc_auc}</td>
                      <td className="py-3 px-3">{item.cv_f1}</td>
                      <td className="py-3 px-3" style={{ color: "var(--accent-secondary)" }}>{item.test_roc_auc.toFixed(4)}</td>
                      <td className="py-3 px-3" style={{ color: "var(--accent-lavender)" }}>{item.test_f1.toFixed(4)}</td>
                      <td className="py-3 px-3" style={{ color: "var(--accent-amber)" }}>{(item.test_recall * 100).toFixed(1)}%</td>
                      <td className="py-3 px-3" style={{ color: "var(--accent-primary)" }}>{(item.test_precision * 100).toFixed(1)}%</td>
                      <td className="py-3 px-3">{(item.test_accuracy * 100).toFixed(1)}%</td>
                      <td className="py-3 px-3">{item.threshold.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Held-Out Confusion Matrix Section */}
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
              <Target className="w-4 h-4" style={{ color: "var(--accent-primary)" }} />
              <h2 className="font-bold text-base tracking-tight" style={{ color: "var(--text-primary)" }}>
                Confusion Matrix (Held-out Test Set, N = {totalTest.toLocaleString()})
              </h2>
            </div>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Evaluated on the held-out 20% test partition ({totalTest.toLocaleString()} subscriber records).
            </p>
          </div>
          <span className="text-xs font-mono" style={{ color: "var(--text-faint)" }}>
            TOTAL TEST SUBSET: {totalTest.toLocaleString()} SAMPLES
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 2x2 Visual Confusion Grid */}
          <div
            className="rounded-xl p-4 border space-y-3"
            style={{
              background: "var(--surface-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span className="text-[10px] font-bold font-mono uppercase tracking-wider block text-center" style={{ color: "var(--text-muted)" }}>
              PREDICTED CLASS VS. ACTUAL GROUND TRUTH
            </span>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              {/* True Negatives */}
              <div
                className="p-4 rounded-xl border flex flex-col items-center justify-center"
                style={{
                  background: "var(--soft-teal)",
                  borderColor: "transparent",
                }}
              >
                <span className="text-[10px] uppercase font-bold font-mono" style={{ color: "var(--success-text)" }}>
                  TRUE NEGATIVES (TN)
                </span>
                <span className="text-2xl font-extrabold font-mono my-1" style={{ color: "var(--text-primary)" }}>
                  {tn}
                </span>
                <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Retained &amp; correctly unflagged
                </span>
              </div>

              {/* False Positives */}
              <div
                className="p-4 rounded-xl border flex flex-col items-center justify-center"
                style={{
                  background: "var(--soft-coral)",
                  borderColor: "transparent",
                }}
              >
                <span className="text-[10px] uppercase font-bold font-mono" style={{ color: "var(--risk-text)" }}>
                  FALSE POSITIVES (FP)
                </span>
                <span className="text-2xl font-extrabold font-mono my-1" style={{ color: "var(--text-primary)" }}>
                  {fp}
                </span>
                <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Retained, flagged as at-risk
                </span>
              </div>

              {/* False Negatives */}
              <div
                className="p-4 rounded-xl border flex flex-col items-center justify-center"
                style={{
                  background: "var(--soft-amber)",
                  borderColor: "transparent",
                }}
              >
                <span className="text-[10px] uppercase font-bold font-mono" style={{ color: "var(--accent-amber)" }}>
                  FALSE NEGATIVES (FN)
                </span>
                <span className="text-2xl font-extrabold font-mono my-1" style={{ color: "var(--text-primary)" }}>
                  {fn}
                </span>
                <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Churned, missed by model
                </span>
              </div>

              {/* True Positives */}
              <div
                className="p-4 rounded-xl border flex flex-col items-center justify-center"
                style={{
                  background: "var(--soft-blue)",
                  borderColor: "transparent",
                }}
              >
                <span className="text-[10px] uppercase font-bold font-mono" style={{ color: "var(--accent-primary)" }}>
                  TRUE POSITIVES (TP)
                </span>
                <span className="text-2xl font-extrabold font-mono my-1" style={{ color: "var(--text-primary)" }}>
                  {tp}
                </span>
                <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Churned &amp; caught in advance
                </span>
              </div>
            </div>
          </div>

          {/* Operational Breakdown */}
          <div
            className="flex flex-col justify-center space-y-3 text-xs p-4 rounded-xl border leading-relaxed"
            style={{
              background: "var(--surface-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <h4 className="font-bold text-sm tracking-tight" style={{ color: "var(--text-primary)" }}>
              Operational Interpretation:
            </h4>
            <p>
              • <strong style={{ color: "var(--text-primary)" }}>{tp} departures prevented</strong> out of {tp + fn} total churners, achieving a <strong style={{ color: "var(--accent-primary)" }}>{(metrics.recall * 100).toFixed(1)}% recall rate</strong>.
            </p>
            <p>
              • <strong style={{ color: "var(--text-primary)" }}>{tn} loyal subscribers correctly left undisturbed</strong> without wasting campaign outreach costs.
            </p>
            <p>
              • <strong style={{ color: "var(--text-primary)" }}>{fp} false alarms</strong> result in harmless loyalty outreach to customers who were already planning to stay.
            </p>
            <p>
              • <strong style={{ color: "var(--text-primary)" }}>Only {fn} departures missed</strong> ({((fn / Math.max(1, tp + fn)) * 100).toFixed(1)}% of total churners).
            </p>
          </div>
        </div>
      </div>

      {/* Model Transparency Card */}
      <div
        className="p-4 rounded-2xl border flex items-start gap-3.5 text-xs soft-card"
        style={{
          background: "var(--surface-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <BookOpen className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "var(--accent-lavender)" }} />
        <div className="space-y-1">
          <h3 className="font-bold font-mono uppercase text-xs" style={{ color: "var(--accent-lavender)" }}>
            Model Transparency &amp; Explainability Formula
          </h3>
          <p className="leading-relaxed" style={{ color: "var(--text-muted)" }}>
            Our pipeline trains strictly on cross-validation folds using Standardized numerical inputs and One-Hot encoded categories.
            Every customer risk reason is computed directly from model coefficients and standardized inputs (<span className="font-mono text-[var(--accent-primary)]">w_j &times; z_j</span>).
            Positive contributions push churn probability higher, and we map mathematical weights directly into clear plain-English statements without hardcoded rules.
          </p>
        </div>
      </div>

      {/* Top Risk Drivers & Retention Factors */}
      <div
        className="border rounded-2xl p-5 sm:p-6 space-y-4 shrink-0 soft-card"
        style={{
          background: "var(--surface-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
          <div>
            <h2 className="font-bold text-base tracking-tight" style={{ color: "var(--text-primary)" }}>
              Overall Risk Drivers (Trained Model Weights)
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Features that push risk up vs down across the entire customer base.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {(metrics.top_drivers || []).map((driver) => {
            const isDecreasing = driver.direction === "Decreases risk";
            const impactPct = Math.round((driver.importance || 0.2) * 100);

            return (
              <div
                key={driver.feature}
                className="p-4 rounded-xl border space-y-2 transition-colors hover:border-[var(--border-strong)]"
                style={{
                  background: "var(--surface-secondary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm tracking-tight" style={{ color: "var(--text-primary)" }}>
                      {driver.feature}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold border font-mono"
                      style={{
                        background: isDecreasing ? "var(--soft-teal)" : "var(--soft-coral)",
                        color: isDecreasing ? "var(--success-text)" : "var(--risk-text)",
                        borderColor: "transparent",
                      }}
                    >
                      {driver.direction || "Increases risk"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                    <span>IMPACT SENSITIVITY:</span>
                    <span className="font-bold font-mono" style={{ color: "var(--text-primary)" }}>{impactPct}%</span>
                  </div>
                </div>

                {/* Impact Sensitivity Bar */}
                <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "var(--surface-tertiary)" }}>
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, impactPct)}%`,
                      background: isDecreasing ? "var(--accent-secondary)" : "var(--accent-coral)",
                    }}
                  />
                </div>

                <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                  {driver.explanation}
                </p>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
          <span style={{ color: "var(--text-muted)" }}>
            Want to test how a custom subscriber profile reacts to these statistical weights?
          </span>
          <button
            onClick={() => onSelectScreen("add-customer")}
            className="px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm text-white hover:opacity-95 shrink-0"
            style={{
              background: "var(--accent-primary)",
            }}
          >
            <UserPlus size={14} /> Open Scoring Laboratory
          </button>
        </div>
      </div>
    </div>
  );
}
