/**
 * lib/mongodb.ts
 *
 * Reusable MongoDB connection utility using Mongoose.
 *
 * WHY THIS FILE EXISTS:
 * Next.js runs in a serverless/edge environment where each API route
 * invocation may spin up a new module instance. Without connection
 * caching, every request would open a new MongoDB connection,
 * exhausting the connection pool rapidly.
 *
 * SOLUTION:
 * Store the Mongoose connection promise on the Node.js `global` object.
 * On subsequent calls, reuse the cached promise instead of reconnecting.
 *
 * This pattern is the standard recommendation for Next.js + Mongoose.
 */

import mongoose, { Mongoose } from "mongoose";
import {
  assertDemoConnectedDatabase,
  assertDemoDatabaseTarget,
  assertDemoDatabaseUri,
  isDemoMode,
  MongoConfigurationError,
  runtimeMongoUriVariable,
} from "@/lib/demoMode";

export function validateMongoUri(
  uri: string | undefined,
  variableName = "MONGODB_URI"
): string {
  if (!uri || uri.trim() !== uri) {
    throw new MongoConfigurationError(`${variableName} must be set to a valid MongoDB connection URI.`);
  }
  const match = /^(mongodb(?:\+srv)?:\/\/)([^/?#]+)(?:\/[^?#]*)?(?:\?[^#]*)?$/i.exec(uri);
  const authority = match?.[2];
  const host = authority?.slice(authority.lastIndexOf("@") + 1);
  if (!match || !host || /\s/.test(host)) {
    throw new MongoConfigurationError(`${variableName} must be a valid mongodb:// or mongodb+srv:// URI.`);
  }
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    throw new MongoConfigurationError(`${variableName} must be a valid mongodb:// or mongodb+srv:// URI.`);
  }
  if (!parsed.hostname) {
    throw new MongoConfigurationError(`${variableName} must include a MongoDB host.`);
  }
  if (
    parsed.protocol === "mongodb+srv:" &&
    (host.includes(",") || parsed.port)
  ) {
    throw new MongoConfigurationError(`${variableName} uses an invalid MongoDB SRV host.`);
  }
  return uri;
}

function getValidatedMongoUri(): string {
  const variableName = runtimeMongoUriVariable();
  return validateMongoUri(process.env[variableName], variableName);
}

/**
 * Extend the Node.js global type to include our mongoose cache.
 * This prevents TypeScript from complaining about a non-standard
 * property on `global`.
 */
declare global {
  var mongooseCache: MongooseCache | undefined;
}

/** Shape of the connection cache stored on `global`. */
interface MongooseCache {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
}

// Initialise the cache if it does not exist yet.
const cache: MongooseCache = global.mongooseCache ?? { conn: null, promise: null };
global.mongooseCache = cache;

/**
 * connectToDatabase
 *
 * Establishes (or reuses) a Mongoose connection to MongoDB.
 * Call this at the top of every Route Handler or server action
 * that needs database access.
 *
 * @returns A resolved Mongoose instance.
 */
export async function connectToDatabase(): Promise<Mongoose> {
  const mongoUri = getValidatedMongoUri();
  if (isDemoMode()) {
    assertDemoDatabaseUri(mongoUri);
  }

  // Return existing connection if available and not disconnected/disconnecting.
  if (cache.conn) {
    const readyState = cache.conn.connection.readyState;
    if (readyState === undefined || readyState === 1) {
      if (isDemoMode()) {
        assertDemoConnectedDatabase(cache.conn.connection.name);
      }
      return cache.conn;
    }
    cache.conn = null;
    cache.promise = null;
  }

  // If no pending promise, create one.
  if (!cache.promise) {
    cache.promise = mongoose.connect(mongoUri, {
      bufferCommands: false, // Fail fast — do not queue operations if disconnected.
      serverSelectionTimeoutMS: 8_000,
    });
  }

  // Await the connection and cache the result; reset on failure so future calls can recover.
  try {
    cache.conn = await cache.promise;
    if (isDemoMode()) {
      assertDemoDatabaseTarget(mongoUri, cache.conn.connection.name);
    }
    return cache.conn;
  } catch (error) {
    cache.conn = null;
    cache.promise = null;
    throw error;
  }
}
