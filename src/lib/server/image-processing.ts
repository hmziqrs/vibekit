const MIME_TYPES: Record<string, string> = {
  avif: "image/avif",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function extractImageMetadata(filename: string, fileSize: number) {
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  return {
    extension,
    filename,
    mimeType: MIME_TYPES[extension] ?? "application/octet-stream",
    size: fileSize,
    sizeFormatted: formatFileSize(fileSize),
  };
}
