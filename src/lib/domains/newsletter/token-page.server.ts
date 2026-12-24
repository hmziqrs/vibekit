import { escapeHtml } from "#lib/server/email/templates/base.ts";

export function tokenFormPage(options: { action: string; token: string; title: string; button: string }): Response {
  const action = `${options.action}?token=${encodeURIComponent(options.token)}`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="referrer" content="same-origin">
<title>${escapeHtml(options.title)}</title>
</head>
<body>
<main>
<h1>${escapeHtml(options.title)}</h1>
<form method="post" action="${escapeHtml(action)}">
<button type="submit">${escapeHtml(options.button)}</button>
</form>
</main>
</body>
</html>
`;
  return new Response(html, { headers: { "cache-control": "no-store", "content-type": "text/html; charset=utf-8" } });
}
