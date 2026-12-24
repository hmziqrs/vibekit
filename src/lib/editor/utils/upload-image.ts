export interface UploadResult {
  key: string;
  url: string;
}

export async function uploadImage(file: File): Promise<UploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch("/api/blog/upload", {
    body: formData,
    method: "POST",
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(data?.error?.message ?? "Upload failed");
  }
  const data = (await res.json()) as UploadResult;
  return data;
}
