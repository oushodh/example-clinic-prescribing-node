import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Api } from "./client.ts";
import type { Db } from "./db.ts";
import { PAGE } from "./page.ts";

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

async function readJson(req: IncomingMessage): Promise<unknown> {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || "null");
}

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() !== "" && v.length <= max ? v.trim() : null);

export function createApp(db: Db, api: Api, log: (line: string) => void = console.error): Server {
  async function search(q: string, res: ServerResponse) {
    if (q.trim().length < 2) return send(res, 400, { error: "q needs at least 2 characters" });
    try {
      const { items } = await api.search(q, { limit: 10 });
      // Rows are answered, not stored. Each row is one brand in one strength and form.
      return send(res, 200, {
        items: items.map((m) => ({
          uuid: m.uuid,
          product_name: m.product_name,
          generic_name: m.generic_name,
          strength: m.strength,
          dosage_form: m.dosage_form,
          manufacturer: m.manufacturer?.name ?? null,
        })),
      });
    } catch (error) {
      log(`search failed: ${error}`);
      return send(res, 502, { error: "Search is unavailable" });
    }
  }

  function save(body: unknown, res: ServerResponse) {
    const b = body as { patient_ref?: unknown; lines?: Record<string, unknown>[] } | null;
    const ref = text(b?.patient_ref, 80);
    if (!ref) return send(res, 400, { error: "patient_ref is required" });
    if (!Array.isArray(b?.lines) || b.lines.length === 0) return send(res, 400, { error: "add at least one line" });

    const lines = b.lines.map((l) => ({ uuid: text(l.uuid, 64), name: text(l.product_name, 200), dose: text(l.dose, 200), directions: text(l.directions, 400) }));
    if (lines.some((l) => !l.uuid || !l.name || !l.dose || !l.directions)) {
      return send(res, 400, { error: "each line needs a medicine, a dose and directions" });
    }

    db.exec("BEGIN");
    try {
      const { lastInsertRowid } = db.prepare("INSERT INTO prescriptions (patient_ref, created_at) VALUES (?, ?)").run(ref, new Date().toISOString());
      const insert = db.prepare("INSERT INTO prescription_lines (prescription_id, oushodh_uuid, product_name, dose, directions) VALUES (?, ?, ?, ?, ?)");
      for (const l of lines) insert.run(lastInsertRowid, l.uuid!, l.name!, l.dose!, l.directions!);
      db.exec("COMMIT");
      return send(res, 201, { id: Number(lastInsertRowid) });
    } catch (error) {
      db.exec("ROLLBACK");
      log(`save failed: ${error}`);
      return send(res, 500, { error: "Could not save" });
    }
  }

  function get(id: string, res: ServerResponse) {
    const p = db.prepare("SELECT id, patient_ref, created_at FROM prescriptions WHERE id = ?").get(Number(id));
    if (!p) return send(res, 404, { error: "No such prescription" });
    const lines = db
      .prepare("SELECT oushodh_uuid AS uuid, product_name, dose, directions FROM prescription_lines WHERE prescription_id = ? ORDER BY rowid")
      .all(Number(id));
    return send(res, 200, { ...p, lines });
  }

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    try {
      if (req.method === "GET" && url.pathname === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end(PAGE);
      }
      if (req.method === "GET" && url.pathname === "/search") return await search(url.searchParams.get("q") ?? "", res);
      if (req.method === "POST" && url.pathname === "/prescriptions") return save(await readJson(req), res);
      const m = /^\/prescriptions\/(\d+)$/.exec(url.pathname);
      if (req.method === "GET" && m) return get(m[1]!, res);
      return send(res, 404, { error: "Not found" });
    } catch (error) {
      log(`request failed: ${error}`);
      return send(res, error instanceof SyntaxError ? 400 : 500, { error: "Bad request" });
    }
  });
}
