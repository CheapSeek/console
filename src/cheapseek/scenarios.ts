export const scenarios = [
  "active",
  "new",
  "low",
  "used-up",
  "grace",
  "free-credits",
  "reseller",
  "payments-soon",
  "loading",
  "error",
  "mutation-error",
] as const;
export type Scenario = (typeof scenarios)[number];
export const scenarioLabels: Record<Scenario, string> = {
  active: "Populated",
  new: "New account",
  low: "Low balance",
  "used-up": "Balance used up",
  grace: "Grace used",
  "free-credits": "Free tokens",
  reseller: "Reseller",
  "payments-soon": "Payments not open",
  loading: "Loading",
  error: "API unavailable",
  "mutation-error": "Change failed",
};
