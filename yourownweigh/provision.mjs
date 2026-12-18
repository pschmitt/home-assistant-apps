// Applies the declarative options of the YourOwnWeigh app to the running
// server: creates the admin account on first start and creates or updates the
// configured users. YourOwnWeigh has no admin API, so this drives the same HTML forms the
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

// URL-encode a form. An array value becomes a repeated field.
function encode(form) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(form)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, item);
    }
  }
  return params.toString();
}

function request(method, path, form, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const body = form ? encode(form) : null;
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

// Does the Readings API accept the user "reader" with this password? The
// request names a user that does not exist: the server checks the password
// first, so 401 means a wrong password and 404 means it was accepted.
async function readerAccepts(password) {
  const token = Buffer.from(`reader:${password}`).toString("base64");
  const r = await request("GET", "/api/users/ZZZ/weights", null, {
    Authorization: `Basic ${token}`,
  });
  return r.status !== 401;
}

// Make the Sync and Readings API password match the options: a separate
// password when 'sync_password' is set, the admin password when it is empty.
// The server keeps only a hash, so the current state is found by trying it.
async function syncApiPassword(admin, sync) {
  if (await readerAccepts(sync || admin)) {
    log("The Sync API password is up to date");
    return;
  }
  const page = await request("GET", "/settings");
  const form = { _csrf: csrf(page.body), purpose: "sync_password", current_admin: admin };
  if (sync) Object.assign(form, { separate: "1", new: sync, confirm: sync });
  const r = await request("POST", "/settings", form);
  const message = notice(r.location);
  if (/^Separate Sync API password saved|^Sync API now uses/.test(message)) {
    log(sync ? "Set the Sync API password" : "The Sync API now uses the admin password");
  } else {
    log(`Could not set the Sync API password: ${message || `HTTP ${r.status}`}`);
  }
}

// Active users, short name (upper case) to id
// Read from the admin users page: the Readings API only lists users from a
// later release than the one the image ships.
async function existingUsers() {
  const r = await request("GET", "/users");
  if (r.status !== 200) {
    throw new Error(`cannot list users (HTTP ${r.status})`);
  }
  const users = new Map();
  for (const match of r.body.matchAll(/<dialog id="edit-user-(\d+)">/g)) {
    const profile = currentProfile(r.body, match[1]);
    if (profile?.short_name) users.set(profile.short_name.toUpperCase(), match[1]);
  }
  return users;
}

const unescapeHtml = (text) =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

// What the edit dialog of a user currently holds: the person fields and the
// scales the user is on. The dialog's first form is the edit form.
function currentProfile(html, id) {
  const start = html.indexOf(`<dialog id="edit-user-${id}">`);
  if (start < 0) return null;
  const end = html.indexOf("</form>", start);
  const block = html.slice(start, end);
  const input = (name) => {
    const match = new RegExp(`<input name="${name}"[^>]*\\svalue="([^"]*)"`).exec(block);
    return match ? unescapeHtml(match[1]) : "";
  };
  const sex = /<select name="sex">.*?<option value="(\d)" selected>/s.exec(block);
  return {
    name: input("name"),
    short_name: input("short_name"),
    height_cm: Number(input("height_cm")),
    birth_date: input("birth_date"),
    sex: sex ? sex[1] : "0",
    reference_weight_kg: Number(input("reference_weight_kg")),
    scales: [...block.matchAll(/name="scales" value="(\d+)" checked/g)].map((m) => m[1]),
  };
}

const wanted = (user) => ({
  name: String(user.name).trim(),
  short_name: String(user.short_name).toUpperCase(),
  height_cm: Number(user.height_cm),
  birth_date: user.birth_date,
  sex: user.sex === "female" ? "1" : "0",
  reference_weight_kg: Number(user.reference_weight_kg),
});

async function addUser(want) {
  const page = await request("GET", "/users");
  const r = await request("POST", "/users", {
    _csrf: csrf(page.body),
    name: want.name,
    short_name: want.short_name,
    height_cm: String(want.height_cm),
    birth_date: want.birth_date,
    sex: want.sex,
    reference_weight_kg: String(want.reference_weight_kg),
  });
  const message = notice(r.location);
  if (/ added as /.test(message)) {
    log(`Added user ${want.short_name}`);
  } else {
    log(`Could not add user ${want.short_name}: ${message || `HTTP ${r.status}`}`);
  }
}

// Make an existing user match the options. The update form replaces the whole
// profile, so the user's current scales are sent along or they would be dropped.
async function updateUser(id, want) {
  const page = await request("GET", "/users");
  const have = currentProfile(page.body, id);
  if (!have) {
    log(`Cannot find the edit form of user ${want.short_name}`);
    return;
  }
  const same =
    have.name === want.name &&
    have.height_cm === want.height_cm &&
    have.birth_date === want.birth_date &&
    have.sex === want.sex &&
    have.reference_weight_kg === want.reference_weight_kg;
  if (same) {
    log(`User ${want.short_name} is up to date`);
    return;
  }
  const r = await request("POST", `/users/${id}`, {
    _csrf: csrf(page.body),
    name: want.name,
    short_name: want.short_name,
    height_cm: String(want.height_cm),
    birth_date: want.birth_date,
    age_years: "",
    sex: want.sex,
    reference_weight_kg: String(want.reference_weight_kg),
    scales: have.scales,
  });
  const message = notice(r.location);
  if (/^User updated/.test(message)) {
    log(`Updated user ${want.short_name}`);
  } else {
    log(`Could not update user ${want.short_name}: ${message || `HTTP ${r.status}`}`);
  }
}

async function syncUsers(users) {
  const have = await existingUsers();
  for (const user of users) {
    const want = wanted(user);
    const id = have.get(want.short_name);
    if (id === undefined) {
      await addUser(want);
    } else {
      await updateUser(id, want);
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

  await syncApiPassword(admin, sync);

  const users = options.users ?? [];
  if (users.length) {
    await syncUsers(users);
  }
}

main().catch((error) => {
  log(`Provisioning failed: ${error.message}`);
  process.exitCode = 1;
});
