import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";

const read = file => existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
const api = {...read("backend/.env"), ...process.env};
const ui = {...read("frontend/.env"),...read("frontend/.env.local"),...process.env};
function problem(message){ console.error(message); process.exitCode=1; }
function check(source,key,pattern) {
  const raw=source[key]?.trim() || "";
  if(!URL.canParse(raw) || !pattern.test(raw) || raw.includes("ep-xxx")) {
    problem("Set "+key+" in "+(source===api?"backend":"frontend")+"/.env");
    return;
  }
  return raw.replace(/\/+$/, "");
}
check(api,"DATABASE_URL",/^postgres(ql)?:\/\//);
const server=check(api,"NEON_AUTH_URL",/^https?:\/\//);
const browser=check(ui,"VITE_NEON_AUTH_URL",/^https?:\/\//);
if(server && browser && server!==browser)problem("Both Neon Auth URLs must match.");
if(process.exitCode) console.error("See README.md for hosted setup or run npm run dev:local for a temporary preview.");
else console.log("Required settings are present. Connectivity still needs verification.");
