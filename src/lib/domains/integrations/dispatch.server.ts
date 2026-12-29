import { decryptToken } from "#lib/server/crypto.ts";
import { integration } from "#lib/server/db/tables/index.ts";
import { safeFetch } from "#lib/server/http/safe-fetch.server.ts";
import { createLogger } from "#lib/server/logger.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { and, eq } from "drizzle-orm";

const logger = createLogger("dispatch");

interface DispatchMessage {
  body?: string;
  link?: string;
  title: string;
  type?: "error" | "info" | "success" | "warning";
}

const DISCORD_EMBED_COLORS: Record<string, number> = {
  error: 0xef4444,
  info: 0x6366f1,
  success: 0x22c55e,
  warning: 0xf59e0b,
};

const TYPE_EMOJI: Record<string, string> = { error: "🔴", success: "🟢", warning: "🟡" };

export async function dispatchToIntegrations(db: Db, userId: string, message: DispatchMessage): Promise<void> {
  const integrations = await db
    .select()
    .from(integration)
    .where(and(eq(integration.userId, userId), eq(integration.status, "active")));

  await Promise.allSettled(
    integrations
      .filter((i) => i.provider === "slack" || i.provider === "discord")
      .map((i) => (i.provider === "slack" ? sendSlackMessage(i.accessToken, message) : sendDiscordMessage(i, message))),
  );
}

async function sendSlackMessage(encryptedToken: string, message: DispatchMessage): Promise<void> {
  const blocks: unknown[] = [
    {
      text: { emoji: true, text: typeEmoji(message.type), type: "plain_text" },
      type: "header",
    },
    {
      text: { text: message.title, type: "mrkdwn" },
      type: "section",
    },
  ];

  if (message.body) {
    blocks.push({
      text: { text: message.body, type: "mrkdwn" },
      type: "section",
    });
  }

  if (message.link) {
    blocks.push({
      elements: [
        {
          text: "View details",
          type: "button",
          url: message.link,
        },
      ],
      type: "actions",
    });
  }

  try {
    const token = await decryptToken(encryptedToken);
    const res = await fetch("https://slack.com/api/chat.postMessage", {
      body: JSON.stringify({
        blocks,
        channel: "#general",
        text: message.title,
        unfurl_links: false,
      }),
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      method: "POST",
      signal: AbortSignal.timeout(10_000),
    });

    const answer = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!res.ok || answer?.ok !== true) {
      logger.error("Slack message dispatch failed", { reason: answer?.error, status: res.status });
    }
  } catch (error) {
    logger.error("Slack message dispatch error", { error });
  }
}

async function sendDiscordMessage(
  integrationRecord: { accessToken: string; metadata: unknown },
  message: DispatchMessage,
): Promise<void> {
  const metadata = integrationRecord.metadata as Record<string, unknown> | null;
  const webhookUrl = metadata?.discordWebhookUrl as string | undefined;

  if (!webhookUrl) return;

  try {
    const parsed = new URL(webhookUrl);
    if (parsed.hostname !== "discord.com" && parsed.hostname !== "discordapp.com") {
      logger.error("Discord webhook URL rejected: invalid hostname");
      return;
    }
    if (parsed.protocol !== "https:") {
      logger.error("Discord webhook URL rejected: must use https");
      return;
    }
  } catch {
    logger.error("Discord webhook URL rejected: invalid URL");
    return;
  }

  const color = DISCORD_EMBED_COLORS[message.type ?? "info"] ?? DISCORD_EMBED_COLORS["info"];

  const payload = {
    embeds: [
      {
        color,
        description: message.body,
        title: `${typeEmoji(message.type)} ${message.title}`,
        url: message.link,
      },
    ],
    username: "Vibekit",
  };

  try {
    const res = await safeFetch(webhookUrl, {
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
      method: "POST",
      timeoutMs: 10_000,
    });

    if (!res.ok) {
      logger.error("Discord webhook dispatch failed", { status: res.status });
    }
  } catch (error) {
    logger.error("Discord webhook dispatch error", { error });
  }
}

function typeEmoji(type?: string): string {
  return TYPE_EMOJI[type ?? "info"] ?? "🔵";
}
