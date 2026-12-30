import { baseLocale, getTextDirection, type Locale } from "#lib/paraglide/runtime.js";
import { escapeHtml } from "#lib/utils/escape-html.ts";

function htmlPage(locale: Locale, title: string, form = ""): Response {
  const html = `<!doctype html>
<html lang="${locale}" dir="${getTextDirection(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="referrer" content="same-origin">
<title>${escapeHtml(title)}</title>
</head>
<body>
<main>
<h1>${escapeHtml(title)}</h1>
${form}</main>
</body>
</html>
`;
  return new Response(html, { headers: { "cache-control": "no-store", "content-type": "text/html; charset=utf-8" } });
}

export const noticePage = (locale: Locale, notice: string): Response => htmlPage(locale, notice);

export function tokenFormPage(options: {
  action: string;
  token: string;
  locale: Locale;
  title: string;
  button: string;
}): Response {
  const { token, locale } = options;
  const query = new URLSearchParams(locale === baseLocale ? { token } : { token, locale });
  const form = `<form method="post" action="${escapeHtml(`${options.action}?${query}`)}">
<button type="submit">${escapeHtml(options.button)}</button>
</form>
`;
  return htmlPage(locale, options.title, form);
}
