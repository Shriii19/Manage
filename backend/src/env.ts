import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url({protocol: /^postgres(ql)?$/}),
  NEON_AUTH_URL: z.httpUrl(),
  FRONTEND_URL: z.url().default(process.env.RENDER_EXTERNAL_URL || "http://localhost:5173"),
  SERVE_FRONTEND: z.enum(["true", "false"]).default("false"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.map(String).join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = {
  ...parsed.data,
  NEON_AUTH_URL: parsed.data.NEON_AUTH_URL.replace(/\/+$/, ""),
};
