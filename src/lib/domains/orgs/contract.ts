export {
  createOrganizationSchema,
  inviteMemberSchema,
  transferOwnershipSchema,
  updateMemberRoleSchema,
  updateOrganizationSchema,
  type CreateOrganizationInput,
  type InviteMemberInput,
  type UpdateMemberRoleInput,
  type UpdateOrganizationInput,
} from "#lib/validators/organization.ts";
export {
  addTeamMemberSchema,
  createTeamSchema,
  updateTeamMemberRoleSchema,
  updateTeamSchema,
  type AddTeamMemberInput,
  type CreateTeamInput,
  type UpdateTeamInput,
} from "#lib/validators/team.ts";

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
