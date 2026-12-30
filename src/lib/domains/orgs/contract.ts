import { z } from "zod/v4";

import { validation_description_long } from "#lib/paraglide/messages/validation_description_long.js";
import { validation_email_invalid } from "#lib/paraglide/messages/validation_email_invalid.js";
import { validation_member_required } from "#lib/paraglide/messages/validation_member_required.js";
import { validation_name_long } from "#lib/paraglide/messages/validation_name_long.js";
import { validation_name_required } from "#lib/paraglide/messages/validation_name_required.js";
import { name } from "#lib/validators.ts";

const orgRoleEnum = z.enum(["owner", "admin", "member", "viewer"]);
const inviteRoleEnum = z.enum(["admin", "member", "viewer"]);

export const createOrganizationSchema = z.object({
  description: z.string().max(500, { error: validation_description_long }).trim().optional(),
  name,
});

export const updateOrganizationSchema = z.object({
  description: z.string().max(500, { error: validation_description_long }).trim().optional().nullable(),
  name: z.string().trim().min(1, { error: validation_name_required }).max(100, { error: validation_name_long }),
});

export const updateMemberRoleSchema = z.object({
  role: orgRoleEnum,
});

export const inviteMemberSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: validation_email_invalid })),
  role: inviteRoleEnum.default("member"),
});

export const transferOwnershipSchema = z.object({
  newOwnerId: z.string().trim().min(1, "New owner ID is required"),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;

const teamRoleEnum = z.enum(["lead", "member"]);

export const createTeamSchema = z.object({
  description: z.string().max(500, { error: validation_description_long }).trim().optional(),
  name,
});

export const updateTeamSchema = z.object({
  description: z.string().max(500, { error: validation_description_long }).trim().optional().nullable(),
  name: z.string().trim().min(1, { error: validation_name_required }).max(100, { error: validation_name_long }),
});

export const addTeamMemberSchema = z.object({
  role: teamRoleEnum.default("member"),
  userId: z.string().trim().min(1, { error: validation_member_required }).max(200),
});

export const updateTeamMemberRoleSchema = z.object({
  role: teamRoleEnum,
});

export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;
export type AddTeamMemberInput = z.infer<typeof addTeamMemberSchema>;

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
