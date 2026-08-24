<script lang="ts">
  import Footer from '$lib/components/footer.svelte'
  import Nav from '$lib/components/nav.svelte'
  import NewsletterSignup from '$lib/components/newsletter-signup.svelte'
  import Pagination from '$lib/components/pagination.svelte'
  import SeoHead from '$lib/components/seo-head.svelte'
  import { formatDate } from '$lib/i18n.svelte'
  import { goto } from '$app/navigation'

  const { data } = $props()

  const limit = 10
  const totalPages = $derived(Math.ceil(data.total / limit))
  const startItem = $derived((data.page - 1) * limit + 1)
  const endItem = $derived(Math.min(data.page * limit, data.total))

  function goToPage(page: number) {
    const params = new URLSearchParams()
    if (page > 1) params.set('page', String(page))
    const qs = params.toString()
    goto(`/blog/section/${data.section!.slug}${qs ? `?${qs}` : ''}`)
  }
</script>

<SeoHead
  description={data.section?.description ?? `Articles in ${data.section?.name ?? 'this section'} on Vibekit Blog.`}
  title={data.section ? data.section.name : 'Section not found'}
/>

<Nav />

<section class="px-6 py-24">
  <div class="mx-auto max-w-4xl">
    {#if data.section}
      <div class="mb-8 flex items-center gap-3">
        <h1 class="text-3xl font-bold text-text-primary">
          <span class="text-brand">{data.section.name}</span>
        </h1>
        <a
          href="/blog"
          class="rounded-full bg-surface-elevated px-3 py-1 text-[12px] text-text-muted transition-colors hover:text-text-primary"
        >
          All posts
        </a>
      </div>

      {#if data.section.description}
        <p class="mb-8 max-w-2xl text-[15px] leading-relaxed text-text-muted">
          {data.section.description}
        </p>
      {/if}

      {#if data.sections.length > 0}
        <div class="mb-8 flex flex-wrap gap-2">
          {#each data.sections as section (section.slug)}
            <a
              href="/blog/section/{section.slug}"
              class="rounded-full px-3 py-1 text-[12px] font-medium transition-colors {data.section?.slug === section.slug
                ? 'bg-brand text-brand-foreground'
                : 'bg-surface-elevated text-text-muted hover:text-text-primary'}"
            >
              {section.name}
            </a>
          {/each}
        </div>
      {/if}

      {#if data.total > 0}
        <p class="mb-4 text-[12px] text-text-muted">
          Showing {startItem}-{endItem} of {data.total} article{data.total !== 1 ? 's' : ''}
        </p>
      {/if}
    {:else}
      <h1 class="mb-8 text-3xl font-bold text-text-primary">Section not found</h1>
      <p class="text-text-muted">
        This section doesn't exist. <a href="/blog" class="text-brand hover:underline">Browse all posts</a>.
      </p>
    {/if}

    <div class="mb-8 rounded-lg border border-border bg-surface p-5">
      <h2 class="mb-1 text-sm font-semibold text-text-primary">Subscribe to the newsletter</h2>
      <NewsletterSignup source="blog" />
    </div>

    {#if data.section && data.posts.length === 0}
      <p class="text-text-muted">No posts in this section yet.</p>
    {:else if data.posts.length > 0}
      <div class="space-y-8">
        {#each data.posts as post, i (post.id)}
          <a href="/blog/{post.slug}" class="group block">
            <article
              class="rounded-xl border border-border bg-surface p-6 transition-all hover:border-brand/40"
            >
              {#if post.coverImageUrl}
                <img
                  src={post.coverImageUrl}
                  alt={post.title}
                  class="mb-4 h-48 w-full rounded-lg object-cover"
                  loading={i === 0 ? 'eager' : 'lazy'}
                  fetchpriority={i === 0 ? 'high' : undefined}
                  decoding="async"
                />
              {/if}
              <h2
                class="mb-2 text-xl font-semibold text-text-primary transition-colors group-hover:text-brand"
              >
                {post.title}
              </h2>
              {#if post.excerpt}
                <p class="mb-3 text-[14px] leading-relaxed text-text-muted">{post.excerpt}</p>
              {/if}
              <div class="flex items-center gap-2 text-[12px] text-text-subtle">
                <time>
                  {formatDate(post.publishedAt ?? post.createdAt, {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </time>
                <span class="text-text-faint">·</span>
                <span>{post.readingTime} min read</span>
              </div>
            </article>
          </a>
        {/each}
      </div>

      {#if totalPages > 1}
        <div class="mt-10">
          <Pagination
            currentPage={data.page}
            {totalPages}
            totalItems={data.total}
            pageSize={limit}
            onPageChange={goToPage}
          />
        </div>
      {/if}
    {/if}
  </div>
</section>

<Footer />
