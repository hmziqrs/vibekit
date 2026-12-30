const LARGEST_PAGE_SIZE = 1000;

interface PaginationParams {
  limit?: string | null;
  page?: string | null;
}

interface PaginationResult {
  limit: number;
  offset: number;
  page: number;
}

export function parsePagination(
  params: PaginationParams,
  defaults?: { limit?: number; maxLimit?: number },
): PaginationResult {
  const defaultLimit = defaults?.limit ?? 20;
  const maxLimit = defaults?.maxLimit ?? 100;

  const page = pageOf(params.page);
  const limit = parseClampInt({
    fallback: defaultLimit,
    max: maxLimit,
    min: 1,
    value: params.limit,
  });
  const offset = (page - 1) * limit;

  return { limit, offset, page };
}

export function pageOf(value: string | null | undefined): number {
  const page = Number(value ?? "1");
  return page > 0 && Number.isSafeInteger(page) && Number.isSafeInteger(page * LARGEST_PAGE_SIZE) ? page : 1;
}

export function offsetOf(value: string | null | undefined): number {
  const offset = Number(value ?? "0");
  return offset > 0 && Number.isSafeInteger(offset) ? offset : 0;
}

function parseClampInt(input: {
  fallback: number;
  max: number;
  min: number;
  value: string | null | undefined;
}): number {
  if (!input.value) return input.fallback;
  const n = Number(input.value);
  if (!Number.isInteger(n)) return input.fallback;
  return Math.min(input.max, Math.max(input.min, n));
}
