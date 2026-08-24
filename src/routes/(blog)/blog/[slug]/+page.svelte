<script lang="ts">
	import SeoHead from '$lib/components/seo-head.svelte'
	import Nav from '$lib/components/nav.svelte'
	import Footer from '$lib/components/footer.svelte'
	import CommentSection from '$lib/components/comment-section.svelte'
	import NewsletterSignup from '$lib/components/newsletter-signup.svelte'
	import ReadingTracker from '$lib/components/reading-tracker.svelte'
	import { formatDate } from '$lib/i18n.svelte'

	const { data } = $props()

	const formattedDate = $derived(
		formatDate(data.post.publishedAt ?? data.post.createdAt, {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
		})
	)
</script>

<SeoHead
  canonical={data.post.canonicalUrl ?? undefined}
  description={data.post.seoDescription ?? data.post.excerpt ?? ''}
  image={data.post.coverImageUrl ?? undefined}
  publishedTime={data.post.publishedAt ? new Date(data.post.publishedAt).toISOString() : undefined}
  title={data.post.title}
  type="article"
/>

<Nav />

<article class="px-6 py-24">
	<div class="mx-auto max-w-3xl">
		<header class="mb-10">
			<h1 class="mb-4 text-[clamp(1.8rem,4vw,2.8rem)] font-semibold leading-tight tracking-[-0.02em] text-text-primary">
				{data.post.title}
			</h1>
			<div class="flex flex-wrap items-center gap-3 text-[14px] text-text-subtle">
				{#if data.post.authorName}
					<a
						href="/blog/author/{data.post.authorHandle}"
						class="flex items-center gap-2 transition-colors hover:text-text-primary"
					>
						{#if data.post.authorImage}
							<img
								src={data.post.authorImage}
								alt={data.post.authorName}
								class="size-6 rounded-full"
							/>
						{/if}
						<span>{data.post.authorName}</span>
					</a>
					<span class="text-text-faint">·</span>
				{/if}
				<time>{formattedDate}</time>
				<span class="text-text-faint">·</span>
				<span>{data.post.readingTime} min read</span>
				{#if data.post.section}
					<span class="text-text-faint">·</span>
					<a
						href="/blog/section/{data.post.section.slug}"
						class="font-medium text-brand transition-colors hover:text-brand-hover"
					>
						{data.post.section.name}
					</a>
				{/if}
			</div>
			{#if data.post.tags.length > 0}
				<div class="mt-3 flex flex-wrap gap-2">
					{#each data.post.tags as tag (tag.slug)}
						<a
							href="/blog?tag={tag.slug}"
							class="rounded-full bg-surface px-3 py-1 text-xs text-text-secondary transition-colors hover:bg-surface-elevated hover:text-text-primary"
						>
							{tag.name}
						</a>
					{/each}
				</div>
			{/if}
		</header>

		{#if data.post.coverImageUrl}
			<img
				src={data.post.coverImageUrl}
				alt={data.post.title}
				class="mb-10 w-full rounded-xl border border-white/6"
				fetchpriority="high"
				decoding="async"
			/>
		{/if}

		<div class="prose prose-invert max-none">
			{@html data.post.contentHtml}
		</div>

		<ReadingTracker postId={data.post.id} />

		<CommentSection postId={data.post.id} />

		{#if data.series.length > 0}
			{#each data.series as s (s.slug)}
				<section class="mt-12 rounded-lg border border-border bg-surface p-6">
					<h2 class="mb-1 text-lg font-semibold text-text-primary">
						<a href="/blog/series/{s.slug}" class="transition-colors hover:text-brand">{s.name}</a>
					</h2>
					{#if s.description}
						<p class="mb-4 text-sm text-text-muted">{s.description}</p>
					{/if}
					<ol class="space-y-2">
						{#each s.posts as p, i}
							<li>
								<a
									href="/blog/{p.slug}"
									class="flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors {p.isActive
										? 'bg-brand/10 font-medium text-brand'
										: 'text-text-secondary hover:bg-surface-elevated hover:text-text-primary'}"
								>
									<span class="w-5 shrink-0 text-xs text-text-faint">{i + 1}.</span>
									<span>{p.title}</span>
								</a>
							</li>
						{/each}
					</ol>
				</section>
			{/each}
		{/if}

		{#if data.relatedPosts.length > 0}
			<section class="mt-16 border-t border-border pt-10">
				<h2 class="mb-6 text-xl font-semibold text-text-primary">Related Posts</h2>
				<div class="grid gap-6 sm:grid-cols-3">
					{#each data.relatedPosts as related (related.id)}
						<a
							href="/blog/{related.slug}"
							class="group rounded-lg border border-border bg-surface transition-colors hover:border-brand/40"
						>
							{#if related.coverImageUrl}
								<img
									src={related.coverImageUrl}
									alt={related.title}
									class="aspect-video w-full rounded-t-lg object-cover"
									loading="lazy"
									decoding="async"
								/>
							{/if}
							<div class="p-4">
								<h3 class="font-medium text-text-primary group-hover:text-brand transition-colors line-clamp-2">
									{related.title}
								</h3>
								{#if related.excerpt}
									<p class="mt-2 text-sm text-text-muted line-clamp-2">{related.excerpt}</p>
								{/if}
								{#if related.publishedAt}
									<time class="mt-2 block text-xs text-text-faint">
										{formatDate(related.publishedAt, {
											day: 'numeric',
											month: 'short',
											year: 'numeric',
										})}
									</time>
								{/if}
							</div>
						</a>
					{/each}
				</div>
			</section>
		{/if}
	</div>
</article>

<Footer />
