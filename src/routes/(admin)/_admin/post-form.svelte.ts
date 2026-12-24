import { refreshAll } from "$app/navigation";
import type { PostVersions } from "#lib/domains/blog/contract.ts";
import { clearDraft } from "#lib/editor/utils/draft-recovery.ts";
import { updatePostSchema } from "#lib/validators/blog.ts";
import { attempt, send } from "#src/routes/(admin)/_admin/api.ts";

export interface EditablePost {
  canonicalUrl: string | null;
  contentBody: string | null;
  coverImageUrl: string | null;
  excerpt: string | null;
  id: string;
  ogImageUrl: string | null;
  seoDescription: string | null;
  seoTitle: string | null;
  slug: string;
  status: string;
  title: string;
  updatedAt: Date | string;
}

export interface PostData {
  post: EditablePost;
  postSection: { id: string } | null;
  postSeries: { id: string; sortOrder: number }[];
  postTags: { id: string }[];
}

export class PostForm {
  title = $state("");
  slug = $state("");
  excerpt = $state("");
  contentBody = $state("");
  coverImageUrl = $state("");
  seoTitle = $state("");
  seoDescription = $state("");
  canonicalUrl = $state("");
  ogImageUrl = $state("");
  sectionId = $state("");
  tagIds = $state(new Set<string>());
  series = $state(new Map<string, number>());
  errors = $state<Record<string, string>>({});
  error = $state("");
  saving = $state(false);
  baseUpdatedAt = $state("");
  readonly id: string;

  constructor({ post, postSection, postSeries, postTags }: PostData) {
    this.id = post.id;
    this.baseUpdatedAt = new Date(post.updatedAt).toISOString();
    this.title = post.title;
    this.slug = post.slug;
    this.excerpt = post.excerpt ?? "";
    this.contentBody = post.contentBody ?? "";
    this.coverImageUrl = post.coverImageUrl ?? "";
    this.seoTitle = post.seoTitle ?? "";
    this.seoDescription = post.seoDescription ?? "";
    this.canonicalUrl = post.canonicalUrl ?? "";
    this.ogImageUrl = post.ogImageUrl ?? "";
    this.sectionId = postSection?.id ?? "";
    this.tagIds = new Set(postTags.map((tag) => tag.id));
    this.series = new Map(postSeries.map((entry) => [entry.id, entry.sortOrder]));
  }

  private payload() {
    return {
      canonicalUrl: this.canonicalUrl || null,
      coverImageUrl: this.coverImageUrl || null,
      ogImageUrl: this.ogImageUrl || null,
      sectionId: this.sectionId || null,
      seoDescription: this.seoDescription || null,
      seoTitle: this.seoTitle || null,
      seriesIds: [...this.series].map(([id, sortOrder]) => ({ id, sortOrder })),
      slug: this.slug,
      tagIds: [...this.tagIds],
      title: this.title,
    };
  }

  private async request(path: string, method: string, fallback: string, body?: unknown): Promise<boolean> {
    this.saving = true;
    this.error = await attempt(async () => {
      const sent = await send<Partial<PostVersions> | null>(`/api/blog/${this.id}${path}`, method, fallback, body);
      if (sent?.updatedAt && sent.previousUpdatedAt === this.baseUpdatedAt) this.baseUpdatedAt = sent.updatedAt;
    });
    this.saving = false;
    return this.error === "";
  }

  async save(fallback: string): Promise<void> {
    this.errors = {};
    this.error = "";
    const result = updatePostSchema.safeParse({
      ...this.payload(),
      contentBody: this.contentBody || null,
      excerpt: this.excerpt || null,
    });
    if (!result.success) {
      this.errors = Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
      return;
    }
    const saved = await this.request("", "PATCH", fallback, {
      ...this.payload(),
      baseUpdatedAt: this.baseUpdatedAt,
      contentBody: this.contentBody,
      excerpt: this.excerpt,
    });
    if (saved) clearDraft(this.id);
  }

  async transition(action: "publish" | "unpublish", fallback: string): Promise<void> {
    if (await this.request(`/${action}`, "POST", fallback)) await refreshAll();
  }

  async schedule(date: string, fallback: string): Promise<boolean> {
    const scheduledAt = new Date(date).toISOString();
    const body = { baseUpdatedAt: this.baseUpdatedAt, scheduledAt, status: "scheduled" };
    const saved = await this.request("", "PATCH", fallback, body);
    if (saved) await refreshAll();
    return saved;
  }

  async cancelSchedule(fallback: string): Promise<void> {
    const body = { baseUpdatedAt: this.baseUpdatedAt, scheduledAt: null, status: "draft" };
    if (await this.request("", "PATCH", fallback, body)) await refreshAll();
  }

  archive(fallback: string): Promise<boolean> {
    return this.request("/archive", "POST", fallback);
  }

  remove(fallback: string): Promise<boolean> {
    return this.request("", "DELETE", fallback);
  }

  toggleTag(id: string): void {
    const next = new Set(this.tagIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.tagIds = next;
  }

  toggleSeries(id: string): void {
    const next = new Map(this.series);
    if (next.has(id)) next.delete(id);
    else next.set(id, next.size);
    this.series = next;
  }

  setSeriesOrder(id: string, order: number): void {
    this.series = new Map(this.series).set(id, order);
  }
}
