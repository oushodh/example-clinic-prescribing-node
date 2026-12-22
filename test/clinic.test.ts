import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import type { Api } from "../src/client.ts";
import { openDb } from "../src/db.ts";
import { createApp } from "../src/server.ts";

let failing = false;
const asked: { q: string; limit?: number }[] = [];
const fake = {
  async search(q: string, p?: { limit?: number }) {
    asked.push({ q, limit: p?.limit });
    if (failing) throw new Error("down");
    return { items: [{ uuid: "u1", id: "PH-1", product_name: "Napa 500 mg Tablet", generic_name: "Paracetamol", strength: "500 mg", dosage_form: "Tablet", manufacturer: { id: 1, name: "Beximco" }, price: 1.2 }], total: 1 };
  },
} as unknown as Api;

const server = createApp(openDb(":memory:"), fake, () => {});
let base = "";
before(() => new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ((base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`), ok()))));
after(() => server.close());

const post = (body: unknown) => fetch(`${base}/prescriptions`, { method: "POST", body: JSON.stringify(body) });

test("the page waits 250 ms and the server needs 2 letters, then asks for 10 rows", async () => {
  const page = await (await fetch(base)).text();
  assert.match(page, /setTimeout\(search, 250\)/);
  assert.match(page, /q\.length < 2/);

  assert.equal((await fetch(`${base}/search?q=n`)).status, 400);
  const body = (await (await fetch(`${base}/search?q=napa`)).json()) as { items: Record<string, unknown>[] };
  assert.deepEqual(asked, [{ q: "napa", limit: 10 }]);
  assert.equal(body.items[0]!.uuid, "u1");
  assert.equal(body.items[0]!.manufacturer, "Beximco");
  assert.equal("price" in body.items[0]!, false);
});

test("a search error is a 502 the page can show", async () => {
  failing = true;
  const res = await fetch(`${base}/search?q=napa`);
  failing = false;
  assert.equal(res.status, 502);
});

test("a prescription keeps the uuid, the name as shown and the doctor's words", async () => {
  const res = await post({ patient_ref: "case 12", lines: [{ uuid: "u1", product_name: "Napa 500 mg Tablet", dose: "1 tablet", directions: "Three times a day for 3 days" }] });
  assert.equal(res.status, 201);
  const { id } = (await res.json()) as { id: number };

  const got = (await (await fetch(`${base}/prescriptions/${id}`)).json()) as { patient_ref: string; lines: unknown[] };
  assert.equal(got.patient_ref, "case 12");
  assert.deepEqual(got.lines, [{ uuid: "u1", product_name: "Napa 500 mg Tablet", dose: "1 tablet", directions: "Three times a day for 3 days" }]);
  assert.equal((await fetch(`${base}/prescriptions/999`)).status, 404);
});

test("a prescription without a patient reference, a line, a dose or directions is refused", async () => {
  assert.equal((await post({ lines: [] })).status, 400);
  assert.equal((await post({ patient_ref: "x", lines: [] })).status, 400);
  assert.equal((await post({ patient_ref: "x", lines: [{ uuid: "u1", product_name: "N", dose: "", directions: "d" }] })).status, 400);
});
