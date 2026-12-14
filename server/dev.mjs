import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const root = process.cwd();
fs.mkdirSync(path.join(root, ".data"), { recursive: true });
const database = new DatabaseSync(
  process.env.APP_DB || path.join(root, ".data", "workspace.sqlite3"),
);
database.exec(
  "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;",
);
if (
  !database
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='accounts'",
    )
    .get()
)
  database.exec(fs.readFileSync(path.join(root, "server/schema.sql"), "utf8"));
function prepare(sql) {
  return {
    bind(...params) {
      return statement(sql, params);
    },
    ...statement(sql, []),
  };
}
function statement(sql, params) {
  return {
    async first() {
      return database.prepare(sql).get(...params) || null;
    },
    async all() {
      return { results: database.prepare(sql).all(...params) };
    },
    async run() {
      const r = database.prepare(sql).run(...params);
      return { success: true, meta: { changes: Number(r.changes) } };
    },
    sql,
    params,
  };
}
const DB = {
  prepare,
  async batch(statements) {
    database.exec("BEGIN IMMEDIATE");
    try {
      const results = [];
      for (const s of statements) results.push(await s.run());
      database.exec("COMMIT");
      return results;
    } catch (e) {
      database.exec("ROLLBACK");
      throw e;
    }
  },
};
const workerPath = path.join(root, "dist/server/index.js");
let { default: worker } = await import(pathToFileURL(workerPath));
fs.watchFile(workerPath, { interval: 400 }, async (current, previous) => {
  if (current.mtimeMs && current.mtimeMs !== previous.mtimeMs) {
    try {
      worker = (
        await import(
          pathToFileURL(workerPath).href + "?build=" + current.mtimeMs
        )
      ).default;
      console.log("Reloaded built app.");
    } catch (e) {
      console.error("Rebuild is not ready:", e.message);
    }
  }
});
const port = Number(
  process.env.PORT ||
    JSON.parse(fs.readFileSync(path.join(root, "project.json"), "utf8")).port,
);
const server = createServer(async (req, res) => {
  try {
    const buffers = [];
    let length = 0;
    for await (const b of req) {
      length += b.length;
      if (length > 600000) {
        res.writeHead(413);
        res.end("Request too large");
        return;
      }
      buffers.push(b);
    }
    const init = { method: req.method, headers: req.headers };
    if (!["GET", "HEAD"].includes(req.method))
      init.body = Buffer.concat(buffers);
    const requestHost = (req.headers.host || "").toLowerCase();
    if (
      !["127.0.0.1:" + port, "localhost:" + port].includes(requestHost) ||
      !req.url.startsWith("/")
    ) {
      res.writeHead(400);
      res.end("Use the local app address.");
      return;
    }
    const result = await worker.fetch(
      new Request(`http://${requestHost}${req.url}`, init),
      { DB },
      {},
    );
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch (e) {
    console.error(e);
    res.writeHead(500);
    res.end("Server error");
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log(`Local: http://127.0.0.1:${port} (process ${process.pid})`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      fs.unwatchFile(workerPath);
      database.close();
      process.exit(0);
    }),
  );
