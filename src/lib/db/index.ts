import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

let pool: Pool | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;
let lastConnectionString: string | null = null;

function isLocalConnection(databaseUrl: string): boolean {
  return (
    databaseUrl.includes("localhost") ||
    databaseUrl.includes("127.0.0.1") ||
    databaseUrl.includes("::1")
  );
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getDb() {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    return null;
  }

  if (!dbInstance || lastConnectionString !== databaseUrl) {
    lastConnectionString = databaseUrl;
    const useSsl = !isLocalConnection(databaseUrl) || databaseUrl.includes("sslmode=require");
    pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: process.env.NODE_ENV === "development" ? 1500 : 5000,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    dbInstance = drizzle(pool, { schema });
  }

  return dbInstance;
}

export type DbClient = ReturnType<typeof getDb>;

export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  latencyMs?: number;
  error?: string;
}> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return {
      connected: false,
      error: "DATABASE_URL is not configured. Add PostgreSQL connection string to .env.local.",
    };
  }

  const start = Date.now();
  try {
    const useSsl = !isLocalConnection(databaseUrl) || databaseUrl.includes("sslmode=require");
    const testPool = new Pool({
      connectionString: databaseUrl,
      connectionTimeoutMillis: process.env.NODE_ENV === "development" ? 1500 : 5000,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    const client = await testPool.connect();
    try {
      await client.query("SELECT 1;");
      return {
        connected: true,
        latencyMs: Date.now() - start,
      };
    } finally {
      client.release();
      await testPool.end();
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown database connection failure";
    return {
      connected: false,
      latencyMs: Date.now() - start,
      error: message,
    };
  }
}
