<script lang="ts">
  import PostArticle from "@hmziqrs/brand-svelte/blocks/content/post-article.svelte";
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@hmziqrs/brand-svelte/ui/card";

  import CommentSection from "#lib/app/comment-section.svelte";
  import ReadingTracker from "#lib/app/reading-tracker.svelte";
  import { blog_all_posts } from "#lib/paraglide/messages/blog_all_posts.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const { data } = $props();

  const item = $derived({
    title: data.post.title,
    summary: data.post.excerpt ?? undefined,
    date: data.post.publishedAt,
    minutes: data.post.readingTime,
    topic: data.post.section?.name,
    tags: data.post.tags.map((tag) => tag.name),
    cover: data.post.coverImageUrl ? { src: data.post.coverImageUrl, alt: data.post.title } : undefined,
  });
  const author = $derived(
    data.post.authorName
      ? {
          name: data.post.authorName,
          href: localizeHref(`/blog/author/${data.post.authorHandle}`),
          avatar: data.post.authorImage ? { src: data.post.authorImage, alt: data.post.authorName } : undefined,
        }
      : (false as const),
  );
  const related = $derived(
    data.relatedPosts.map((post) => ({
      title: post.title,
      summary: post.excerpt ?? undefined,
      date: post.publishedAt ?? post.createdAt,
      href: localizeHref(`/blog/${post.slug}`),
      cover: post.coverImageUrl ? { src: post.coverImageUrl, alt: post.title } : undefined,
    })),
  );

  function tagHref(name: string): string {
    const slug = data.post.tags.find((tag) => tag.name === name)?.slug ?? name;
    return localizeHref(`/blog?tag=${encodeURIComponent(slug)}`);
  }
</script>

<PostArticle
  post={item}
  url={data.url}
  {author}
  {tagHref}
  topicHref={() => localizeHref(`/blog/section/${data.post.section?.slug}`)}
  {related}
  share={false}
  newsletter={false}
  back={{ label: blog_all_posts(), href: localizeHref("/blog") }}
>
  {@html data.post.contentHtml}
  {#snippet after()}
    {#key data.post.id}
      <ReadingTracker postId={data.post.id} />
      <div class="mt-12 flex flex-col gap-8">
        <CommentSection postId={data.post.id} />
        {#each data.series as series (series.slug)}
          <Card>
            <CardHeader>
              <CardTitle>
                <h2><a href={localizeHref(`/blog/series/${series.slug}`)} class="hover:text-brand-ink">{series.name}</a></h2>
              </CardTitle>
              {#if series.description}<CardDescription>{series.description}</CardDescription>{/if}
            </CardHeader>
            <CardContent>
              <ol class="flex list-inside list-decimal flex-col gap-2 text-sm">
                {#each series.posts as post (post.slug)}
                  <li>
                    <a
                      href={localizeHref(`/blog/${post.slug}`)}
                      aria-current={post.slug === data.post.slug ? "page" : undefined}
                      class="text-muted-foreground hover:text-foreground aria-[current=page]:text-brand-ink"
                    >
                      {post.title}
                    </a>
                  </li>
                {/each}
              </ol>
            </CardContent>
          </Card>
        {/each}
      </div>
    {/key}
  {/snippet}
</PostArticle>
