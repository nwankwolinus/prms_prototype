import { isIP } from "node:net";
import {
  MongoRateLimitStore,
  RateLimitConfigurationError,
  RateLimitStorageUnavailableError,
  DEMO_RATE_LIMIT_COLLECTION,
  type RateLimitDatabase,
  type RateLimitDiagnosticCode,
} from "@/lib/mongoRateLimitStore";
import { MongoConfigurationError } from "@/lib/demoMode";
import type { ClientSession } from "mongodb";

export {
  RateLimitConfigurationError,
  type RateLimitDiagnosticCode,
};

export const RATE_LIMIT_POLICIES = {
  login: { limit: 5, window: "15 m" },
  demoLogin: { limit: 20, window: "15 m" },
  authenticatedApi: { limit: 120, window: "1 m" },
  generalApi: { limit: 300, window: "1 m" },
  demoMutation: { limit: 60, window: "1 m" },
} as const;

export const DEMO_WRITE_PERMIT_TTL_SECONDS = 60;
export const DEMO_WRITE_PERMIT_RENEWAL_MILLISECONDS = 15_000;
export const DEMO_WRITER_DRAIN_TIMEOUT_MILLISECONDS = 120_000;
export const DEMO_WRITER_DRAIN_POLL_MILLISECONDS = 100;

export class DemoWriterDrainTimeoutError extends Error {
  constructor() {
    super("Demo reset timed out waiting for active writers to drain.");
    this.name = "DemoWriterDrainTimeoutError";
  }
}

export type RateLimitPolicy = keyof typeof RATE_LIMIT_POLICIES;

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

export interface RateLimitInstance {
  limit(identifier: string): Promise<RateLimitResult>;
}

export type RateLimitInstances = Record<RateLimitPolicy, RateLimitInstance>;
export type RateLimitCheck = (
  policy: RateLimitPolicy,
  identifier: string
) => Promise<RateLimitResult>;

async function hashIdentifier(identifier: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(identifier)
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

export function createRateLimitService(instances: RateLimitInstances): RateLimitCheck {
  return async (policy, identifier) =>
    instances[policy].limit(await hashIdentifier(identifier));
}

export interface ClientIpOptions {
  production: boolean;
  netlify: boolean;
}

export function validIp(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value) {
    return null;
  }
  if (value.includes(",") || value.includes("%") || isIP(value) === 0) return null;
  return value;
}

type NetlifyRuntimeSignal = "PRMS_NETLIFY_RUNTIME" | "NETLIFY" | "SITE_ID/SITE_NAME/URL";

function getNetlifyRuntimeSignal(
  environment: Record<string, string | undefined>
): NetlifyRuntimeSignal | null {
  if (environment.PRMS_NETLIFY_RUNTIME === "true") return "PRMS_NETLIFY_RUNTIME";
  if (environment.NETLIFY === "true") return "NETLIFY";
  return Boolean(
    environment.SITE_ID?.trim() && environment.SITE_NAME?.trim() && environment.URL?.trim()
  ) ? "SITE_ID/SITE_NAME/URL" : null;
}

export function isNetlifyRuntime(
  environment: Record<string, string | undefined> = process.env
): boolean {
  return getNetlifyRuntimeSignal(environment) !== null;
}

export function getClientIp(
  request: Pick<Request, "headers">,
  options: ClientIpOptions
): string | null {
  if (options.netlify) {
    return validIp(request.headers.get("x-nf-client-connection-ip"));
  }
  if (options.production) return null;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded !== null) return validIp(forwarded);
  return "127.0.0.1";
}

/** Reads the platform-trusted address and logs only safe runtime metadata when it is missing. */
export function getTrustedClientIp(request: Pick<Request, "headers">): string | null {
  const production = process.env.NODE_ENV === "production";
  const netlifyDetected = isNetlifyRuntime();
  const netlifySignal = getNetlifyRuntimeSignal(process.env);
  const ip = getClientIp(request, { production, netlify: netlifyDetected });
  if (ip) return ip;

  const expectedHeader = netlifyDetected
    ? "x-nf-client-connection-ip"
    : production
      ? "none (x-forwarded-for is untrusted outside Netlify production)"
      : "x-forwarded-for (development only)";
  console.error("[rate-limit] trusted client IP unavailable", {
    expectedHeader,
    netlifyDetected,
    netlifySignal,
    signalPresence: {
      PRMS_NETLIFY_RUNTIME: process.env.PRMS_NETLIFY_RUNTIME === "true",
      NETLIFY: process.env.NETLIFY === "true",
      SITE_ID: Boolean(process.env.SITE_ID?.trim()),
      SITE_NAME: Boolean(process.env.SITE_NAME?.trim()),
      URL: Boolean(process.env.URL?.trim()),
    },
  });
  return null;
}

const RATE_LIMIT_WINDOW_MILLISECONDS: Record<RateLimitPolicy, number> = {
  login: 15 * 60_000,
  demoLogin: 15 * 60_000,
  authenticatedApi: 60_000,
  generalApi: 60_000,
  demoMutation: 60_000,
};

export function createMongoRateLimitCheck(
  store: MongoRateLimitStore
): RateLimitCheck {
  return async (policy, identifier) => {
    const key = `${policy}:${await hashIdentifier(`${policy}\0${identifier}`)}`;
    return store.consume(
      key,
      RATE_LIMIT_POLICIES[policy].limit,
      RATE_LIMIT_WINDOW_MILLISECONDS[policy]
    );
  };
}

function isMongoConfigurationError(error: unknown): boolean {
  return (
    error instanceof MongoConfigurationError ||
    (error instanceof Error && error.name === "MongoConfigurationError")
  );
}

export async function createConnectedRateLimitStore(
  connect: () => Promise<{ connection: { db?: RateLimitDatabase | undefined } }>
): Promise<MongoRateLimitStore> {
  let connection: Awaited<ReturnType<typeof connect>>;
  try {
    connection = await connect();
  } catch (error) {
    if (error instanceof RateLimitConfigurationError) throw error;
    if (isMongoConfigurationError(error)) {
      throw new RateLimitConfigurationError(error);
    }
    throw new RateLimitStorageUnavailableError(error);
  }

  if (!connection.connection.db) {
    throw new RateLimitStorageUnavailableError(
      new Error("Connected MongoDB database handle is unavailable.")
    );
  }
  return new MongoRateLimitStore(connection.connection.db, DEMO_RATE_LIMIT_COLLECTION);
}

async function getConnectedStore(): Promise<MongoRateLimitStore> {
  try {
    const { connectToDatabase } = await import("@/lib/mongodb");
    return await createConnectedRateLimitStore(connectToDatabase);
  } catch (error) {
    if (error instanceof RateLimitConfigurationError) throw error;
    if (error instanceof RateLimitStorageUnavailableError) throw error;
    if (isMongoConfigurationError(error)) {
      throw new RateLimitConfigurationError(error);
    }
    throw new RateLimitStorageUnavailableError(error);
  }
}

export async function checkRateLimit(
  policy: RateLimitPolicy,
  identifier: string
): Promise<RateLimitResult> {
  return createMongoRateLimitCheck(await getConnectedStore())(policy, identifier);
}

async function getResetLockStore(
  database?: RateLimitDatabase
): Promise<MongoRateLimitStore> {
  if (database) return new MongoRateLimitStore(database, DEMO_RATE_LIMIT_COLLECTION);
  return getConnectedStore();
}

export async function isDemoResetLocked(
  database?: RateLimitDatabase
): Promise<boolean> {
  return (await getResetLockStore(database)).isDemoResetLocked();
}

export async function acquireDemoResetLock(
  token: string,
  ttlSeconds = 900,
  database?: RateLimitDatabase
): Promise<boolean> {
  return (await getResetLockStore(database)).acquireDemoResetLock(token, ttlSeconds);
}

export async function extendDemoResetLock(
  token: string,
  ttlSeconds = 900,
  database?: RateLimitDatabase,
  session?: ClientSession
): Promise<void> {
  return (await getResetLockStore(database)).extendDemoResetLock(
    token,
    ttlSeconds,
    session
  );
}

export async function releaseDemoResetLock(
  token: string,
  database?: RateLimitDatabase
): Promise<void> {
  return (await getResetLockStore(database)).releaseDemoResetLock(token);
}

export async function acquireDemoWritePermit(
  token: string,
  ttlSeconds = DEMO_WRITE_PERMIT_TTL_SECONDS,
  database?: RateLimitDatabase
): Promise<boolean> {
  return (await getResetLockStore(database)).acquireDemoWritePermit(
    token,
    ttlSeconds
  );
}

export async function renewDemoWritePermit(
  token: string,
  ttlSeconds = DEMO_WRITE_PERMIT_TTL_SECONDS,
  database?: RateLimitDatabase
): Promise<void> {
  return (await getResetLockStore(database)).renewDemoWritePermit(
    token,
    ttlSeconds
  );
}

export async function fenceDemoWriterPermit(
  token: string,
  session: ClientSession,
  database?: RateLimitDatabase
): Promise<boolean> {
  return (await getResetLockStore(database)).fenceDemoWriterPermit(
    token,
    session
  );
}

export async function releaseDemoWritePermit(
  token: string,
  database?: RateLimitDatabase
): Promise<void> {
  return (await getResetLockStore(database)).releaseDemoWritePermit(token);
}

export async function getActiveDemoWriterCount(
  resetToken: string,
  database?: RateLimitDatabase
): Promise<number> {
  return (await getResetLockStore(database)).getActiveDemoWriterCount(resetToken);
}

export async function waitForDemoWritersToDrain(
  resetToken: string,
  options: {
    timeoutMilliseconds?: number;
    pollMilliseconds?: number;
    database?: RateLimitDatabase;
  } = {}
): Promise<void> {
  const timeoutMilliseconds =
    options.timeoutMilliseconds ?? DEMO_WRITER_DRAIN_TIMEOUT_MILLISECONDS;
  const pollMilliseconds =
    options.pollMilliseconds ?? DEMO_WRITER_DRAIN_POLL_MILLISECONDS;
  if (
    !Number.isSafeInteger(timeoutMilliseconds) ||
    timeoutMilliseconds < 1 ||
    !Number.isSafeInteger(pollMilliseconds) ||
    pollMilliseconds < 1
  ) {
    throw new RangeError("Demo writer drain timeout and poll interval must be positive integers.");
  }

  const deadline = Date.now() + timeoutMilliseconds;
  while (true) {
    const activeWriters = await getActiveDemoWriterCount(
      resetToken,
      options.database
    );
    if (activeWriters === 0) return;
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new DemoWriterDrainTimeoutError();
    await new Promise<void>((resolve) =>
      setTimeout(resolve, Math.min(pollMilliseconds, remaining))
    );
  }
}

export function getRateLimitHeaders(
  result: Pick<RateLimitResult, "limit" | "remaining" | "reset">,
  now = Date.now()
): Headers {
  const retryAfter = Math.max(0, Math.ceil((result.reset - now) / 1000));
  return new Headers({
    "Retry-After": String(retryAfter),
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(Math.max(0, result.remaining)),
    "X-RateLimit-Reset": String(result.reset),
  });
}
