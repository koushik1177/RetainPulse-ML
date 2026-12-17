"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  FlaskConical,
  Sparkles,
  AlertCircle,
  Loader2,
  Trash2,
  UserPlus,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Lightbulb,
} from "lucide-react";
import { CustomerJourneyData } from "@/lib/mock-data";
import { CustomerJourney } from "@/components/ui/customer-journey";
import {
  CustomerInputData,
  previewCustomer,
  createCustomer,
  ApiError,
} from "@/lib/api-client";
import { normalizeServices } from "@/lib/service-rules";

interface AddCustomerScreenProps {
  onNavigateToCustomer?: (customerId: string) => void;
}

const DEFAULT_FORM: CustomerInputData = {
  tenure: 12,
  monthly_charges: 70.0,
  contract: "Month-to-month",
  internet_service: "Fiber optic",
  payment_method: "Electronic check",
  paperless_billing: "Yes",
  tech_support: "No",
  online_security: "No",
  online_backup: "No",
  device_protection: "No",
  streaming_tv: "No",
  streaming_movies: "No",
  phone_service: "Yes",
  multiple_lines: "No",
  senior_citizen: 0,
};

const PRESETS: { name: string; data: CustomerInputData }[] = [
  {
    name: "High-risk new customer",
    data: {
      tenure: 1,
      monthly_charges: 85.0,
      contract: "Month-to-month",
      internet_service: "Fiber optic",
      payment_method: "Electronic check",
      paperless_billing: "Yes",
      tech_support: "No",
      online_security: "No",
      phone_service: "Yes",
      senior_citizen: 0,
    },
  },
  {
    name: "Loyal family",
    data: {
      tenure: 60,
      monthly_charges: 45.0,
      contract: "Two year",
      internet_service: "DSL",
      payment_method: "Credit card (automatic)",
      paperless_billing: "No",
      tech_support: "Yes",
      online_security: "Yes",
      phone_service: "Yes",
      senior_citizen: 0,
    },
  },
  {
    name: "Borderline",
    data: {
      tenure: 14,
      monthly_charges: 70.0,
      contract: "One year",
      internet_service: "Fiber optic",
      payment_method: "Bank transfer (automatic)",
      paperless_billing: "Yes",
      tech_support: "No",
      online_security: "Yes",
      phone_service: "Yes",
      senior_citizen: 0,
    },
  },
];

interface YesNoSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

function YesNoSelect({ id, label, value, onChange, error }: YesNoSelectProps) {
  return (
    <div>
      <label htmlFor={id} className="text-xs font-semibold block mb-1" style={{ color: "var(--text-primary)" }}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none cursor-pointer"
        style={{
          background: "var(--surface-secondary)",
          borderColor: "var(--border-medium)",
          color: "var(--text-primary)",
        }}
      >
        <option value="No">No</option>
        <option value="Yes">Yes</option>
      </select>
      {error && (
        <p className="text-[11px] mt-1 font-semibold" style={{ color: "var(--risk-text)" }}>{error}</p>
      )}
    </div>
  );
}

export function AddCustomerScreen({ onNavigateToCustomer }: AddCustomerScreenProps) {
  const [formData, setFormData] = useState<CustomerInputData>(DEFAULT_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [journeyPreview, setJourneyPreview] = useState<CustomerJourneyData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<{ message: string; is500?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedCustomer, setSavedCustomer] = useState<{
    id: string;
    risk: number;
    group: string;
    recommendedAction: string;
  } | null>(null);

  const noInternet = formData.internet_service === "No";

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const [chargesText, setChargesText] = useState(String(DEFAULT_FORM.monthly_charges));
  const [chargesInvalid, setChargesInvalid] = useState(false);

  const runPreview = useCallback(async (data: CustomerInputData) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++requestIdRef.current;
    const isStale = () => requestId !== requestIdRef.current;

    setPreviewLoading(true);
    setPreviewError(null);

    try {
      const preview = await previewCustomer(data, controller.signal);
      if (isStale()) return;
      setJourneyPreview(preview);
    } catch (err: unknown) {
      if (isStale() || (err instanceof Error && err.name === "AbortError")) {
        return;
      }
      console.warn("Live prediction preview error:", err);
      if (err instanceof ApiError && err.status === 422) {
        setJourneyPreview(null);
        setFieldErrors(err.fieldErrors || {});
        const details = Object.values(err.fieldErrors || {});
        setPreviewError({
          message: details.length ? `Please fix: ${details.join(" ")}` : "Invalid input parameters.",
          is500: false,
        });
        return;
      }
      const is500 = err instanceof ApiError ? err.status >= 500 || err.isNetworkError : true;
      setPreviewError({
        message: is500
          ? "Unable to reach FastAPI prediction engine. Check backend server on port 8000."
          : (err as Error).message || "Invalid input parameters.",
        is500,
      });
    } finally {
      if (!isStale()) setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (chargesInvalid) {
      abortControllerRef.current?.abort();
      requestIdRef.current++;
      setPreviewLoading(false);
      setJourneyPreview(null);
      return;
    }
    const timer = setTimeout(() => {
      runPreview(formData);
    }, 250);
    return () => clearTimeout(timer);
  }, [formData, chargesInvalid, runPreview]);

  const handleChange = (field: keyof CustomerInputData, value: string | number) => {
    setFormData((prev) => normalizeServices({ ...prev, [field]: value }));
    setSavedCustomer(null);
    setSaveError(null);
    setFieldErrors((prev) => {
      if (Object.keys(prev).length === 0) return prev;
      const next = { ...prev };
      delete next[field];
      if (field === "internet_service") {
        for (const k of ["online_security", "online_backup", "device_protection", "tech_support", "streaming_tv", "streaming_movies"]) {
          delete next[k];
        }
      }
      if (field === "phone_service") delete next.multiple_lines;
      return next;
    });
  };

  const handleChargesChange = (raw: string) => {
    setChargesText(raw);
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n) || n < 18 || n > 120) {
      setChargesInvalid(true);
      setFieldErrors((prev) => ({ ...prev, monthly_charges: "Enter a monthly charge between $18 and $120." }));
      setSavedCustomer(null);
      return;
    }
    setChargesInvalid(false);
    handleChange("monthly_charges", n);
  };

  const handleApplyPreset = (preset: (typeof PRESETS)[0]) => {
    setFormData(normalizeServices(preset.data));
    setChargesText(String(preset.data.monthly_charges));
    setChargesInvalid(false);
    setSavedCustomer(null);
    setSaveError(null);
    setFieldErrors({});
  };

  const handleClear = () => {
    setFormData(DEFAULT_FORM);
    setChargesText(String(DEFAULT_FORM.monthly_charges));
    setChargesInvalid(false);
    setSavedCustomer(null);
    setSaveError(null);
    setFieldErrors({});
  };

  // Extracted save logic so both form submit and retry button can call it safely
  const doSave = useCallback(async () => {
    if (saving || chargesInvalid) return;
    setSaving(true);
    setSaveError(null);
    setFieldErrors({});
    try {
      const result = await createCustomer(normalizeServices(formData));
      setSavedCustomer({
        id: result.id,
        risk: result.risk,
        group: result.group,
        recommendedAction: result.recommendedAction,
      });
    } catch (err: unknown) {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      } else {
        setSaveError((err as Error).message || "Failed to persist subscriber profile.");
      }
    } finally {
      setSaving(false);
    }
  }, [saving, chargesInvalid, formData]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    doSave();
  };

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto overflow-y-auto space-y-6 pb-28 select-text">
      {/* Top Header & Presets */}
      <div className="pb-3 border-b shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Add Customer
            </h1>
            <p className="text-xs sm:text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>
              Fill in key account details or pick a preset to preview churn predictions and save new records.
            </p>
          </div>

          {/* Demo Presets */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
            <span className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
              Quick Presets:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => handleApplyPreset(p)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer hover:bg-[var(--surface-secondary)] hover:border-[var(--accent-primary)] soft-card"
                  style={{
                    background: "var(--surface-primary)",
                    borderColor: "var(--border-medium)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Sparkles size={13} style={{ color: "var(--accent-primary)" }} />
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* How To Use Tip */}
        <div className="mt-3 p-2.5 rounded-xl border flex items-center gap-2.5 text-xs" style={{ background: "var(--soft-blue)", borderColor: "var(--border-subtle)" }}>
          <Lightbulb size={15} style={{ color: "var(--accent-primary)" }} className="shrink-0" />
          <span style={{ color: "var(--text-primary)" }}>
            <strong>How to use:</strong> Fill in account details or pick a preset to see instant model predictions and save new customer records.
          </span>
        </div>
      </div>

      {/* Success Banner */}
      {savedCustomer && (
        <div
          className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md shrink-0 soft-card"
          style={{ background: "var(--soft-teal)", borderColor: "var(--success-text)" }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-bold border shrink-0"
              style={{ background: "var(--surface-primary)", color: "var(--success-text)", borderColor: "transparent" }}
            >
              <CheckCircle2 size={20} />
            </div>
            <div>
              <h3 className="font-bold text-sm font-mono" style={{ color: "var(--text-primary)" }}>
                Customer account {savedCustomer.id} created and persisted!
              </h3>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                Model predicted risk: <strong className="font-mono text-[var(--accent-primary)]">{savedCustomer.risk}%</strong> · Group: <strong>{savedCustomer.group}</strong> · Action: <strong>{savedCustomer.recommendedAction}</strong>
              </p>
            </div>
          </div>
          {onNavigateToCustomer && (
            <button
              type="button"
              onClick={() => onNavigateToCustomer(savedCustomer.id)}
              className="px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 shadow-sm text-white hover:opacity-95"
              style={{ background: "var(--accent-primary)" }}
            >
              <span>View in Customers</span>
              <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}

      {/* 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 p-5 rounded-2xl border space-y-4 shadow-sm soft-card"
          style={{ background: "var(--surface-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="pb-3 border-b flex items-center justify-between" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="flex items-center gap-2">
              <FlaskConical size={16} style={{ color: "var(--accent-primary)" }} />
              <h2 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                Account Parameters
              </h2>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded" style={{ background: "var(--soft-blue)", color: "var(--accent-primary)" }}>
              AUTO-SCORING ACTIVE
            </span>
          </div>

          {/* Save Error */}
          {saveError && (
            <div
              className="p-3 rounded-xl border flex items-center justify-between text-xs"
              style={{ background: "var(--soft-coral)", borderColor: "var(--border-subtle)", color: "var(--risk-text)" }}
            >
              <div className="flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{saveError}</span>
              </div>
              <button
                type="button"
                onClick={doSave}
                className="underline text-xs cursor-pointer font-bold ml-2 shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* [1. TENURE & BILLING] */}
          <div className="space-y-3.5">
            <span className="text-[10px] font-mono uppercase font-bold tracking-wider block" style={{ color: "var(--text-faint)" }}>
              [1. TENURE &amp; BILLING]
            </span>

            {/* Tenure Slider */}
            <div>
              <div className="flex items-center justify-between mb-1.5 text-xs">
                <label htmlFor="tenure-slider" className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Tenure: <span className="font-mono font-bold text-[var(--accent-primary)]">{formData.tenure} months</span>
                </label>
                <span className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>0 to 72 months</span>
              </div>
              <input
                id="tenure-slider"
                type="range"
                min="0"
                max="72"
                value={formData.tenure}
                onChange={(e) => handleChange("tenure", parseInt(e.target.value) || 0)}
                className="w-full cursor-pointer accent-[var(--accent-primary)]"
              />
              {fieldErrors.tenure && (
                <p className="text-[11px] mt-1 font-semibold" style={{ color: "var(--risk-text)" }}>{fieldErrors.tenure}</p>
              )}
            </div>

            {/* Monthly Charges */}
            <div>
              <div className="flex items-center justify-between mb-1.5 text-xs">
                <label htmlFor="charges-input" className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Monthly Charges ($)
                </label>
                <span className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>$18 to $120</span>
              </div>
              <input
                id="charges-input"
                type="number"
                min="18"
                max="120"
                step="0.5"
                value={chargesText}
                aria-invalid={chargesInvalid}
                onChange={(e) => handleChargesChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border font-mono text-xs focus:outline-none transition"
                style={{
                  background: "var(--surface-secondary)",
                  borderColor: chargesInvalid ? "var(--accent-coral)" : "var(--border-medium)",
                  color: "var(--text-primary)",
                }}
              />
              {fieldErrors.monthly_charges && (
                <p className="text-[11px] mt-1 font-semibold" style={{ color: "var(--risk-text)" }}>{fieldErrors.monthly_charges}</p>
              )}
              {!fieldErrors.monthly_charges && !chargesInvalid && journeyPreview?.warnings?.map((w) => (
                <p key={w} className="text-[11px] mt-1 font-semibold" style={{ color: "var(--accent-amber)" }}>{w}</p>
              ))}
            </div>

            {/* Contract & Paperless Billing */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="contract-field" className="text-xs font-semibold block mb-1" style={{ color: "var(--text-primary)" }}>
                  Contract
                </label>
                <select
                  id="contract-field"
                  value={formData.contract}
                  onChange={(e) => handleChange("contract", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none cursor-pointer"
                  style={{ background: "var(--surface-secondary)", borderColor: "var(--border-medium)", color: "var(--text-primary)" }}
                >
                  <option value="Month-to-month">Month-to-month</option>
                  <option value="3 months">3 months</option>
                  <option value="6 months">6 months</option>
                  <option value="One year">One year</option>
                  <option value="Two year">Two year</option>
                </select>
                {fieldErrors.contract && (
                  <p className="text-[11px] mt-1 font-semibold" style={{ color: "var(--risk-text)" }}>{fieldErrors.contract}</p>
                )}
              </div>

              <div>
                <label htmlFor="paperless-field" className="text-xs font-semibold block mb-1" style={{ color: "var(--text-primary)" }}>
                  Paperless Billing
                </label>
                <select
                  id="paperless-field"
                  value={formData.paperless_billing ?? "Yes"}
                  onChange={(e) => handleChange("paperless_billing", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none cursor-pointer"
                  style={{ background: "var(--surface-secondary)", borderColor: "var(--border-medium)", color: "var(--text-primary)" }}
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
                {fieldErrors.paperless_billing && (
                  <p className="text-[11px] mt-1 font-semibold" style={{ color: "var(--risk-text)" }}>{fieldErrors.paperless_billing}</p>
                )}
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <label htmlFor="payment-field" className="text-xs font-semibold block mb-1" style={{ color: "var(--text-primary)" }}>
                Payment Method
              </label>
              <select
                id="payment-field"
                value={formData.payment_method}
                onChange={(e) => handleChange("payment_method", e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none cursor-pointer"
                style={{ background: "var(--surface-secondary)", borderColor: "var(--border-medium)", color: "var(--text-primary)" }}
              >
                <option value="Electronic check">Electronic check</option>
                <option value="Mailed check">Mailed check</option>
                <option value="Bank transfer (automatic)">Bank transfer (automatic)</option>
                <option value="Credit card (automatic)">Credit card (automatic)</option>
              </select>
            </div>
          </div>

          {/* [2. NETWORK & SERVICES] */}
          <div className="space-y-3.5 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <span className="text-[10px] font-mono uppercase font-bold tracking-wider block" style={{ color: "var(--text-faint)" }}>
              [2. NETWORK &amp; SERVICES]
            </span>

            <div className="grid grid-cols-2 gap-3">
              {/* Internet Service - full width */}
              <div className="col-span-2">
                <label htmlFor="internet-field" className="text-xs font-semibold block mb-1" style={{ color: "var(--text-primary)" }}>
                  Internet Service
                </label>
                <select
                  id="internet-field"
                  value={formData.internet_service}
                  onChange={(e) => handleChange("internet_service", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none cursor-pointer"
                  style={{ background: "var(--surface-secondary)", borderColor: "var(--border-medium)", color: "var(--text-primary)" }}
                >
                  <option value="Fiber optic">Fiber optic</option>
                  <option value="DSL">DSL</option>
                  <option value="No">No Internet Service</option>
                </select>
                {fieldErrors.internet_service && (
                  <p className="text-[11px] mt-1 font-semibold" style={{ color: "var(--risk-text)" }}>{fieldErrors.internet_service}</p>
                )}
              </div>

              {/* Only the most churn-relevant internet add-ons */}
              {noInternet ? (
                <p className="col-span-2 text-[11px]" style={{ color: "var(--text-muted)" }}>
                  No internet service — internet add-ons don&apos;t apply.
                </p>
              ) : (
                <>
                  <YesNoSelect
                    id="online-security-field"
                    label="Online Security"
                    value={formData.online_security ?? "No"}
                    error={fieldErrors.online_security}
                    onChange={(v) => handleChange("online_security", v)}
                  />
                  <YesNoSelect
                    id="tech-support-field"
                    label="Tech Support"
                    value={formData.tech_support ?? "No"}
                    error={fieldErrors.tech_support}
                    onChange={(v) => handleChange("tech_support", v)}
                  />
                </>
              )}

              {/* Phone Service */}
              <YesNoSelect
                id="phone-service-field"
                label="Phone Service"
                value={formData.phone_service ?? "Yes"}
                onChange={(v) => handleChange("phone_service", v)}
                error={fieldErrors.phone_service}
              />

              {/* Senior Citizen */}
              <div>
                <label htmlFor="senior-field" className="text-xs font-semibold block mb-1" style={{ color: "var(--text-primary)" }}>
                  Senior Citizen
                </label>
                <select
                  id="senior-field"
                  value={formData.senior_citizen}
                  onChange={(e) => handleChange("senior_citizen", Number(e.target.value) === 1 ? 1 : 0)}
                  className="w-full px-3 py-2 rounded-xl border text-xs focus:outline-none cursor-pointer"
                  style={{ background: "var(--surface-secondary)", borderColor: "var(--border-medium)", color: "var(--text-primary)" }}
                >
                  <option value={0}>No</option>
                  <option value={1}>Yes</option>
                </select>
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="pt-4 border-t flex items-center gap-3 shrink-0" style={{ borderColor: "var(--border-subtle)" }}>
            <button
              type="submit"
              disabled={saving || chargesInvalid}
              className="flex-1 py-3 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50 text-white hover:opacity-95"
              style={{ background: "var(--accent-primary)" }}
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  PERSISTING CUSTOMER...
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  Save Customer to Database
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClear}
              className="py-3 px-4 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-[var(--surface-secondary)]"
              style={{ background: "var(--surface-primary)", borderColor: "var(--border-medium)", color: "var(--text-muted)" }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset Form
            </button>
          </div>
        </form>

        {/* Right: Live Retention Journey Preview */}
        <div
          className="lg:col-span-7 lg:sticky lg:top-4 self-start p-5 rounded-2xl border space-y-4 shadow-sm soft-card"
          style={{ background: "var(--surface-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
            <div>
              <div className="flex items-center gap-2">
                <Sparkles size={16} style={{ color: "var(--accent-primary)" }} />
                <h3 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                  Live Customer Retention Journey Preview
                </h3>
              </div>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                Recalculated dynamically as you adjust parameters.
              </p>
            </div>
            {previewLoading && (
              <div className="flex items-center gap-1.5 text-xs font-mono font-semibold" style={{ color: "var(--accent-primary)" }}>
                <Loader2 size={13} className="animate-spin" />
                <span>RE-SCORING...</span>
              </div>
            )}
          </div>

          {/* Error Banner */}
          {previewError && (
            <div
              className="p-3.5 rounded-xl border text-xs space-y-2"
              style={{ background: "var(--soft-coral)", borderColor: "var(--border-subtle)", color: "var(--risk-text)" }}
            >
              <div className="flex items-center gap-2">
                <AlertCircle size={15} />
                <span className="font-semibold">{previewError.message}</span>
              </div>
              {previewError.is500 && (
                <button
                  type="button"
                  onClick={() => runPreview(formData)}
                  className="px-3 py-1.5 rounded-lg font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer text-white"
                  style={{ background: "var(--accent-coral)" }}
                >
                  <RefreshCw size={12} /> Retry Score
                </button>
              )}
            </div>
          )}

          {/* Journey Render */}
          {journeyPreview && !previewError?.is500 ? (
            <CustomerJourney journey={journeyPreview} />
          ) : !previewLoading && !previewError ? (
            <div className="py-24 text-center text-xs font-mono" style={{ color: "var(--text-muted)" }}>
              EDIT PROFILE PARAMETERS TO OBSERVE MODEL RETENTION PREDICTION.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
