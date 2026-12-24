const EXAMPLE_AUTH_SECRET = "dev-secret-change-me-in-production-abc123";
const DEV_VISITOR_HASH_KEY = "vibekit-dev-visitor-hash-key";
const MIN_SECRET_LENGTH = 32;
const MAX_SHUTDOWN_SECONDS = 25;
const PROVIDERS = ["DISCORD", "GITHUB", "GOOGLE", "LINEAR", "NOTION", "SLACK"] as const;
const SIZE_UNITS: Record<string, number> = { "": 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 };

export type EnvSource = Record<string, string | undefined>;

export interface S3Settings {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  region: string;
}

export interface VapidSettings {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface Env {
  production: boolean;
  origin: string;
  betterAuthSecret: string;
  visitorHashKey: string;
  smtpUrl: string | undefined;
  emailFrom: string;
  emailReplyTo: string | undefined;
  contactNotificationEmail: string | undefined;
  trustedProxies: string;
  passwordBreachCheck: boolean;
  databasePath: string;
  uploadDir: string;
  chunkTempDir: string;
  backupDir: string | undefined;
  bodyLimitBytes: number;
  shutdownTimeoutSeconds: number;
  s3: S3Settings | undefined;
  vapid: VapidSettings | undefined;
  STRIPE_SECRET_KEY: string | undefined;
  stripePublishableKey: string | undefined;
  stripeWebhookSecret: string | undefined;
  providerEnv: EnvSource;
  publicBetterAuthUrl: string | undefined;
  publicFirebaseConfig: string | undefined;
}

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

type Read = (name: string) => string | undefined;

export function parseSize(name: string, value: string): number {
  const match = /^(\d+(?:\.\d+)?)([kmg]?)$/i.exec(value);
  const unit = SIZE_UNITS[match?.[2]?.toUpperCase() ?? ""];
  if (!match || unit === undefined) throw new EnvError(`${name} is not a size`);
  return Math.floor(Number(match[1]) * unit);
}

function parseShutdownTimeout(value: string): number {
  const seconds = Number(value);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_SHUTDOWN_SECONDS) {
    throw new EnvError(`SHUTDOWN_TIMEOUT must be an integer from 1 to ${MAX_SHUTDOWN_SECONDS}`);
  }
  return seconds;
}

function required(read: Read, name: string): string {
  const value = read(name);
  if (value === undefined) throw new EnvError(`${name} is required`);
  return value;
}

function assertProduction(read: Read): void {
  for (const name of ["ORIGIN", "BETTER_AUTH_SECRET", "VISITOR_HASH_KEY", "SMTP_URL", "EMAIL_FROM"]) {
    required(read, name);
  }
  for (const name of ["BETTER_AUTH_SECRET", "VISITOR_HASH_KEY"]) {
    if (required(read, name).length < MIN_SECRET_LENGTH) {
      throw new EnvError(`${name} must have at least ${MIN_SECRET_LENGTH} characters`);
    }
  }
  if (read("BETTER_AUTH_SECRET") === EXAMPLE_AUTH_SECRET) {
    throw new EnvError("BETTER_AUTH_SECRET is the example secret");
  }
}

function readSmtpUrl(read: Read): string | undefined {
  const value = read("SMTP_URL");
  if (value !== undefined && !(URL.canParse(value) && /^smtps?:$/.test(new URL(value).protocol))) {
    throw new EnvError("SMTP_URL must be an smtp:// or smtps:// URL");
  }
  return value;
}

function readS3(read: Read): S3Settings | undefined {
  const endpoint = read("S3_ENDPOINT");
  if (endpoint === undefined) return undefined;
  return {
    endpoint,
    accessKeyId: read("S3_ACCESS_KEY") ?? "",
    secretAccessKey: read("S3_SECRET_KEY") ?? "",
    bucket: read("S3_BUCKET") ?? "vibekit-media",
    region: read("S3_REGION") ?? "auto",
  };
}

function readVapid(read: Read): VapidSettings | undefined {
  const publicKey = read("VAPID_PUBLIC_KEY");
  const privateKey = read("VAPID_PRIVATE_KEY");
  const subject = read("VAPID_SUBJECT");
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : undefined;
}

function readProviders(read: Read): EnvSource {
  const names = PROVIDERS.flatMap((provider) => [`${provider}_CLIENT_ID`, `${provider}_CLIENT_SECRET`]);
  return Object.fromEntries(names.map((name) => [name, read(name)]));
}

function readPaths(read: Read) {
  return {
    databasePath: read("DATABASE_PATH") ?? "data/vibekit.db",
    uploadDir: read("UPLOAD_DIR") ?? "data/uploads",
    chunkTempDir: read("CHUNK_TEMP_DIR") ?? "data/chunks",
    backupDir: read("BACKUP_DIR"),
  };
}

function readIntegrations(read: Read) {
  return {
    s3: readS3(read),
    vapid: readVapid(read),
    STRIPE_SECRET_KEY: read("STRIPE_SECRET_KEY"),
    stripePublishableKey: read("STRIPE_PUBLISHABLE_KEY"),
    stripeWebhookSecret: read("STRIPE_WEBHOOK_SECRET"),
    providerEnv: readProviders(read),
    publicBetterAuthUrl: read("PUBLIC_BETTER_AUTH_URL"),
    publicFirebaseConfig: read("PUBLIC_FIREBASE_CONFIG"),
  };
}

export function readEnv(source: EnvSource): Env {
  const read: Read = (name) => (source[name] === "" ? undefined : source[name]);
  const production = read("NODE_ENV") === "production";
  if (production) assertProduction(read);
  return {
    production,
    origin: read("ORIGIN") ?? "http://localhost:5173",
    betterAuthSecret: required(read, "BETTER_AUTH_SECRET"),
    visitorHashKey: read("VISITOR_HASH_KEY") ?? DEV_VISITOR_HASH_KEY,
    smtpUrl: readSmtpUrl(read),
    emailFrom: read("EMAIL_FROM") ?? "noreply@localhost",
    emailReplyTo: read("EMAIL_REPLY_TO"),
    contactNotificationEmail: read("CONTACT_NOTIFICATION_EMAIL"),
    trustedProxies: read("TRUSTED_PROXIES") ?? "127.0.0.1,::1",
    passwordBreachCheck: read("PASSWORD_BREACH_CHECK") !== "off" && read("NODE_ENV") !== "test",
    bodyLimitBytes: parseSize("BODY_SIZE_LIMIT", read("BODY_SIZE_LIMIT") ?? "52M"),
    shutdownTimeoutSeconds: parseShutdownTimeout(read("SHUTDOWN_TIMEOUT") ?? "25"),
    ...readPaths(read),
    ...readIntegrations(read),
  };
}
