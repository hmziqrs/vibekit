export type CheckState = "healthy" | "unhealthy";

export interface HealthReport {
  checks: { database: CheckState; storage: CheckState };
  status: "healthy" | "degraded";
  timestamp: string;
  version: string;
}
