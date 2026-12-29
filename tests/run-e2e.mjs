import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const notes = args.includes("--notes");
const tasks = args.includes("--tasks");
const dashboard = args.includes("--dashboard");
const portability = args.includes("--portability");
const workdirArgs = process.env.E2E_SUPABASE_WORKDIR
  ? ["--workdir", process.env.E2E_SUPABASE_WORKDIR]
  : [];

const local = process.env.E2E_SUPABASE_URL
  ? {
      API_URL: process.env.E2E_SUPABASE_URL,
      ANON_KEY: process.env.E2E_SUPABASE_ANON_KEY,
      SERVICE_ROLE_KEY: process.env.E2E_SUPABASE_SERVICE_ROLE_KEY,
    }
  : JSON.parse(execFileSync("supabase", [...workdirArgs, "status", "-o", "json"], { encoding: "utf8" }));

function loopback(value) {
  const url = new URL(value);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("The browser suite requires loopback Supabase services.");
  }
  return url;
}

const url = loopback(local.API_URL);
const database = process.env.E2E_DATABASE_URL ? loopback(process.env.E2E_DATABASE_URL) : null;
if (process.env.E2E_SUPABASE_URL && !database) {
  throw new Error("Set E2E_DATABASE_URL for the disposable loopback database.");
}

function ownerSql(sql) {
  if (database) {
    execFileSync("psql", ["--no-psqlrc", "--no-password", "--set=ON_ERROR_STOP=1", "--command", sql], {
      env: {
        ...process.env,
        PGHOST: database.hostname.replace(/^\[|\]$/g, ""),
        PGPORT: database.port || "5432",
        PGDATABASE: decodeURIComponent(database.pathname.slice(1)) || "postgres",
        PGUSER: decodeURIComponent(database.username),
        PGPASSWORD: decodeURIComponent(database.password),
        PGSSLMODE: database.searchParams.get("sslmode") ?? "prefer",
      },
      stdio: "inherit",
    });
  } else {
    execFileSync("supabase", [...workdirArgs, "db", "query", sql], { stdio: "inherit" });
  }
}

const publishableKey = local.PUBLISHABLE_KEY || local.ANON_KEY;
const adminKey = local.SECRET_KEY || local.SERVICE_ROLE_KEY;
const authOptions = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url.href, adminKey, authOptions);
const anon = createClient(url.href, publishableKey, authOptions);
const runId = randomBytes(6).toString("hex");
const password = randomBytes(24).toString("base64url");
const ownerEmail = `owner-${runId}@example.net`;
const secondEmail = `second-${runId}@example.net`;
const fixtureIds = [];
let provisionedOwner;

async function createFixture(email) {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`Local fixture creation failed (${error.code ?? error.status}).`);
  fixtureIds.push(data.user.id);
  return data.user.id;
}

try {
  const { data: signup, error } = await anon.auth.signUp({
    email: `signup-${runId}@example.net`,
    password,
  });
  if (signup.user) fixtureIds.push(signup.user.id);
  if (error?.code !== "signup_disabled") {
    throw new Error(`Expected local Supabase to reject public signup (got ${error?.code ?? "success"}).`);
  }
  console.log("Local Supabase rejected public signup.");

  const ownerId = await createFixture(ownerEmail);
  await createFixture(secondEmail);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ownerId)) {
    throw new Error("Local Auth returned an invalid owner UUID.");
  }
  ownerSql(`insert into hypernotes_private.workspace_owner (user_id) values ('${ownerId}')`);
  provisionedOwner = ownerId;
  console.log("Registered the disposable Auth user as the database owner.");

  const testEnv = { ...process.env };
  delete testEnv.E2E_SUPABASE_WORKDIR;
  delete testEnv.E2E_SUPABASE_SERVICE_ROLE_KEY;
  delete testEnv.E2E_DATABASE_URL;
  delete testEnv.SUPABASE_SERVICE_ROLE_KEY;
  delete testEnv.SUPABASE_SECRET_KEY;
  const passthroughArgs = args.filter((arg) => arg !== "--notes" && arg !== "--tasks" && arg !== "--dashboard" && arg !== "--portability");
  const child = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...passthroughArgs], {
    env: {
      ...testEnv,
      SUPABASE_URL: url.href,
      SUPABASE_PUBLISHABLE_KEY: publishableKey,
      HYPERNOTES_OWNER_ID: ownerId,
      E2E_NOTES: notes ? "1" : "",
      E2E_TASKS: tasks ? "1" : "",
      E2E_DASHBOARD: dashboard ? "1" : "",
      E2E_PORTABILITY: portability ? "1" : "",
      E2E_OWNER_EMAIL: ownerEmail,
      E2E_SECOND_EMAIL: secondEmail,
      E2E_PASSWORD: password,
    },
    stdio: "inherit",
  });
  process.exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (status) => resolve(status ?? 1));
  });
} finally {
  if (provisionedOwner) {
    try {
      ownerSql(`delete from hypernotes_private.workspace_owner where user_id = '${provisionedOwner}'`);
    } catch {
      console.error("Could not unregister the disposable database owner.");
      process.exitCode = 1;
    }
  }
  for (const id of fixtureIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) {
      console.error(`Local fixture cleanup failed (${error.code ?? error.status}).`);
      process.exitCode = 1;
    }
  }
}
