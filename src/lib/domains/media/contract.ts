export {
  bulkDeleteMediaSchema,
  createUploadSessionSchema,
  listUploadSessionsSchema,
  storagePresignGetSchema,
  storagePresignPutSchema,
  storageThumbnailSchema,
} from "#lib/validators/upload.ts";

export const PRESIGN_CONTENT_TYPES: ReadonlySet<string> = new Set([
  "audio/mpeg",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
]);

export type MediaType = "audio" | "document" | "image" | "video";
