import type { CustomerInputData } from "./api-client";

/**
 * Network & Services dependency rules (mirrors backend/src/service_rules.py).
 *
 * "No", "No internet service" and "No phone service" are three different values:
 *  - InternetService === "No"  => every internet add-on is exactly "No internet service"
 *  - InternetService DSL/Fiber => add-ons are exactly "Yes" or "No" (default "No")
 *  - PhoneService === "No"     => MultipleLines is exactly "No phone service"
 *  - PhoneService === "Yes"    => MultipleLines is exactly "Yes" or "No" (default "No")
 * Internet and Phone service are independent of each other.
 */
export const NO_INTERNET = "No internet service";
export const NO_PHONE = "No phone service";

export const ADDON_KEYS = [
  "online_security",
  "online_backup",
  "device_protection",
  "tech_support",
  "streaming_tv",
  "streaming_movies",
] as const;

export type AddonKey = (typeof ADDON_KEYS)[number];

/** Returns a copy of the form whose dependent service fields are always canonical. Idempotent. */
export function normalizeServices(form: CustomerInputData): CustomerInputData {
  const next: CustomerInputData = { ...form };
  const noInternet = next.internet_service === "No";
  for (const key of ADDON_KEYS) {
    const v = next[key];
    next[key] = noInternet ? NO_INTERNET : v === "Yes" ? "Yes" : "No";
  }
  next.multiple_lines =
    next.phone_service === "No" ? NO_PHONE : next.multiple_lines === "Yes" ? "Yes" : "No";
  return next;
}
