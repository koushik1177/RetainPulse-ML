export type Customer = {
  id: string;
  initials: string;
  name: string;
  company: string;
  plan: string;
  risk: number; // 0-100
  riskLevel: string; // Low Risk, Moderate Risk, High Risk, Very High Risk
  group: "Save first" | "Worth a call" | "Watch" | "Safe" | string;
  revenue: string;
  rawRevenue: number;
  driver: string;
  reasons: string[];
  recommendedAction: string;
  offerStatus?: string | null;
  contract: string;
  paymentMethod: string;
  tenure: number;
  monthlyCharges?: number;
  totalCharges?: number;
  gender?: string;
  seniorCitizen?: number;
  partner?: string;
  dependents?: string;
  phoneService?: string;
  multipleLines?: string;
  internetService?: string;
  onlineSecurity?: string;
  onlineBackup?: string;
  deviceProtection?: string;
  techSupport?: string;
  streamingTV?: string;
  streamingMovies?: string;
  paperlessBilling?: string;
  churn?: string;
  addonServicesCount?: number;
  avgMonthlyCharges?: number;
  isNewCustomer?: number;
  annualRevenueAtRisk?: number;
  expectedLoss?: number;
};

export type CustomerJourneyData = {
  data: {
    id: string;
    tenure: number;
    contract: string;
    internet_service: string;
    payment_method: string;
    monthly_charges: number;
    total_charges: number;
    tech_support: string;
    online_security: string;
    paperless_billing: string;
    senior_citizen: number;
    phone_service?: string;
    multiple_lines?: string;
    online_backup?: string;
    device_protection?: string;
    streaming_tv?: string;
    streaming_movies?: string;
    addon_services_count: number;
    avg_monthly_charges: number;
    is_new_customer: number;
  };
  model: {
    name: string;
    note: string;
  };
  risk: {
    risk_pct: number;
    threshold: number;
    risk_level: string;
    customer_group: string;
    risk_rank: string;
  };
  reasons: Array<{
    reason: string;
    explanation: string;
    direction?: string;
  }>;
  offer: {
    recommended_offer: string;
    rule: string;
    offer_status?: string | null;
  };
  campaign: {
    in_campaign: boolean;
    campaign_name: string;
    annual_revenue_at_stake: number;
    cost_to_contact: number;
    cost_label: string;
  };
  warnings?: string[];
};

// Customers are 100% backend-driven from FastAPI database
export const MOCK_CUSTOMERS: Customer[] = [];

export type ScreenId =
  | "overview"
  | "customers"
  | "add-customer"
  | "why-they-leave"
  | "campaign-planner";

export type ScreenConfig = {
  id: ScreenId;
  number: string;
  label: string;
  shortLabel: string;
  iconName: string;
  description: string;
  summarySentence: string;
  howToUseTip: string;
};

// EXACTLY THE 5 PAGES IN THIS ORDER: Overview, Customers, Add Customer, Why They Leave, Campaign Planner
export const PRIMARY_NAV_ITEMS: {
  id: ScreenId;
  label: string;
  iconName: string;
  description: string;
  summarySentence: string;
  howToUseTip: string;
}[] = [
  {
    id: "overview",
    label: "Overview",
    iconName: "Gauge",
    description: "High-level summary of customer count, risk levels, and revenue.",
    summarySentence: "This page shows your total customer count, how many customers are at risk of leaving, and potential revenue at risk.",
    howToUseTip: "Use this high-level summary to track overall retention health and see how many customers need action.",
  },
  {
    id: "customers",
    label: "Customers",
    iconName: "UsersRound",
    description: "List of all 7,043 customer accounts with risk scores and offers.",
    summarySentence: "This page lists all 7,043 Telco customers with their risk score, risk reasons, customer group, and recommended offer.",
    howToUseTip: "Filter by customer group or search by ID to find specific accounts and view their full details.",
  },
  {
    id: "add-customer",
    label: "Add Customer",
    iconName: "UserPlus",
    description: "Score new customer profiles live and test retention offers.",
    summarySentence: "This page lets you test new customer profiles with the trained model and preview their predicted retention journey.",
    howToUseTip: "Fill in account details or pick a preset to see instant model predictions and save new customer records.",
  },
  {
    id: "why-they-leave",
    label: "Why They Leave",
    iconName: "Activity",
    description: "Overall risk drivers computed directly from the model.",
    summarySentence: "This page explains the main overall drivers of customer churn calculated directly from our model.",
    howToUseTip: "Review top risk drivers across all accounts to understand why customers leave and where to focus improvements.",
  },
  {
    id: "campaign-planner",
    label: "Campaign Planner",
    iconName: "Zap",
    description: "Plan campaign budget and estimate saves targeting riskiest accounts.",
    summarySentence: "This page calculates expected retention campaign results based on your budget, cost per customer, and save rate assumptions.",
    howToUseTip: "Set your budget and cost per customer to estimate how many at-risk accounts you can reach and save.",
  },
];

export const SCREENS: ScreenConfig[] = PRIMARY_NAV_ITEMS.map((item, index) => ({
  ...item,
  number: `0${index + 1}`,
  shortLabel: item.label,
}));
