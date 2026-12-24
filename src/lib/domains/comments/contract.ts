export { createCommentSchema, moderateCommentSchema, updateCommentSchema } from "#lib/validators/comment.ts";
export type { CreateCommentInput, ModerateCommentInput, UpdateCommentInput } from "#lib/validators/comment.ts";

export type CommentStatus = "approved" | "pending" | "rejected" | "spam";
