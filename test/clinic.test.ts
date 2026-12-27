import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import type { Api } from "../src/client.ts";
import { findPrescription, openDb, seed } from "../src/db.ts";
import { dateText } from "../src/page.ts";
import { createApp } from "../src/server.ts";

const NAPA = "01a1ba6f-f4d6-7143-ac84-9376f520eef8";
const ACE = "01a1ba6f-f258-7524-8967-572db5b736fc";
const napa = {
  uuid: NAPA, product_name: "Napa 500 mg Tablet", generic_name: "Para<b>cetamol</b>", strength: "500 mg", dosage_form: null as string | null,
  manufacturer: { id: 1, name: "Beximco" }, price: 1.2,
};

let failing = false;
let returned = NAPA;
let calls: unknown[] = [];
const answer = <T>(call: unknown, value: T): T => {
  calls.push(call);
  if (failing) throw new Error("down");
  return value;
};
const fake = {
  search: async (q: string, p: unknown) => answer(["search", q, p], { items: [napa], total: 1 }),
  lookupMedicines: async (refs: string[]) =>
    answer(["lookup", refs.length], { items: refs.map((ref) => ({ ref, medicine: ref === NAPA ? { ...napa, uuid: returned } : null })) }),
} as unknown as Api;

const db = openDb(":memory:");
seed(db);
const servers = [createApp(db, fake, () => {}), createApp(db, null, () => {})];
let [base, noKey] = ["", ""];
before(async () => {
  [base, noKey] = (await Promise.all(
    servers.map((s) => new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)))),
  )) as [string, string];
});
after(() => servers.forEach((s) => s.close()));
beforeEach(() => {
  failing = false;
  returned = NAPA;
  calls = [];
});

const read = async (path: string, from = base) => (await fetch(from + path, { headers: { accept: "text/html" } })).text();
const post = (body: unknown, origin = base) => fetch(`${base}/prescriptions`, { method: "POST", body: JSON.stringify(body), headers: { origin } });
const line = { uuid: NAPA, product_name: "Napa 500 mg Tablet", dose: "as <i>written</i>", directions: "as written" };

test("search needs 3 letters, asks for 10 rows, and answers no price", async () => {
  assert.equal((await fetch(`${base}/search?q=na`)).status, 400);
  const { items } = (await (await fetch(`${base}/search?q=nap`)).json()) as { items: Record<string, unknown>[] };
  assert.deepEqual(calls, [["search", "nap", { limit: 10 }]]);
  assert.equal(items[0]!.uuid, NAPA);
  assert.equal(items[0]!.manufacturer, "Beximco");
  assert.equal("price" in items[0]!, false);
});

test("a search error is a 502 the page can show", async () => {
  failing = true;
  assert.equal((await fetch(`${base}/search?q=nap`)).status, 502);
});

test("a prescription keeps the uuid, the name as shown and the prescriber's words, as JSON for a program", async () => {
  const res = await post({ patient_ref: "case 12", lines: [line] });
  assert.equal(res.status, 201);
  const { id } = (await res.json()) as { id: number };

  const got = (await (await fetch(`${base}/prescriptions/${id}`)).json()) as { patient_ref: string; lines: unknown[] };
  assert.equal(got.patient_ref, "case 12");
  assert.deepEqual(got.lines, [line]);
  assert.equal((await fetch(`${base}/prescriptions/999`)).status, 404);
  assert.deepEqual(calls, []);
});

test("the page of a prescription reads the details live, escapes them and leaves null out", async () => {
  const { id } = (await (await post({ patient_ref: "case <13>", lines: [line] })).json()) as { id: number };
  const html = await read(`/prescriptions/${id}`);
  assert.deepEqual(calls, [["lookup", 1]]);
  assert.match(html, /Para&lt;b&gt;cetamol&lt;\/b&gt;/);
  assert.match(html, /as &lt;i&gt;written&lt;\/i&gt;/);
  assert.match(html, /case &lt;13&gt;/);
  assert.match(html, /<dt>Manufacturer<\/dt><dd>Beximco<\/dd>/);
  assert.doesNotMatch(html, /Dosage form|not available right now/);
});

test("with the API down the page still shows the prescription", async () => {
  failing = true;
  const html = await read("/prescriptions/1");
  assert.match(html, /Napa 500 mg Tablet/);
  assert.match(html, /Medicine details are not available right now\./);
});

test("more than 10 medicines are read 10 a call", async () => {
  const { id } = (await (await post({ patient_ref: "case 14", lines: Array(12).fill(line) })).json()) as { id: number };
  await read(`/prescriptions/${id}`);
  assert.deepEqual(calls, [["lookup", 10], ["lookup", 2]]);
});

test("a merged medicine: the returned uuid is saved, the words stay", async () => {
  returned = ACE;
  await read("/prescriptions/1");
  const saved = findPrescription(db, 1)!.lines[0]!;
  assert.deepEqual([saved.uuid, saved.product_name], [ACE, "Napa 500 mg Tablet"]);
});

test("a prescription with something missing, or from another site, is refused", async () => {
  assert.equal((await post({ lines: [line] })).status, 400);
  assert.equal((await post({ patient_ref: "x", lines: [] })).status, 400);
  assert.equal((await post({ patient_ref: "x", lines: [null] })).status, 400);
  assert.equal((await post({ patient_ref: "x", lines: [{ ...line, dose: "" }] })).status, 400);
  assert.equal((await post({ patient_ref: "x", lines: [{ ...line, uuid: "u1" }] })).status, 400);
  assert.equal((await post({ patient_ref: "x", lines: Array(31).fill(line) })).status, 400);
  assert.equal((await post({ patient_ref: "x", lines: [line] }, "https://elsewhere.test")).status, 403);
  assert.equal((await fetch(`${base}/prescriptions`, { method: "POST", body: "{" })).status, 400);
});

test("without a key the app says what to do and still shows the prescription", async () => {
  const html = await read("/prescriptions/1", noKey);
  assert.match(html, /Set <code>OUSHODH_API_KEY<\/code> in <code>\.env<\/code>, then start again/);
  assert.match(html, /Napa 500 mg Tablet/);
  assert.equal((await fetch(`${noKey}/search?q=napa`)).status, 503);
});

test("dates are shown in Dhaka time", () => {
  assert.equal(dateText("2026-12-27T18:05:00Z"), "28 Dec, 2026, 00:05");
});
