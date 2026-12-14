const encoder = new TextEncoder();
const hex = (bytes) =>
  Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(24)));
const digest = async (value) =>
  hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", encoder.encode(value)),
    ),
  );
async function passwordHash(value, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(value),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: encoder.encode(salt),
          iterations: 600000,
          hash: "SHA-256",
        },
        key,
        256,
      ),
    ),
  );
}
function equal(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}
export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const demand = (test, message, status = 422) => {
  if (!test) throw new Problem(status, message);
};
export function string(value, label, max = 200, required = true) {
  demand(typeof value === "string", `${label} must be text.`);
  const clean = value.trim();
  demand(
    (!required || clean.length > 0) && clean.length <= max,
    `${label} must contain ${required ? "1" : "0"}–${max} characters.`,
  );
  return clean;
}
export function number(value, label, min, max) {
  demand(
    typeof value === "number" &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max,
    `${label} must be between ${min} and ${max}.`,
  );
  return value;
}
export function integer(value, label, min, max) {
  number(value, label, min, max);
  demand(Number.isInteger(value), `${label} must be a whole number.`);
  return value;
}
export const choice = (v, choices, label) => {
  demand(choices.includes(v), `Choose a valid ${label}.`);
  return v;
};
export const now = () => Date.now();
function response(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}
async function body(request) {
  demand(
    Number(request.headers.get("content-length") || 0) < 500000,
    "This request is too large.",
    413,
  );
  let text = await request.text();
  demand(text.length < 500000, "This request is too large.", 413);
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Problem(400, "Send valid JSON.");
  }
  demand(
    value !== null && typeof value === "object" && !Array.isArray(value),
    "Send a JSON object.",
    400,
  );
  return value;
}
function publicAccount(a) {
  return { id: a.id, name: a.name, email: a.email, demo: !!a.demo };
}
async function rate(db, key, limit, seconds) {
  const t = now(),
    bucket = Math.floor(t / (seconds * 1000)),
    hashed = await digest(`${key}:${bucket}`);
  await db
    .prepare(
      "INSERT INTO rate_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1",
    )
    .bind(hashed, t + seconds * 1000)
    .run();
  const row = await db
    .prepare("SELECT hits FROM rate_limits WHERE key=?")
    .bind(hashed)
    .first();
  demand(
    row.hits <= limit,
    "Too many attempts. Please wait before trying again.",
    429,
  );
}
async function createSession(db, a, request, cookieName) {
  const token = random(),
    csrf = random();
  await db
    .prepare("INSERT INTO sessions VALUES(?,?,?,?)")
    .bind(await digest(token), a.id, csrf, now() + 7 * 86400000)
    .run();
  return response({ account: publicAccount(a), csrf }, 200, {
    "Set-Cookie": `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`,
  });
}
async function session(db, request, mutation = false, cookieName) {
  const token = (request.headers.get("cookie") || "").match(
    new RegExp("(?:^|;\\s*)" + cookieName + "=([a-f0-9]{48})(?:;|$)"),
  )?.[1];
  demand(token, "Please sign in to continue.", 401);
  const row = await db
    .prepare(
      "SELECT a.*,s.csrf FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?",
    )
    .bind(await digest(token), now())
    .first();
  demand(row, "Your session expired. Please sign in again.", 401);
  if (mutation)
    demand(
      equal(request.headers.get("x-csrf-token") || "", row.csrf),
      "Refresh the page and try again.",
      403,
    );
  return row;
}
export function unpack(row) {
  return {
    id: row.id,
    kind: row.kind,
    ...JSON.parse(row.payload),
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
function csvCell(value) {
  let s =
    value == null
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  if (/^\s*[=+@\-\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
function secured(res) {
  const headers = new Headers(res.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return new Response(res.body, { status: res.status, headers });
}
export function createApp(config, assets = {}) {
  return {
    async fetch(request, env) {
      try {
        const url = new URL(request.url),
          path = url.pathname,
          db = env.DB,
          cookieName = config.id + "_session";
        if (request.method === "OPTIONS")
          return new Response(null, { status: 204 });
        if (!path.startsWith("/api/")) {
          const asset =
            assets[path] || (!path.includes(".") ? assets["/"] : null);
          if (!asset) return new Response("Not found", { status: 404 });
          const h = {
            "Content-Type": asset.type,
            "Cache-Control": path.startsWith("/assets/")
              ? "public, max-age=3600"
              : "no-cache",
            "Content-Security-Policy":
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
          };
          return secured(
            new Response(
              asset.binary
                ? Uint8Array.from(atob(asset.data), (c) => c.charCodeAt(0))
                : asset.data,
              { headers: h },
            ),
          );
        }
        demand(db, "The data service is unavailable.", 503);
        if (path === "/api/health")
          return response({ ok: true, app: config.id });
        const mutation = !["GET", "HEAD"].includes(request.method);
        if (mutation) {
          const origin = request.headers.get("origin");
          demand(
            !origin || origin === url.origin,
            "This request came from another website.",
            403,
          );
        }
        const ip = request.headers.get("cf-connecting-ip") || "local";
        if (
          ["/api/signup", "/api/login", "/api/demo"].includes(path) &&
          request.method === "POST"
        ) {
          await rate(db, `${ip}:auth`, 40, 600);
          const data = path === "/api/demo" ? {} : await body(request);
          let a;
          if (path === "/api/login") {
            const email = string(data.email, "Email", 254).toLowerCase();
            await rate(db, "login:" + email, 12, 600);
            a = await db
              .prepare("SELECT * FROM accounts WHERE email=?")
              .bind(email)
              .first();
            const salt = a?.salt || "0".repeat(48);
            const supplied = await passwordHash(
              string(data.password, "Password", 128),
              salt,
            );
            demand(
              a && equal(supplied, a.password_hash),
              "Email or password is incorrect.",
              401,
            );
          } else {
            const demo = path === "/api/demo";
            const name = demo
              ? "Demo workspace"
              : string(data.name, "Name", 80);
            const email = demo
              ? `${random()}@demo.invalid`
              : string(data.email, "Email", 254).toLowerCase();
            demand(
              /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
              "Enter a valid email address.",
            );
            const pw = demo ? random() : string(data.password, "Password", 128);
            demand(
              pw.length >= 8,
              "Use at least 8 characters for your password.",
            );
            const salt = random();
            a = {
              id: crypto.randomUUID(),
              name,
              email,
              salt,
              password_hash: await passwordHash(pw, salt),
              demo: demo ? 1 : 0,
              created_at: now(),
            };
            try {
              await db
                .prepare("INSERT INTO accounts VALUES(?,?,?,?,?,?,?)")
                .bind(
                  a.id,
                  name,
                  email,
                  salt,
                  a.password_hash,
                  a.demo,
                  a.created_at,
                )
                .run();
            } catch (e) {
              if (/unique/i.test(e.message))
                throw new Problem(
                  409,
                  "An account with this email already exists.",
                );
              throw e;
            }
            if (demo) {
              const samples = config.samples();
              await db.batch(
                samples.map((payload) =>
                  db
                    .prepare("INSERT INTO records VALUES(?,?,?,?,1,?,?)")
                    .bind(
                      crypto.randomUUID(),
                      a.id,
                      config.kind,
                      JSON.stringify(payload),
                      now(),
                      now(),
                    ),
                ),
              );
            }
          }
          return secured(await createSession(db, a, request, cookieName));
        }
        const a = await session(db, request, mutation, cookieName);
        if (path === "/api/me" && request.method === "GET")
          return response({ account: publicAccount(a), csrf: a.csrf });
        if (path === "/api/logout" && request.method === "POST") {
          const token = request.headers
            .get("cookie")
            .match(new RegExp(cookieName + "=([a-f0-9]{48})"))[1];
          await db
            .prepare("DELETE FROM sessions WHERE token_hash=?")
            .bind(await digest(token))
            .run();
          return response({ ok: true }, 200, {
            "Set-Cookie":
              cookieName + "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0",
          });
        }
        if (path === "/api/profile" && request.method === "PATCH") {
          const data = await body(request);
          const name = string(data.name, "Name", 80);
          await db
            .prepare("UPDATE accounts SET name=? WHERE id=?")
            .bind(name, a.id)
            .run();
          return response({ account: { ...publicAccount(a), name } });
        }
        if (path === "/api/records" && request.method === "GET") {
          const result = await db
            .prepare(
              "SELECT * FROM records WHERE owner_id=? ORDER BY updated_at DESC",
            )
            .bind(a.id)
            .all();
          return response({ records: result.results.map(unpack) });
        }
        if (path === "/api/records" && request.method === "POST") {
          const data = config.validate(await body(request));
          const id = crypto.randomUUID(),
            t = now();
          await db
            .prepare("INSERT INTO records VALUES(?,?,?,?,1,?,?)")
            .bind(id, a.id, config.kind, JSON.stringify(data), t, t)
            .run();
          return response(
            {
              record: {
                id,
                kind: config.kind,
                ...data,
                version: 1,
                createdAt: t,
                updatedAt: t,
              },
            },
            201,
          );
        }
        if (path === "/api/export" && request.method === "GET") {
          const result = await db
            .prepare(
              "SELECT * FROM records WHERE owner_id=? ORDER BY created_at",
            )
            .bind(a.id)
            .all();
          const rows = result.results.map(unpack);
          if (url.searchParams.get("format") === "json")
            return response(
              {
                app: config.id,
                schemaVersion: 1,
                exportedAt: new Date().toISOString(),
                records: rows,
              },
              200,
              {
                "Content-Disposition": `attachment; filename="${config.id}-backup.json"`,
              },
            );
          const values = [
            config.columns.map((c) => c.label),
            ...rows.map((r) => config.columns.map((c) => c.value(r))),
          ];
          return new Response(
            "\uFEFF" +
              values.map((row) => row.map(csvCell).join(",")).join("\r\n"),
            {
              headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="${config.id}-records.csv"`,
                "Cache-Control": "no-store",
              },
            },
          );
        }
        const match = path.match(
          /^\/api\/records\/([a-f0-9-]{36})(\/actions)?$/,
        );
        if (match) {
          const row = await db
            .prepare("SELECT * FROM records WHERE id=? AND owner_id=?")
            .bind(match[1], a.id)
            .first();
          demand(row, "This record was not found.", 404);
          if (request.method === "GET")
            return response({ record: unpack(row) });
          const data = await body(request);
          const current = JSON.parse(row.payload);
          if (match[2] && request.method === "POST") {
            if (data.requestId && current.requests?.includes(data.requestId))
              return response({ record: unpack(row) });
            demand(
              data.version === row.version,
              "This record changed in another window. Refresh it and try again.",
              409,
            );
            const next = config.act(current, data);
            next.requests = [
              ...(current.requests || []),
              ...(data.requestId
                ? [string(data.requestId, "Request ID", 100)]
                : []),
            ].slice(-100);
            const t = now();
            const update = await db
              .prepare(
                "UPDATE records SET payload=?,version=version+1,updated_at=? WHERE id=? AND owner_id=? AND version=?",
              )
              .bind(JSON.stringify(next), t, row.id, a.id, row.version)
              .run();
            demand(
              update.meta.changes === 1,
              "Another change arrived first. Refresh this record.",
              409,
            );
            return response({
              record: {
                id: row.id,
                kind: row.kind,
                ...next,
                version: row.version + 1,
                createdAt: row.created_at,
                updatedAt: t,
              },
            });
          }
          if (request.method === "DELETE") {
            demand(
              data.version === row.version,
              "Refresh this record before deleting it.",
              409,
            );
            demand(
              config.canDelete?.(current) !== false,
              "This record has active work. Finish or cancel it before deleting.",
            );
            const result = await db
              .prepare(
                "DELETE FROM records WHERE id=? AND owner_id=? AND version=?",
              )
              .bind(row.id, a.id, row.version)
              .run();
            demand(
              result.meta.changes === 1,
              "The record changed. Refresh and try again.",
              409,
            );
            return response({ ok: true });
          }
        }
        throw new Problem(404, "This action was not found.");
      } catch (error) {
        if (!(error instanceof Problem)) console.error(error);
        return secured(
          response(
            {
              error:
                error instanceof Problem
                  ? error.message
                  : "Something went wrong. Please try again.",
            },
            error.status || 500,
          ),
        );
      }
    },
  };
}
