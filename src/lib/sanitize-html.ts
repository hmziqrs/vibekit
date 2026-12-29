import { sanitize } from "isomorphic-dompurify";

export function sanitizeHtml(html: string): string {
  return sanitize(html, {
    ADD_ATTR: ["target"],
    ALLOW_DATA_ATTR: false,
    FORBID_ATTR: ["style", "formaction", "xlink:href", "data", "dynsrc", "lowsrc"],
    FORBID_TAGS: ["style", "form", "input", "textarea", "select", "button"],
  });
}
