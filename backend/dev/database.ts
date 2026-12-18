import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { initializeDatabase, type Database } from "../src/db/client.js";
import * as schema from "../src/db/schema.js";

export async function createSandbox(){
  const pg=new PGlite();
  const db=drizzle(pg,{schema});
  await pg.exec('create schema neon_auth; create table neon_auth."user" (id uuid primary key, name text, email text, image text)');
  await migrate(db,{migrationsFolder:resolve(import.meta.dirname,"../drizzle")});
  // PGlite and node-postgres use different driver result types, but the same query builder.
  initializeDatabase(db as unknown as Database);
  const users=["Asha Shah","Vik Rao","Riya Dutt","Sam Lee"].map(name=>({
    id:randomUUID(),name,email:name.split(" ")[0].toLowerCase()+"@example.test"
  }));
  for(const user of users)await pg.query('insert into neon_auth."user"(id,name,email) values ($1,$2,$3)',[user.id,user.name,user.email]);
  return {pg,db,users};
}
