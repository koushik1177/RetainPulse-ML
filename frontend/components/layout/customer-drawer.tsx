"use client";

import React, { useEffect, useState, useRef } from "react";
import { Check, CheckCircle2, Loader2, X, ShieldAlert, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Customer, CustomerJourneyData } from "@/lib/mock-data";
import { fetchCustomerJourney, applyCustomerOffer } from "@/lib/api-client";
import { RiskGauge } from "@/components/ui/risk-gauge";
import { CustomerJourney } from "@/components/ui/customer-journey";

interface CustomerDrawerProps {
  customer: Customer | null;
  onClose: () => void;
  onOfferApplied?: (updatedCustomer: Customer) => void;
}

export function CustomerDrawer({
  customer,
  onClose,
  onOfferApplied,
}: CustomerDrawerProps) {
  const [journey, setJourney] = useState<CustomerJourneyData | null>(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [offerStatus, setOfferStatus] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const currentCustomerIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!customer) {
      setJourney(null);
      currentCustomerIdRef.current = null;
      setOfferStatus(null);
      setApplyError(null);
      return;
    }

    // Avoid re-fetching and flashing when onOfferApplied updates the same customer
    if (currentCustomerIdRef.current === customer.id) {
      if (customer.offerStatus) {
        setOfferStatus(customer.offerStatus);
      }
      return;
    }

    currentCustomerIdRef.current = customer.id;
    setOfferStatus(customer.offerStatus || null);
    setApplyError(null);
    setLoading(true);

    fetchCustomerJourney(customer.id)
      .then((data) => {
        setJourney(data);
        if (data.offer?.offer_status) {
          setOfferStatus(data.offer.offer_status);
        }
      })
      .catch((err) => {
        console.error("Failed to load customer journey:", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [customer]);

  if (!customer) return null;

  const handleToggleOffer = async () => {
    if (applying) return;
    setApplying(true);
    setApplyError(null);
    const nextStatus = isApplied ? null : "Applied";
    try {
      await applyCustomerOffer(customer.id, nextStatus || "None");
      setOfferStatus(nextStatus);
      if (journey) {
        setJourney({
          ...journey,
          offer: {
            ...journey.offer,
            offer_status: nextStatus,
          },
        });
      }
      if (onOfferApplied) {
        onOfferApplied({
          ...customer,
          offerStatus: nextStatus,
        });
      }
    } catch (err: unknown) {
      console.error("Failed to update offer:", err);
      setApplyError((err as Error)?.message || "Couldn't save offer status. Please retry.");
    } finally {
      setApplying(false);
    }
  };

  const isApplied = offerStatus === "Applied";

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 overflow-hidden flex justify-end" role="dialog" aria-modal="true">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          aria-hidden="true"
        />

        {/* Dossier Drawer Panel */}
        <motion.div
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", stiffness: 350, damping: 32 }}
          className="relative w-full max-w-xl h-full shadow-2xl z-10 flex flex-col border-l"
          style={{
            background: "var(--surface-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          {/* Dossier Header */}
          <div
            className="p-5 border-b flex items-center justify-between shrink-0"
            style={{
              background: "var(--surface-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-4">
              <RiskGauge value={customer.risk || 0} size={56} strokeWidth={5} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded font-bold border"
                    style={{
                      background: "var(--soft-blue)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent-primary)",
                    }}
                  >
                    CUSTOMER
                  </span>
                  <h3 className="font-bold text-base sm:text-lg font-mono tracking-tight" style={{ color: "var(--text-primary)" }}>
                    {customer.id}
                  </h3>
                  <span
                    className="px-2.5 py-0.5 rounded-md text-[10px] font-bold border"
                    style={{
                      background:
                        customer.group === "Save first"
                          ? "var(--soft-coral)"
                          : customer.group === "Worth a call"
                          ? "var(--soft-amber)"
                          : customer.group === "Watch"
                          ? "var(--soft-blue)"
                          : "var(--soft-teal)",
                      color:
                        customer.group === "Save first"
                          ? "var(--risk-text)"
                          : customer.group === "Worth a call"
                          ? "var(--accent-amber)"
                          : customer.group === "Watch"
                          ? "var(--accent-primary)"
                          : "var(--success-text)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {customer.group}
                  </span>
                </div>
                <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                  {customer.plan} · {customer.paymentMethod} · {customer.revenue}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-lg transition hover:bg-[var(--surface-tertiary)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              aria-label="Close customer journey"
            >
              <X size={18} />
            </button>
          </div>

          {/* Customer Journey Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {loading ? (
              <div className="py-24 flex flex-col items-center justify-center space-y-3" style={{ color: "var(--text-muted)" }}>
                <Loader2 className="w-8 h-8 animate-spin" style={{ color: "var(--accent-primary)" }} />
                <p className="text-xs font-mono">Loading customer retention journey...</p>
              </div>
            ) : journey ? (
              <CustomerJourney journey={journey} />
            ) : (
              <div className="p-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                Could not load data for this customer.
              </div>
            )}
          </div>

          {/* Footer with Primary Offer Action */}
          <div
            className="p-4 border-t shrink-0 space-y-2.5"
            style={{
              background: "var(--surface-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {applyError && (
              <div
                className="p-2.5 rounded-xl border text-xs flex items-center justify-between"
                style={{
                  background: "var(--soft-coral)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--risk-text)",
                }}
              >
                <span>{applyError}</span>
                <button
                  type="button"
                  onClick={() => setApplyError(null)}
                  className="underline text-xs ml-2 cursor-pointer font-semibold"
                >
                  Dismiss
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleOffer}
              disabled={applying}
              className={`w-full py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                isApplied
                  ? "border hover:brightness-95 active:scale-[0.99]"
                  : "active:scale-[0.99] hover:brightness-105"
              }`}
              style={{
                background: isApplied
                  ? "var(--soft-teal)"
                  : "var(--accent-primary)",
                color: isApplied ? "var(--success-text)" : "#FFFFFF",
                borderColor: isApplied ? "var(--accent-secondary)" : "transparent",
              }}
            >
              {applying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Updating offer...
                </>
              ) : isApplied ? (
                <>
                  <Check className="w-4 h-4" />
                  Offer applied (Click to undo)
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Mark offer as applied
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
