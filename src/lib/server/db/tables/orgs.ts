import { uuid } from "#lib/server/uuid.ts";
import { relations, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { user } from "./auth.ts";

export const organization = sqliteTable(
  "organization",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    description: text("description"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    name: text("name").notNull(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("organization_owner_id_idx").on(table.ownerId),
    index("organization_slug_deleted_idx").on(table.slug, table.deletedAt),
    uniqueIndex("organization_slug_active_idx")
      .on(table.slug)
      .where(sql`${table.deletedAt} is null`),
  ],
);

export const organizationMember = sqliteTable(
  "organization_member",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    joinedAt: integer("joined_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "admin", "member", "viewer"] })
      .default("member")
      .notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("org_member_org_id_idx").on(table.organizationId),
    index("org_member_user_id_idx").on(table.userId),
    uniqueIndex("org_member_user_org_idx").on(table.userId, table.organizationId),
  ],
);

export const organizationInvitation = sqliteTable(
  "organization_invitation",
  {
    acceptedAt: integer("accepted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    email: text("email").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    invitedBy: text("invited_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["admin", "member", "viewer"] })
      .default("member")
      .notNull(),
    token: text("token").notNull().unique(),
  },
  (table) => [
    index("org_invitation_email_idx").on(table.email),
    index("org_invitation_org_id_idx").on(table.organizationId),
    index("org_invitation_token_idx").on(table.token),
    uniqueIndex("org_invitation_pending_idx")
      .on(table.organizationId, table.email)
      .where(sql`${table.acceptedAt} is null`),
  ],
);

export const team = sqliteTable(
  "team",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    description: text("description"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    name: text("name").notNull(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("team_organization_id_idx").on(table.organizationId)],
);

export const teamMember = sqliteTable(
  "team_member",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    joinedAt: integer("joined_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    role: text("role", { enum: ["lead", "member"] })
      .default("member")
      .notNull(),
    teamId: text("team_id")
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("team_member_team_id_idx").on(table.teamId),
    index("team_member_user_id_idx").on(table.userId),
    uniqueIndex("team_member_user_team_idx").on(table.userId, table.teamId),
  ],
);

export const teamActivity = sqliteTable(
  "team_activity",
  {
    action: text("action").notNull(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    entityId: text("entity_id"),
    entityType: text("entity_type"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    metadata: text("metadata"),
    teamId: text("team_id")
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
  },
  (table) => [index("team_activity_team_created_idx").on(table.teamId, table.createdAt)],
);

export const item = sqliteTable(
  "item",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    description: text("description"),
    id: text("id")
      .primaryKey()
      .$defaultFn(() => uuid()),
    name: text("name").notNull(),
    status: text("status", { enum: ["active", "archived"] })
      .default("active")
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("item_user_deleted_idx").on(table.userId, table.deletedAt)],
);

export const organizationRelations = relations(organization, ({ many, one }) => ({
  invitations: many(organizationInvitation),
  members: many(organizationMember),
  owner: one(user, { fields: [organization.ownerId], references: [user.id] }),
  teams: many(team),
}));

export const teamRelations = relations(team, ({ many, one }) => ({
  activities: many(teamActivity),
  members: many(teamMember),
  organization: one(organization, {
    fields: [team.organizationId],
    references: [organization.id],
  }),
}));

export const teamMemberRelations = relations(teamMember, ({ one }) => ({
  team: one(team, { fields: [teamMember.teamId], references: [team.id] }),
  user: one(user, { fields: [teamMember.userId], references: [user.id] }),
}));

export const teamActivityRelations = relations(teamActivity, ({ one }) => ({
  actor: one(user, { fields: [teamActivity.actorId], references: [user.id] }),
  team: one(team, { fields: [teamActivity.teamId], references: [team.id] }),
}));

export const organizationMemberRelations = relations(organizationMember, ({ one }) => ({
  organization: one(organization, {
    fields: [organizationMember.organizationId],
    references: [organization.id],
  }),
  user: one(user, { fields: [organizationMember.userId], references: [user.id] }),
}));

export const userOrgMemberRelations = relations(user, ({ many }) => ({
  organizationInvitations: many(organizationInvitation),
  organizationMemberships: many(organizationMember),
  teamMemberships: many(teamMember),
}));

export const organizationInvitationRelations = relations(organizationInvitation, ({ one }) => ({
  inviter: one(user, {
    fields: [organizationInvitation.invitedBy],
    references: [user.id],
  }),
  organization: one(organization, {
    fields: [organizationInvitation.organizationId],
    references: [organization.id],
  }),
}));

export const itemRelations = relations(item, ({ one }) => ({
  user: one(user, { fields: [item.userId], references: [user.id] }),
}));
