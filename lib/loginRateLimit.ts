import { createHash } from "node:crypto";
import type { Collection, Db } from "mongodb";
import { connectToDatabase } from "@/lib/mongodb";

export const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_IP_LIMIT = 20;
export const LOGIN_ACCOUNT_FAILURE_LIMIT = 10;
export const LOGIN_RATE_LIMIT_COLLECTION = "prms_login_rate_limit_state";
export const LOGIN_RATE_LIMIT_TTL_INDEX = "prms_login_rate_limit_expires_at";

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
  consumeIpAttempt(ip: string): Promise<LoginRateLimitResult>;
  recordFailedAccountAttempt(identifier: string): Promise<LoginRateLimitResult>;
  resetAccountFailures(identifier: string): Promise<void>;
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function logStoreStage(stage: string, outcome: "started" | "success" | "failure", startedAt?: number): void {
  console.info(JSON.stringify({
    event: "login_diagnostic",
    stage,
    outcome,
    elapsedMs: startedAt === undefined ? 0 : Date.now() - startedAt,
  }));
}

export function normalizeLoginIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

export class MongoLoginAttemptStore implements LoginAttemptStore {
  private indexPromise: Promise<string> | null = null;

  constructor(private readonly database: Db) {}

  private async collection(): Promise<Collection<LoginCounterDocument>> {
    const collection = this.database.collection<LoginCounterDocument>(LOGIN_RATE_LIMIT_COLLECTION);
    if (!this.indexPromise) {
      const startedAt = Date.now();
      logStoreStage("login_ttl_index", "started");
      this.indexPromise = collection.createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: LOGIN_RATE_LIMIT_TTL_INDEX }
      );
      void this.indexPromise.then(
        () => logStoreStage("login_ttl_index", "success", startedAt),
        () => logStoreStage("login_ttl_index", "failure", startedAt)
      );
    }
    try {
      await this.indexPromise;
    } catch (error) {
      this.indexPromise = null;
      throw error;
    }
    return collection;
  }

  private async consume(key: string, limit: number): Promise<LoginRateLimitResult> {
    const collection = await this.collection();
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
    logStoreStage("login_atomic_counter", "started");
    try {
      result = await collection.findOneAndUpdate(
        { _id: key }, updatePipeline, { upsert: true, returnDocument: "after" }
      );
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) {
        logStoreStage("login_atomic_counter", "failure", startedAt);
        throw error;
      }
      try {
        result = await collection.findOneAndUpdate(
          { _id: key }, updatePipeline, { returnDocument: "after" }
        );
      } catch (retryError) {
        logStoreStage("login_atomic_counter", "failure", startedAt);
        throw retryError;
      }
    }
    if (!result || !Array.isArray(result.events) || result.events.length === 0) {
      logStoreStage("login_atomic_counter", "failure", startedAt);
      throw new Error("Login rate-limit counter returned an invalid result.");
    }
    logStoreStage("login_atomic_counter", "success", startedAt);
    const oldest = result.events.reduce((a, b) => a.getTime() < b.getTime() ? a : b);
    return {
      allowed: result.accepted,
      count: result.events.length,
      resetAt: oldest.getTime() + LOGIN_RATE_LIMIT_WINDOW_MS,
    };
  }

  consumeIpAttempt(ip: string): Promise<LoginRateLimitResult> {
    return this.consume(`ip:${hash(ip)}`, LOGIN_IP_LIMIT);
  }

  recordFailedAccountAttempt(identifier: string): Promise<LoginRateLimitResult> {
    return this.consume(`account:${hash(normalizeLoginIdentifier(identifier))}`, LOGIN_ACCOUNT_FAILURE_LIMIT);
  }

  async resetAccountFailures(identifier: string): Promise<void> {
    const collection = await this.collection();
    await collection.deleteOne({ _id: `account:${hash(normalizeLoginIdentifier(identifier))}` });
  }
}

let defaultStore: MongoLoginAttemptStore | null = null;

export async function getLoginAttemptStore(): Promise<MongoLoginAttemptStore> {
  if (defaultStore) return defaultStore;
  const mongoose = await connectToDatabase();
  if (!mongoose.connection.db) throw new Error("Login rate-limit database is unavailable.");
  defaultStore = new MongoLoginAttemptStore(mongoose.connection.db);
  return defaultStore;
}
