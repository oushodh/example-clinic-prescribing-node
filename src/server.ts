import { createServer, type Server, type ServerResponse } from "node:http";
import type { Medicine } from "@oushodh/sdk";
import type { Api } from "./client.ts";
import { addPrescription, type Db, findPrescription, type Line, listPrescriptions, type Prescription, saveUuid } from "./db.ts";
import { FILES, readBody, sameSite, send, sendHtml, sendJson } from "./http.ts";
import { page, readPage, writePage } from "./page.ts";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_LINES = 30;
const LOOKUP_SIZE = 10;

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() !== "" && v.length <= max ? v.trim() : null);

/** api is null when there is no key. */
export function createApp(db: Db, api: Api | null, log: (line: string) => void = console.error): Server {
  const show = (res: ServerResponse, status: number, title: string, body: string) =>
    sendHtml(res, status, page(title, body, api !== null));

  async function search(q: string, res: ServerResponse) {
    if (q.length < 3 || q.length > 100) return sendJson(res, 400, { error: "Type 3 to 100 letters." });
    if (!api) return sendJson(res, 503, { error: "Search needs an API key. Set OUSHODH_API_KEY in .env, then start again." });
    try {
      const { items } = await api.search(q, { limit: 10 });
      // Rows are answered, not stored. Each row is one brand in one strength and form.
      return sendJson(res, 200, {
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
      return sendJson(res, 502, { error: "Search is not available right now. Try again in a minute." });
    }
  }

  function save(body: unknown, res: ServerResponse) {
    const b = body as { patient_ref?: unknown; lines?: unknown } | null;
    const ref = text(b?.patient_ref, 80);
    if (!ref) return sendJson(res, 400, { error: "Write a patient reference." });
    if (!Array.isArray(b?.lines) || b.lines.length === 0) return sendJson(res, 400, { error: "Add at least one medicine." });
    if (b.lines.length > MAX_LINES) return sendJson(res, 400, { error: `A prescription has at most ${MAX_LINES} medicines.` });

    const lines: Line[] = [];
    for (const l of b.lines as (Record<string, unknown> | null)[]) {
      const [uuid, product_name, dose, directions] = [text(l?.uuid, 36), text(l?.product_name, 200), text(l?.dose, 200), text(l?.directions, 400)];
      if (!uuid || !UUID.test(uuid) || !product_name || !dose || !directions) {
        return sendJson(res, 400, { error: "Each medicine needs a dose and directions." });
      }
      lines.push({ uuid, product_name, dose, directions });
    }
    return sendJson(res, 201, { id: addPrescription(db, ref, lines) });
  }

  /** Reads the medicines again each time, 10 a call. A medicine that the API cannot give is null. */
  async function readMedicines(p: Prescription & { lines: Line[] }): Promise<(Medicine | null)[]> {
    const refs = p.lines.map((l) => l.uuid);
    const found: (Medicine | null)[] = refs.map(() => null);
    if (!api) return found;
    try {
      for (let i = 0; i < refs.length; i += LOOKUP_SIZE) {
        const { items } = await api.lookupMedicines(refs.slice(i, i + LOOKUP_SIZE));
        items.forEach(({ ref, medicine }, n) => {
          found[i + n] = medicine;
          // Two records were merged: the old uuid still works, but the returned one is the one to keep.
          if (medicine && medicine.uuid !== ref) saveUuid(db, p.id, ref, medicine.uuid);
        });
      }
    } catch (error) {
      log(`details for prescription ${p.id} unavailable: ${error}`);
    }
    return found;
  }

  return createServer(async (req, res) => {
    try {
      const { pathname, searchParams } = new URL(req.url ?? "/", "http://localhost");

      if (req.method === "POST" && pathname === "/prescriptions") {
        if (!sameSite(req)) return sendJson(res, 403, { error: "This request came from another site." });
        return save(JSON.parse((await readBody(req)) || "null"), res);
      }
      if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });

      const file = FILES[pathname];
      if (file) return send(res, 200, file.type, file.body);
      if (pathname === "/") return show(res, 200, "Write a prescription", writePage(listPrescriptions(db)));
      if (pathname === "/search") return await search((searchParams.get("q") ?? "").trim(), res);

      const id = /^\/prescriptions\/(\d{1,15})$/.exec(pathname)?.[1];
      const prescription = id ? findPrescription(db, Number(id)) : null;
      // A browser gets a page; a program gets JSON.
      const wantsPage = req.headers.accept?.includes("text/html");
      if (!prescription) return wantsPage ? show(res, 404, "Page not found", "") : sendJson(res, 404, { error: "Not found" });
      if (!wantsPage) return sendJson(res, 200, prescription);
      return show(res, 200, `Prescription ${prescription.id}`, readPage(prescription, await readMedicines(prescription)));
    } catch (error) {
      log(`request failed: ${error}`);
      return error instanceof SyntaxError
        ? sendJson(res, 400, { error: "This request could not be read." })
        : sendJson(res, 500, { error: "The server could not do this. Try again." });
    }
  });
}
