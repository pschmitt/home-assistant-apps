// Applies the declarative options of the YourOwnWeigh app to the running
// server: creates the admin account on first start and adds the configured
// users. YourOwnWeigh has no admin API, so this drives the same HTML forms the
// web UI uses. It talks to the server on loopback only and never prints a
// password.
//
// Environment: YOW_BOOTSTRAP_TOKEN (set by run.sh), YOW_PORT, YOW_OPTIONS.

import { readFileSync } from "node:fs";
import http from "node:http";

const OPTIONS = process.env.YOW_OPTIONS || "/data/options.json";
const PORT = Number(process.env.YOW_PORT || "8080");
const HOST = `127.0.0.1:${PORT}`;
const TOKEN = process.env.YOW_BOOTSTRAP_TOKEN || "";

const jar = new Map();

const log = (message) => console.error(`[yourownweigh] ${message}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function request(method, path, form, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const body = form ? new URLSearchParams(form).toString() : null;
    const headers = { Host: HOST, ...extraHeaders };
    if (jar.size) {
      headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    }
    if (body !== null) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      headers["Content-Length"] = Buffer.byteLength(body);
    }
    const req = http.request(
      { host: "127.0.0.1", port: PORT, method, path, headers },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          for (const cookie of res.headers["set-cookie"] ?? []) {
            const [pair] = cookie.split(";");
            const eq = pair.indexOf("=");
            jar.set(pair.slice(0, eq), pair.slice(eq + 1));
          }
          resolve({
            status: res.statusCode,
            location: res.headers.location ?? "",
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.setTimeout(15000, () => req.destroy(new Error("request timed out")));
    req.on("error", reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

function csrf(html) {
  const match = /name="_csrf" value="([0-9a-f]+)"/.exec(html);
  if (!match) throw new Error("no CSRF token in the page");
  return match[1];
}

// The server reports the result of a form post in the ?notice= of the redirect
function notice(location) {
  return new URL(location, "http://localhost").searchParams.get("notice") ?? "";
}

async function waitReady() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await request("GET", "/health")).status === 200) return;
    } catch {
      // not listening yet
    }
    await sleep(1000);
  }
  throw new Error("the server did not become ready");
}

async function createAdmin(password, syncPassword, page) {
  if (!TOKEN) throw new Error("no bootstrap token available");

  let r = await request("POST", "/setup", {
    _csrf: csrf(page.body),
    step: "bootstrap",
    bootstrap_token: TOKEN,
  });
  if (notice(r.location)) throw new Error(`bootstrap rejected: ${notice(r.location)}`);

  const form = await request("GET", "/setup");
  const fields = { _csrf: csrf(form.body), password, confirm: password };
  if (syncPassword) {
    Object.assign(fields, {
      separate_sync: "1",
      sync_password: syncPassword,
      sync_confirm: syncPassword,
    });
  }
  r = await request("POST", "/setup", fields);
  if (notice(r.location) !== "Administration password set") {
    throw new Error(`admin setup failed: ${notice(r.location) || r.status}`);
  }
  log("Created the admin account");
}

async function signIn(password) {
  const page = await request("GET", "/login");
  const r = await request("POST", "/login", { _csrf: csrf(page.body), password });
  if (notice(r.location) !== "Signed in") {
    log(
      "Cannot sign in with 'admin_password'. If you changed it after the first start, change it in the web UI as well. Skipping the user sync.",
    );
    return false;
  }
  return true;
}

async function existingShortNames(readerPassword) {
  const auth = `Basic ${Buffer.from(`reader:${readerPassword}`).toString("base64")}`;
  const r = await request("GET", "/api/users", null, { Authorization: auth });
  if (r.status !== 200) {
    throw new Error(`cannot list users (HTTP ${r.status}); check 'sync_password'`);
  }
  return new Set(
    JSON.parse(r.body).users.map((u) => String(u.short_name).toUpperCase()),
  );
}

async function addUsers(users, readerPassword) {
  const have = await existingShortNames(readerPassword);

  for (const user of users) {
    const short = String(user.short_name).toUpperCase();
    if (have.has(short)) {
      log(`User ${short} exists, leaving it as it is`);
      continue;
    }
    const page = await request("GET", "/users");
    const r = await request("POST", "/users", {
      _csrf: csrf(page.body),
      name: user.name,
      short_name: short,
      height_cm: String(user.height_cm),
      birth_date: user.birth_date,
      sex: user.sex === "female" ? "1" : "0",
      reference_weight_kg: String(user.reference_weight_kg),
    });
    const message = notice(r.location);
    if (/ added as /.test(message)) {
      log(`Added user ${short}`);
      have.add(short);
    } else {
      log(`Could not add user ${short}: ${message || `HTTP ${r.status}`}`);
    }
  }
}

async function main() {
  const options = JSON.parse(readFileSync(OPTIONS, "utf8"));
  const admin = options.admin_password || "";
  const sync = options.sync_password || "";

  if (!admin) {
    log("'admin_password' is empty: create the admin account in the web UI.");
    return;
  }

  await waitReady();

  const setup = await request("GET", "/setup");
  if (setup.status === 200) {
    await createAdmin(admin, sync, setup);
  } else if (!(await signIn(admin))) {
    return;
  }

  const users = options.users ?? [];
  if (users.length) {
    await addUsers(users, sync || admin);
  }
}

main().catch((error) => {
  log(`Provisioning failed: ${error.message}`);
  process.exitCode = 1;
});
