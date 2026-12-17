import { Customer, CustomerJourneyData } from "./mock-data";

export const API_BASE_URL = (
  typeof window !== "undefined"
    ? (process.env.NEXT_PUBLIC_API_URL || "")
    : (process.env.NEXT_PUBLIC_API_URL || process.env.INTERNAL_BACKEND_URL || "http://127.0.0.1:8000")
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  isNetworkError: boolean;

  constructor(message: string, status: number, fieldErrors?: Record<string, string>, isNetworkError = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.isNetworkError = isNetworkError;
  }
}

async function fetchApi(path: string, init?: RequestInit): Promise<Response> {
  const primaryUrl = API_BASE_URL ? `${API_BASE_URL}${path}` : path;
  try {
    const res = await fetch(primaryUrl, init);
    return res;
  } catch {
    // If primary fetch failed (e.g. cross-origin blocked or port mismatch), try relative URL as fallback
    if (API_BASE_URL && API_BASE_URL !== "") {
      try {
        const res = await fetch(path, init);
        return res;
      } catch {
        // Fall through
      }
    }
    throw new ApiError("Server error, retry", 0, undefined, true);
  }
}

export interface OverviewSummary {
  total_customers: number;
  customers_at_risk: number;
  average_churn_risk: number;
  total_revenue_at_risk: number;
  risk_threshold: number;
  median_monthly_charges: number;
  top_risk_driver: string;
  group_counts: {
    "Save first": number;
    "Worth a call": number;
    "Watch": number;
    "Safe": number;
  };
}

export interface ModelMetrics {
  version: string;
  winner?: string;
  winner_reason?: string;
  roc_auc: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1?: number;
  risk_threshold: number;
  sample_count: number;
  train_sample_count?: number;
  test_sample_count?: number;
  confusion_matrix?: number[][];
  comparison?: {
    [modelName: string]: {
      cv_roc_auc: string;
      cv_f1: string;
      cv_recall: string;
      cv_precision: string;
      cv_accuracy: string;
      test_roc_auc: number;
      test_f1: number;
      test_recall: number;
      test_precision: number;
      test_accuracy: number;
      threshold: number;
      confusion_matrix: number[][];
    };
  };
  explanations: {
    roc_auc: string;
    accuracy: string;
    precision: string;
    recall: string;
    f1?: string;
  };
  top_drivers: {
    feature: string;
    importance: number;
    direction?: string;
    explanation: string;
  }[];
}

export interface CampaignScenario {
  save_rate: number;
  expected_saves: number;
  revenue_protected: number;
  net_benefit: number;
  roi: number;
}

export interface BudgetCurvePoint {
  budget: number;
  spend: number;
  contacted: number;
  revenue_protected: number;
  net_benefit: number;
  roi?: number;
}

export interface CampaignSimulationResult {
  budget: number;
  spend: number;
  cost_per_customer: number;
  expected_save_rate: number;
  strategy?: string;
  group?: string;
  customers_contacted: number;
  total_eligible?: number;
  expected_churners?: number;
  expected_saves?: number;
  estimated_saved: number;
  revenue_protected: number;
  net_benefit?: number;
  roi?: number;
  cost_per_save: number;
  break_even_save_rate?: number;
  avg_targeted_risk?: number;
  overall_avg_risk?: number;
  verdict?: string;
  label: string;
  scenarios?: {
    low: CampaignScenario;
    base: CampaignScenario;
    high: CampaignScenario;
  };
  curve?: BudgetCurvePoint[];
}

export interface CustomerInputData {
  tenure: number;
  monthly_charges: number;
  contract: string;
  internet_service: string;
  payment_method: string;
  tech_support?: string;
  online_security?: string;
  paperless_billing?: string;
  senior_citizen?: number;
  gender?: string;
  partner?: string;
  dependents?: string;
  phone_service?: string;
  multiple_lines?: string;
  online_backup?: string;
  device_protection?: string;
  streaming_tv?: string;
  streaming_movies?: string;
}

export async function fetchOverviewSummary(): Promise<OverviewSummary> {
  const res = await fetchApi("/api/v1/overview/summary", { cache: "no-store" });
  if (!res.ok) throw new ApiError("Server error, retry", res.status, undefined, res.status >= 500);
  return await res.json();
}

export async function fetchCustomersFromApi(): Promise<Customer[]> {
  const res = await fetchApi("/api/v1/customers", { cache: "no-store" });
  if (!res.ok) throw new ApiError("Server error, retry", res.status, undefined, res.status >= 500);
  return await res.json();
}

export async function fetchCustomersPaginated(params: {
  page: number;
  pageSize?: number;
  search?: string;
  group?: string;
}): Promise<{ items: Customer[]; total: number; page: number; pageSize: number }> {
  const query = new URLSearchParams();
  query.set("page", String(params.page));
  query.set("page_size", String(params.pageSize || 50));
  if (params.search && params.search.trim()) query.set("search", params.search.trim());
  if (params.group && params.group !== "All") query.set("group", params.group);

  const res = await fetchApi(`/api/v1/customers?${query.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new ApiError("Server error, retry", res.status, undefined, res.status >= 500);
  return await res.json();
}

export async function fetchCustomerByIdFromApi(id: string): Promise<Customer | null> {
  const res = await fetchApi(`/api/v1/customers/${id}`, { cache: "no-store" });
  if (!res.ok) return null;
  return await res.json();
}

export async function fetchCustomerJourney(id: string): Promise<CustomerJourneyData> {
  const res = await fetchApi(`/api/v1/customers/${id}/journey`, { cache: "no-store" });
  if (!res.ok) throw new ApiError("Server error, retry", res.status, undefined, res.status >= 500);
  return await res.json();
}

function parseFieldErrors(body: any): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  if (body?.detail && Array.isArray(body.detail)) {
    for (const item of body.detail) {
      if (item.loc && item.loc.length > 0) {
        const fieldName = String(item.loc[item.loc.length - 1]);
        fieldErrors[fieldName] = item.msg || "Invalid value";
      }
    }
  }
  return fieldErrors;
}

export async function previewCustomer(data: CustomerInputData, signal?: AbortSignal): Promise<CustomerJourneyData> {
  let res: Response;
  try {
    res = await fetchApi("/api/v1/customers/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw err;
    }
    throw new ApiError("Server error, retry", 0, undefined, true);
  }

  if (!res.ok) {
    if (res.status === 422) {
      const errBody = await res.json().catch(() => null);
      const fieldErrors = parseFieldErrors(errBody);
      throw new ApiError("Validation error", 422, fieldErrors);
    }
    throw new ApiError("Server error, retry", res.status, undefined, true);
  }
  return await res.json();
}

export async function createCustomer(data: CustomerInputData): Promise<Customer> {
  let res: Response;
  try {
    res = await fetchApi("/api/v1/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  } catch (err: any) {
    throw new ApiError("Server error, retry", 0, undefined, true);
  }

  if (!res.ok) {
    if (res.status === 422) {
      const errBody = await res.json().catch(() => null);
      const fieldErrors = parseFieldErrors(errBody);
      throw new ApiError("Validation error", 422, fieldErrors);
    }
    throw new ApiError("Server error, retry", res.status, undefined, true);
  }
  return await res.json();
}

export async function applyCustomerOffer(
  customerId: string,
  offerStatus = "Applied"
): Promise<{ status: string; customer_id: string; offer_status: string }> {
  const res = await fetchApi(`/api/v1/customers/${customerId}/offer`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ offer_status: offerStatus }),
  });
  if (!res.ok) {
    if (res.status === 404) {
      throw new ApiError("Customer not found", 404);
    }
    throw new ApiError("Couldn't save, try again", res.status, undefined, res.status >= 500);
  }
  return await res.json();
}

export async function fetchModelMetricsFromApi(): Promise<ModelMetrics> {
  const res = await fetchApi("/api/v1/model/metrics", { cache: "no-store" });
  if (!res.ok) throw new ApiError("Server error, retry", res.status, undefined, res.status >= 500);
  return await res.json();
}

export async function runCampaignSimulation(params: {
  budget: number;
  cost_per_customer: number;
  expected_save_rate: number;
  strategy?: string;
  group?: string;
}): Promise<CampaignSimulationResult> {
  const res = await fetchApi("/api/v1/simulate-campaign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new ApiError("Server error, retry", res.status, undefined, res.status >= 500);
  return await res.json();
}

export async function fetchCampaignTargets(params: {
  budget: number;
  cost_per_customer: number;
  strategy?: string;
  group?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: Customer[]; total: number; total_eligible?: number; page: number; pageSize: number }> {
  const query = new URLSearchParams();
  query.set("budget", String(params.budget));
  query.set("cost_per_customer", String(params.cost_per_customer));
  if (params.strategy) query.set("strategy", params.strategy);
  if (params.group && params.group !== "All") query.set("group", params.group);
  query.set("page", String(params.page || 1));
  query.set("page_size", String(params.pageSize || 10));

  const res = await fetchApi(`/api/v1/campaign/targets?${query.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new ApiError("Server error, retry", res.status, undefined, res.status >= 500);
  return await res.json();
}

export function getCampaignTargetsExportUrl(params: {
  budget: number;
  cost_per_customer: number;
  strategy?: string;
  group?: string;
}): string {
  const query = new URLSearchParams();
  query.set("budget", String(params.budget));
  query.set("cost_per_customer", String(params.cost_per_customer));
  if (params.strategy) query.set("strategy", params.strategy);
  if (params.group && params.group !== "All") query.set("group", params.group);
  return `${API_BASE_URL}/api/v1/campaign/targets/export?${query.toString()}`;
}
