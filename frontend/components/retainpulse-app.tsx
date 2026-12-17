"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Customer, SCREENS, ScreenId } from "@/lib/mock-data";
import { fetchCustomerByIdFromApi, fetchOverviewSummary } from "@/lib/api-client";
import { SideRail } from "@/components/layout/side-rail";
import { Topbar } from "@/components/layout/topbar";
import { CommandPalette } from "@/components/layout/command-palette";
import { CustomerDrawer } from "@/components/layout/customer-drawer";

// The 5 Screens in order: Overview, Customers, Add Customer, Why They Leave, Campaign Planner
import { DashboardScreen } from "@/components/screens/dashboard-screen";
import { CustomersScreen } from "@/components/screens/customers-screen";
import { AddCustomerScreen } from "@/components/screens/add-customer-screen";
import { ChurnRiskScreen } from "@/components/screens/churn-risk-screen";
import { CampaignPlannerScreen } from "@/components/screens/campaign-planner-screen";

export function RetainPulseApp() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>("overview");
  const [isLight, setIsLight] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [drawerCustomer, setDrawerCustomer] = useState<Customer | null>(null);
  const [updatedCustomer, setUpdatedCustomer] = useState<Customer | null>(null);
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>("All");
  const [totalCustomers, setTotalCustomers] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const refreshCustomerCount = useCallback(() => {
    fetchOverviewSummary()
      .then((s) => {
        if (s && typeof s.total_customers === "number") {
          setTotalCustomers(s.total_customers);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshCustomerCount();
  }, [refreshCustomerCount]);

  // Read theme from localStorage on initial render
  useEffect(() => {
    try {
      const saved = localStorage.getItem("retainpulse_theme");
      if (saved === "light") {
        setIsLight(true);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const handleToggleTheme = () => {
    setIsLight((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("retainpulse_theme", next ? "light" : "dark");
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const mapScreenId = (id: string): ScreenId => {
    if (id === "dashboard") return "overview";
    if (id === "why-they-leave" || id === "model") return "why-they-leave";
    if (id === "customers" || id === "causal") return "customers";
    if (id === "add-customer") return "add-customer";
    if (id === "campaign-planner" || id === "campaigns") return "campaign-planner";
    if (SCREENS.some((s) => s.id === id)) return id as ScreenId;
    return "overview";
  };

  // Sync with Location Hash for browser navigation
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace("#", "");
      if (hash) {
        setActiveScreen(mapScreenId(hash));
      }
    };

    if (window.location.hash) {
      handleHashChange();
    }

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const handleSelectScreen = (id: ScreenId) => {
    const validId = mapScreenId(id);
    setActiveScreen(validId);
    window.location.hash = validId;
  };

  const handleFilterGroup = (group: string) => {
    setSelectedGroupFilter(group);
    handleSelectScreen("customers");
  };

  const handleNavigateToCustomer = async (customerId: string) => {
    setSelectedGroupFilter("All");
    handleSelectScreen("customers");
    refreshCustomerCount();
    try {
      const cust = await fetchCustomerByIdFromApi(customerId);
      if (cust) {
        setDrawerCustomer(cust);
      }
    } catch (err) {
      console.error("Failed to fetch customer for drawer:", err);
    }
  };

  return (
    <div
      className={`app-shell h-screen h-[100dvh] w-screen overflow-hidden flex flex-col font-sans relative ${
        isLight ? "light-mode" : ""
      }`}
      style={{
        background: "var(--canvas)",
        color: "var(--text-primary)",
      }}
    >
      {/* Background Noise Texture */}
      <div className="observatory-noise" aria-hidden="true" />

      {/* Top Telemetry Utility Bar */}
      <Topbar
        activeScreen={activeScreen}
        isLight={isLight}
        onToggleTheme={handleToggleTheme}
        onOpenCommandPalette={() => setIsCommandOpen(true)}
        onToggleMobileMenu={() => setIsMobileNavOpen((prev) => !prev)}
      />

      {/* Main Workspace Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative z-10">
        {/* Left Navigation Console */}
        <SideRail
          activeScreen={activeScreen}
          onSelectScreen={handleSelectScreen}
          totalCustomers={totalCustomers}
          isMobileOpen={isMobileNavOpen}
          onCloseMobile={() => setIsMobileNavOpen(false)}
        />

        {/* Content Canvas */}
        <main
          className="flex-1 h-full min-h-0 overflow-hidden relative z-10 p-0 flex flex-col"
          style={{
            background: "var(--canvas)",
          }}
        >
          <div
            key={activeScreen}
            className="h-full min-h-0 w-full flex flex-col overflow-hidden"
          >
            {activeScreen === "overview" && (
              <DashboardScreen
                onSelectScreen={handleSelectScreen}
                onFilterGroup={handleFilterGroup}
              />
            )}
            {activeScreen === "customers" && (
              <CustomersScreen
                onSelectCustomer={(cust) => setDrawerCustomer(cust)}
                onSelectScreen={handleSelectScreen}
                selectedGroupFilter={selectedGroupFilter}
                updatedCustomer={updatedCustomer}
              />
            )}
            {activeScreen === "add-customer" && (
              <AddCustomerScreen
                onNavigateToCustomer={handleNavigateToCustomer}
              />
            )}
            {activeScreen === "why-they-leave" && (
              <ChurnRiskScreen onSelectScreen={handleSelectScreen} />
            )}
            {activeScreen === "campaign-planner" && (
              <CampaignPlannerScreen
                onSelectScreen={handleSelectScreen}
                onSelectCustomer={(cust) => setDrawerCustomer(cust)}
                updatedCustomer={updatedCustomer}
              />
            )}
          </div>
        </main>
      </div>

      {/* Customer Side Dossier Drawer */}
      <CustomerDrawer
        customer={drawerCustomer}
        onClose={() => setDrawerCustomer(null)}
        onOfferApplied={(updated) => {
          setDrawerCustomer(updated);
          setUpdatedCustomer(updated);
          showToast(
            updated.offerStatus === "Applied"
              ? `Retention offer successfully applied to ${updated.id}`
              : `Retention offer removed for ${updated.id}`
          );
        }}
      />

      {/* Global Command Palette Modal */}
      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        onSelectScreen={handleSelectScreen}
        onSelectCustomer={(cust) => setDrawerCustomer(cust)}
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl border shadow-xl flex items-center gap-2.5 text-xs font-medium"
            style={{
              background: "var(--surface-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ background: "var(--accent-secondary)" }}
            />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
