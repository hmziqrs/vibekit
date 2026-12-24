import { type Editor, Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";

import { uploadImage } from "#lib/editor/utils/upload-image.ts";

export interface ImageDropOptions {
  HTMLAttributes: Record<string, unknown>;
}

function replaceBlobSrc(editor: Editor, blobUrl: string, attrs: Record<string, unknown>) {
  const { tr } = editor.state;
  let found = false;
  editor.state.doc.descendants((node, pos) => {
    if (found) return false;
    if (node.type.name === "figureImage" && node.attrs["src"] === blobUrl) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
      found = true;
    }
    return !found;
  });
  if (found) editor.view.dispatch(tr);
}

async function uploadAndReplace(editor: Editor, file: File, alt: string) {
  const blobUrl = URL.createObjectURL(file);
  editor.commands.setFigureImage({ alt, caption: "", src: blobUrl, uploadProgress: 0, uploadState: "uploading" });
  try {
    const { url } = await uploadImage(file);
    replaceBlobSrc(editor, blobUrl, { src: url, uploadProgress: 100, uploadState: "done" });
  } catch {
    replaceBlobSrc(editor, blobUrl, { uploadState: "error" });
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function pickImage(editor: Editor): void {
  const input = document.createElement("input");
  input.accept = "image/*";
  input.type = "file";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;
    editor.commands.focus();
    void uploadAndReplace(editor, file, file.name);
  });
  input.click();
}

export const ImageDrop = Extension.create<ImageDropOptions>({
  addProseMirrorPlugins() {
    const { editor } = this;

    return [
      new Plugin({
        props: {
          handleDrop(_view, event) {
            const images = [...(event.dataTransfer?.files ?? [])].filter((file) => file.type.startsWith("image/"));
            if (images.length === 0) return false;
            event.preventDefault();
            for (const file of images) void uploadAndReplace(editor, file, file.name);
            return true;
          },

          handlePaste(_view, event) {
            const items = [...(event.clipboardData?.items ?? [])].filter((item) => item.type.startsWith("image/"));
            if (items.length === 0) return false;
            event.preventDefault();
            const files = items.map((item) => item.getAsFile()).filter((file) => file !== null);
            for (const file of files) void uploadAndReplace(editor, file, "");
            return true;
          },
        },
      }),
    ];
  },

  name: "imageDrop",
});
