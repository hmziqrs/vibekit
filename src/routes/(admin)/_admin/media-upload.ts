import { errorText } from "#src/routes/(admin)/_admin/api.ts";

export function uploadMedia(file: File, fallback: string, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const form = new FormData();
    form.append("file", file);
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error(errorText(parseBody(request.responseText), fallback)));
    });
    request.addEventListener("error", () => reject(new Error(fallback)));
    request.open("POST", "/api/admin/media/upload");
    request.send(form);
  });
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
