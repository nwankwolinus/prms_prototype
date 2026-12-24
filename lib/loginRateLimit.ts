import { createHash } from "node:crypto";
import type { Collection, Db } from "mongodb";
import { connectToDatabase } from "@/lib/mongodb";

export const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_IP_LIMIT = 20;
export const LOGIN_ACCOUNT_FAILURE_LIMIT = 10;
export const LOGIN_RATE_LIMIT_COLLECTION = "prms_login_rate_limit_state";
export const LOGIN_RATE_LIMIT_TTL_INDEX = "prms_login_rate_limit_expires_at";

export const LOGIN_LIMITER_DIAGNOSTIC_CODES = {
  mongodbConnection: "LOGIN_LIMITER_MONGODB_CONNECTION",
  ttlIndex: "LOGIN_LIMITER_TTL_INDEX",
  atomicCounter: "LOGIN_LIMITER_ATOMIC_COUNTER",
  unexpected: "LOGIN_LIMITER_UNEXPECTED",
} as const;

export type LoginLimiterDiagnosticCode =
  (typeof LOGIN_LIMITER_DIAGNOSTIC_CODES)[keyof typeof LOGIN_LIMITER_DIAGNOSTIC_CODES];

export class LoginRateLimiterError extends Error {
  constructor(readonly diagnosticCode: LoginLimiterDiagnosticCode) {
    super("Login rate limiter operation failed.");
    this.name = "LoginRateLimiterError";
  }
}

interface LoginCounterDocument {
  _id: string;
  events: Date[];
  accepted: boolean;
  expiresAt: Date;
}

export interface LoginRateLimitResult {
  allowed: boolean;
  count: number;
  resetAt: number;
}

export interface LoginAttemptStore {
  consumeIpAttempt(ip: string, requestId?: string): Promise<LoginRateLimitResult>;
  recordFailedAccountAttempt(identifier: string, requestId?: string): Promise<LoginRateLimitResult>;
  resetAccountFailures(identifier: string, requestId?: string): Promise<void>;
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function logStoreStage(
  stage: string,
  outcome: "started" | "success" | "failure",
  requestId: string,
  startedAt?: number
): void {
  console.info(JSON.stringify({
    event: "login_diagnostic",
    stage,
    outcome,
    requestId,
    elapsedMs: startedAt === undefined ? 0 : Date.now() - startedAt,
  }));
}

export function normalizeLoginIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

export class MongoLoginAttemptStore implements LoginAttemptStore {
  private indexPromise: Promise<string> | null = null;

  constructor(private readonly database: Db) {}

  private async collection(requestId: string): Promise<Collection<LoginCounterDocument>> {
    const collection = this.database.collection<LoginCounterDocument>(LOGIN_RATE_LIMIT_COLLECTION);
    if (!this.indexPromise) {
      const startedAt = Date.now();
      logStoreStage("login_ttl_index", "started", requestId);
      this.indexPromise = collection.createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: LOGIN_RATE_LIMIT_TTL_INDEX }
      );
      void this.indexPromise.then(
        () => logStoreStage("login_ttl_index", "success", requestId, startedAt),
        () => logStoreStage("login_ttl_index", "failure", requestId, startedAt)
      );
    }
    try {
      await this.indexPromise;
    } catch {
      this.indexPromise = null;
      throw new LoginRateLimiterError(LOGIN_LIMITER_DIAGNOSTIC_CODES.ttlIndex);
    }
    return collection;
  }

  private async consume(key: string, limit: number, requestId: string): Promise<LoginRateLimitResult> {
    const collection = await this.collection(requestId);
    const activeEvents = {
      $filter: {
        input: { $ifNull: ["$events", []] },
        as: "event",
        cond: { $gt: ["$$event", { $subtract: ["$$NOW", LOGIN_RATE_LIMIT_WINDOW_MS] }] },
      },
    };
    const accepted = { $lt: [{ $size: activeEvents }, limit] };
    const updatePipeline = [{
        $set: {
          events: { $cond: [accepted, { $concatArrays: [activeEvents, ["$$NOW"]] }, activeEvents] },
          accepted,
          expiresAt: {
            $add: [
              { $cond: [accepted, "$$NOW", { $min: activeEvents }] },
              LOGIN_RATE_LIMIT_WINDOW_MS,
            ],
          },
        },
      }];
    let result: LoginCounterDocument | null;
    const startedAt = Date.now();
    logStoreStage("login_atomic_counter", "started", requestId);
    try {
      result = await collection.findOneAndUpdate(
        { _id: key }, updatePipeline, { upsert: true, returnDocument: "after" }
      );
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) {
        logStoreStage("login_atomic_counter", "failure", requestId, startedAt);
        throw new LoginRateLimiterError(LOGIN_LIMITER_DIAGNOSTIC_CODES.atomicCounter);
      }
      try {
        result = await collection.findOneAndUpdate(
          { _id: key }, updatePipeline, { returnDocument: "after" }
        );
      } catch (retryError) {
        void retryError;
        logStoreStage("login_atomic_counter", "failure", requestId, startedAt);
        throw new LoginRateLimiterError(LOGIN_LIMITER_DIAGNOSTIC_CODES.atomicCounter);
      }
    }
    if (!result || !Array.isArray(result.events) || result.events.length === 0) {
      logStoreStage("login_atomic_counter", "failure", requestId, startedAt);
      throw new LoginRateLimiterError(LOGIN_LIMITER_DIAGNOSTIC_CODES.atomicCounter);
    }
    logStoreStage("login_atomic_counter", "success", requestId, startedAt);
    const oldest = result.events.reduce((a, b) => a.getTime() < b.getTime() ? a : b);
    return {
      allowed: result.accepted,
      count: result.events.length,
      resetAt: oldest.getTime() + LOGIN_RATE_LIMIT_WINDOW_MS,
    };
  }

  consumeIpAttempt(ip: string, requestId = "unavailable"): Promise<LoginRateLimitResult> {
    return this.consume(`ip:${hash(ip)}`, LOGIN_IP_LIMIT, requestId);
  }

  recordFailedAccountAttempt(identifier: string, requestId = "unavailable"): Promise<LoginRateLimitResult> {
    return this.consume(`account:${hash(normalizeLoginIdentifier(identifier))}`, LOGIN_ACCOUNT_FAILURE_LIMIT, requestId);
  }

  async resetAccountFailures(identifier: string, requestId = "unavailable"): Promise<void> {
    const collection = await this.collection(requestId);
    try {
      await collection.deleteOne({ _id: `account:${hash(normalizeLoginIdentifier(identifier))}` });
    } catch {
      throw new LoginRateLimiterError(LOGIN_LIMITER_DIAGNOSTIC_CODES.unexpected);
    }
  }
}

let defaultStore: MongoLoginAttemptStore | null = null;

export async function getLoginAttemptStore(): Promise<MongoLoginAttemptStore> {
  if (defaultStore) return defaultStore;
  try {
    const mongoose = await connectToDatabase();
    if (!mongoose.connection.db) {
      throw new LoginRateLimiterError(LOGIN_LIMITER_DIAGNOSTIC_CODES.mongodbConnection);
    }
    defaultStore = new MongoLoginAttemptStore(mongoose.connection.db);
    return defaultStore;
  } catch {
    throw new LoginRateLimiterError(LOGIN_LIMITER_DIAGNOSTIC_CODES.mongodbConnection);
  }
}
