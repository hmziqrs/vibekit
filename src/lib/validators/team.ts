import { z } from "zod/v4";

import { validation_description_long } from "#lib/paraglide/messages/validation_description_long.js";
import { validation_member_required } from "#lib/paraglide/messages/validation_member_required.js";
import { validation_name_long } from "#lib/paraglide/messages/validation_name_long.js";
import { validation_name_required } from "#lib/paraglide/messages/validation_name_required.js";

import { name } from "./common";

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
