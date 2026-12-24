import type { Db } from "mongodb";
import type { RateLimitResult } from "@/lib/rateLimit";

export const API_RATE_LIMIT_COLLECTION = "prms_api_rate_limit_state";
export const API_RATE_LIMIT_TTL_INDEX = "prms_api_rate_limit_state_expires_at";

interface RateLimitDocument {
  _id: string;
  events?: Date[];
  accepted?: boolean;
  expiresAt: Date;
}

const indexPromises = new WeakMap<object, Promise<void>>();

export class RateLimitStorageUnavailableError extends Error {
  constructor(options?: ErrorOptions) {
    super("MongoDB rate-limit storage is unavailable.", options);
    this.name = "RateLimitStorageUnavailableError";
  }
}

export class MongoRateLimitStore {
  constructor(private readonly database: Db) {}

  private async collection() {
    const collection = this.database.collection<RateLimitDocument>(API_RATE_LIMIT_COLLECTION);
    let indexPromise = indexPromises.get(this.database);
    if (!indexPromise) {
      indexPromise = collection.createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: API_RATE_LIMIT_TTL_INDEX }
      ).then(() => undefined);
      indexPromises.set(this.database, indexPromise);
    }
    try {
      await indexPromise;
    } catch (error) {
      indexPromises.delete(this.database);
      throw new RateLimitStorageUnavailableError({ cause: error });
    }
    return collection;
  }

  async consume(key: string, limit: number, windowMilliseconds: number): Promise<RateLimitResult> {
    const collection = await this.collection();
    const activeEvents = {
      $filter: {
        input: { $ifNull: ["$events", []] },
        as: "event",
        cond: { $gt: ["$$event", { $subtract: ["$$NOW", windowMilliseconds] }] },
      },
    };
    const accepted = { $lt: [{ $size: activeEvents }, limit] };
    const pipeline = [{
      $set: {
        events: { $cond: [accepted, { $concatArrays: [activeEvents, ["$$NOW"]] }, activeEvents] },
        accepted,
        expiresAt: {
          $add: [{ $cond: [accepted, "$$NOW", { $min: activeEvents }] }, windowMilliseconds],
        },
      },
    }];
    let updated: RateLimitDocument | null;
    try {
      updated = await collection.findOneAndUpdate(
        { _id: key }, pipeline, { upsert: true, returnDocument: "after" }
      );
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) {
        throw new RateLimitStorageUnavailableError({ cause: error });
      }
      try {
        updated = await collection.findOneAndUpdate(
          { _id: key }, pipeline, { returnDocument: "after" }
        );
      } catch (retryError) {
        throw new RateLimitStorageUnavailableError({ cause: retryError });
      }
    }
    if (!updated || !Array.isArray(updated.events) || updated.events.length === 0 || typeof updated.accepted !== "boolean") {
      throw new RateLimitStorageUnavailableError();
    }
    const oldest = updated.events[0];
    if (!(oldest instanceof Date)) throw new RateLimitStorageUnavailableError();
    return {
      success: updated.accepted,
      limit,
      remaining: Math.max(0, limit - updated.events.length),
      reset: oldest.getTime() + windowMilliseconds,
    };
  }
}
