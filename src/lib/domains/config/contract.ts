import { z } from "zod/v4";

export const updateConfigSchema = z.object({
  value: z.string().trim().min(1, "Value is required").max(10_000),
});

export const resolveConfigSchema = z.object({
  keys: z.array(z.string()).default([]),
});

interface ConfigDefinition {
  description: string;
  type: "boolean" | "json" | "string";
  value: string;
}

export const CONFIG_DEFAULTS: Record<string, ConfigDefinition> = {
  blog_comments_enabled: { description: "Enable commenting on blog posts", type: "boolean", value: "false" },
  file_upload_max_mb: { description: "Maximum file upload size in MB", type: "string", value: "10" },
  maintenance_mode: {
    description: "Enable maintenance mode (blocks non-admin access)",
    type: "boolean",
    value: "false",
  },
  maintenance_message: {
    description: "Message displayed during maintenance mode",
    type: "string",
    value: "We are performing scheduled maintenance. Please check back soon.",
  },
  registration_enabled: { description: "Allow new user registration", type: "boolean", value: "true" },
};

export const PUBLIC_CONFIG_KEYS: readonly string[] = [
  "blog_comments_enabled",
  "file_upload_max_mb",
  "maintenance_message",
  "maintenance_mode",
  "registration_enabled",
];
