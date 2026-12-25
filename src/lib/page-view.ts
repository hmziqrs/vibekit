export interface PageView {
  page_location: string;
  page_path: string;
  page_referrer: string;
  page_title: string;
}

export interface Visit {
  routeId: string | null;
  url: URL;
  title: string;
  referrer: string;
}

const PUBLIC_ROUTE = /^\/\((?:public|blog)\)(?:\/|$)/;
const CAMPAIGN = ["utm_source", "utm_medium", "utm_campaign"];

function pathOf(routeId: string | null, pathname: string): string {
  if (routeId === null) return "/404";
  if (PUBLIC_ROUTE.test(routeId)) return pathname;
  return routeId.replaceAll(/\/\([^)]+\)/g, "") || "/";
}

function campaignOf(query: URLSearchParams): string {
  const kept = CAMPAIGN.flatMap((name) => query.getAll(name).map((value) => [name, value]));
  return kept.length > 0 ? `?${new URLSearchParams(kept).toString()}` : "";
}

function outsideReferrer(referrer: string, origin: string): string {
  if (!URL.canParse(referrer)) return "";
  const from = new URL(referrer).origin;
  return from === origin ? "" : from;
}

export function pageViewOf({ routeId, url, title, referrer }: Visit): PageView {
  const path = pathOf(routeId, url.pathname);
  const isPublic = routeId !== null && PUBLIC_ROUTE.test(routeId);
  return {
    page_location: `${url.origin}${path}${campaignOf(url.searchParams)}`,
    page_path: path,
    page_referrer: outsideReferrer(referrer, url.origin),
    page_title: isPublic ? title : path,
  };
}
