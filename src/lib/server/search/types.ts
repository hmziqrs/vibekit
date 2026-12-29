export interface SearchDocument {
  content: string;
  entityId: string;
  entityType: string;
  metadata?: Record<string, unknown>;
  title: string;
}

export interface SearchResult {
  content: string;
  entityId: string;
  entityType: string;
  highlights?: Record<string, string[]>;
  metadata?: Record<string, unknown>;
  score: number;
  title: string;
}

export interface SearchAdapter {
  delete(entityId: string, entityType: string): Promise<void>;
  index(document: SearchDocument): Promise<void>;
  replaceType(entityType: string, documents: SearchDocument[]): Promise<void>;
  search(
    query: string,
    options?: { entityTypes?: string[]; limit?: number; offset?: number },
  ): Promise<{ hits: SearchResult[]; total: number }>;
}
