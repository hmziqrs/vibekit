type Tone = "brand" | "success" | "warning" | "info" | "destructive";

const TONES: Record<string, Tone> = {
  active: "success",
  admin: "brand",
  approved: "success",
  bounced: "destructive",
  completed: "info",
  confirmed: "success",
  create: "success",
  critical: "destructive",
  delete: "destructive",
  error: "destructive",
  expired: "warning",
  failed: "destructive",
  info: "info",
  login: "brand",
  logout: "warning",
  paused: "warning",
  pending: "warning",
  published: "success",
  rejected: "destructive",
  resolved: "success",
  retrying: "warning",
  reviewing: "info",
  revoked: "destructive",
  running: "success",
  scheduled: "info",
  spam: "destructive",
  success: "success",
  suspended: "destructive",
  update: "info",
  warning: "warning",
};

export function toneFor(status: string): Tone | undefined {
  return TONES[status];
}
