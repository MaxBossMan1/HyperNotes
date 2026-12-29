import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const local = process.env.E2E_SUPABASE_URL
  ? {
      API_URL: process.env.E2E_SUPABASE_URL,
      ANON_KEY: process.env.E2E_SUPABASE_ANON_KEY,
      SERVICE_ROLE_KEY: process.env.E2E_SUPABASE_SERVICE_ROLE_KEY,
    }
  : JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }));

const url = new URL(local.API_URL);
if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
  throw new Error("The browser suite requires a loopback Supabase instance.");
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

  const testEnv = { ...process.env };
  delete testEnv.E2E_SUPABASE_SERVICE_ROLE_KEY;
  delete testEnv.SUPABASE_SERVICE_ROLE_KEY;
  delete testEnv.SUPABASE_SECRET_KEY;
  const child = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], {
    env: {
      ...testEnv,
      SUPABASE_URL: url.href,
      SUPABASE_PUBLISHABLE_KEY: publishableKey,
      HYPERNOTES_OWNER_ID: ownerId,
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
  for (const id of fixtureIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) {
      console.error(`Local fixture cleanup failed (${error.code ?? error.status}).`);
      process.exitCode = 1;
    }
  }
}
