<script lang="ts">
  import CommentThread from "@hmziqrs/brand-svelte/components/comment-thread.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { createMutation, createQuery } from "@tanstack/svelte-query";
  import { getContext } from "svelte";

  import type { AuthContext } from "#lib/auth.svelte.ts";
  import { formatDate } from "#lib/i18n.svelte.ts";
  import { comment_edited } from "#lib/paraglide/messages/comment_edited.js";
  import { comment_empty } from "#lib/paraglide/messages/comment_empty.js";
  import { comment_failed } from "#lib/paraglide/messages/comment_failed.js";
  import { comment_loading } from "#lib/paraglide/messages/comment_loading.js";
  import { comment_pending } from "#lib/paraglide/messages/comment_pending.js";
  import { comment_sign_in } from "#lib/paraglide/messages/comment_sign_in.js";
  import { comment_sign_in_line } from "#lib/paraglide/messages/comment_sign_in_line.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  interface CommentData {
    authorDisplayName: string | null;
    authorId: string;
    authorName: string;
    content: string;
    createdAt: Date;
    editedAt: Date | null;
    id: string;
  }

  interface CommentWithReplies extends CommentData {
    replies: CommentData[];
  }

  let { postId }: { postId: string } = $props();

  const auth = getContext<AuthContext>("auth");

  const commentsQuery = createQuery(() => ({
    queryFn: async () => {
      const res = await fetch(`/api/comments/${postId}`);
      if (!res.ok) throw new Error(res.statusText);
      return (await res.json()) as { comments: CommentWithReplies[]; total: number };
    },
    queryKey: ["comments", postId],
    retry: 1,
  }));

  const post = createMutation(() => ({
    mutationFn: async ({ content, parentId }: { content: string; parentId?: string }) => {
      const res = await fetch(`/api/comments/${postId}`, {
        body: JSON.stringify({ content, parentId }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: { message?: string } };
        throw new Error(body.error?.message ?? comment_failed());
      }
    },
    onSuccess: () => commentsQuery.refetch(),
  }));

  function toThread(comment: CommentData) {
    const date = formatDate(comment.createdAt);
    return {
      id: comment.id,
      name: comment.authorDisplayName ?? comment.authorName,
      at: comment.editedAt ? `${date} ${comment_edited()}` : date,
      body: comment.content,
    };
  }

  const comments = $derived(
    (commentsQuery.data?.comments ?? []).map((comment) => ({
      ...toThread(comment),
      replies: comment.replies.map(toThread),
    })),
  );

  function onpost(content: string, replyTo?: { id: string }) {
    const root = comments.find(
      (comment) => comment.id === replyTo?.id || comment.replies.some((reply) => reply.id === replyTo?.id),
    );
    post.mutate({ content, parentId: root?.id });
  }
</script>

{#snippet signIn()}
  <p class="text-sm text-muted-foreground">
    <a href={localizeHref("/login")} class="text-brand-ink underline-offset-4 hover:underline">{comment_sign_in()}</a>
    · {comment_sign_in_line()}
  </p>
{/snippet}

{#if commentsQuery.isPending}
  <p class="text-sm text-muted-foreground" role="status">{comment_loading()}</p>
{:else if commentsQuery.data}
  <div class="flex flex-col gap-4">
    <CommentThread {comments} composer={auth.user ? true : signIn} {onpost} />
    {#if post.isPending}
      <p class="text-sm text-muted-foreground" role="status">{comment_pending()}</p>
    {:else if post.error}
      <Notice tone="destructive" title={post.error.message} />
    {/if}
    {#if comments.length === 0}
      <p class="text-sm text-muted-foreground">{comment_empty()}</p>
    {/if}
  </div>
{/if}
