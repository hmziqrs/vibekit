export interface SearchHit {
  entityId: string;
  entityType: string;
  highlights?: Record<string, string[]>;
  href?: string;
  title: string;
}

interface ItemPage {
  items: { id: string; name: string; description: string | null }[];
  total: number;
}

export async function searchOwnItems(query: string, page: number, limit: number) {
  const params = new URLSearchParams({ limit: String(limit), page: String(page), search: query, sort: "-createdAt" });
  const response = await fetch(`/api/items?${params}`);
  if (!response.ok) throw new Error(`Item search failed with status ${response.status}`);
  const { items, total } = (await response.json()) as ItemPage;
  const hits: SearchHit[] = items.map((item) => ({
    entityId: item.id,
    entityType: "item",
    highlights: { content: item.description ? [item.description] : [] },
    href: `/app/items/${item.id}/edit`,
    title: item.name,
  }));
  return { hits, total };
}
