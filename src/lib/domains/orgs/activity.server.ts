import type { Transaction } from "#lib/server/db/client.server.ts";
import { teamActivity } from "#lib/server/db/tables/index.ts";

export interface TeamEvent {
  teamId: string;
  actorId: string;
  action: string;
  entityType: "team" | "team_member";
  entityId: string;
  metadata: Record<string, unknown>;
}

export function recordTeamActivity(tx: Transaction, { metadata, ...event }: TeamEvent): void {
  tx.insert(teamActivity)
    .values({ ...event, metadata: JSON.stringify(metadata) })
    .run();
}
