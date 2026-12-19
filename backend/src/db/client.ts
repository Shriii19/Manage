import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

export function connectDatabase(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 10000 });
  return drizzle({ client: pool, schema });
}

export type Database = ReturnType<typeof connectDatabase>;
export let db: Database;

// Both entry points bind once, before mounting the routers. The local preview uses in-memory SQL.
export function initializeDatabase(database: Database) {
  if (db) throw new Error("Database already initialized");
  db = database;
}
