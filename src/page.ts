import type { Medicine } from "@oushodh/sdk";
import type { Line, Prescription } from "./db.ts";

const esc = (v: unknown) =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const NO_KEY =
  `<p class="notice">Set <code>OUSHODH_API_KEY</code> in <code>.env</code>, then start again. Get a free key: ` +
  `<a href="https://app.oushodh.dev/keys">https://app.oushodh.dev/keys</a></p>`;

/** "2026-12-27T08:05:00Z" becomes "27 Dec, 2026, 14:05", in Dhaka time. */
export function dateText(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("day")} ${get("month")}, ${get("year")}, ${get("hour")}:${get("minute")}`;
}

export const page = (title: string, body: string, hasKey: boolean) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="top"><a href="/">Prescriptions</a></header>
<main>
${hasKey ? "" : NO_KEY}
<h1>${esc(title)}</h1>
${body}
</main>
<footer>Not medical advice: the data describes medicines. The prescriber decides.</footer>
</body>
</html>`;

export function writePage(recent: Prescription[]): string {
  const rows = recent.map(
    (p) => `<li><a href="/prescriptions/${p.id}">${esc(p.patient_ref)}</a><span>No. ${p.id}</span><span class="quiet">${dateText(p.created_at)}</span></li>`,
  );
  return `<div class="field">
<label for="ref">Patient reference</label>
<input id="ref" maxlength="80" autocomplete="off" aria-describedby="ref-help">
<p class="quiet" id="ref-help">A case number, not a name or a phone number.</p>
</div>
<div class="field" id="search" data-medicine-search>
<label for="medicine">Add a medicine</label>
<input id="medicine" role="combobox" aria-expanded="false" aria-controls="medicine-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" maxlength="100">
<input type="hidden">
<ul class="options" id="medicine-list" role="listbox" aria-label="Medicines" hidden></ul>
<p class="quiet" role="status"></p>
</div>
<div id="lines"></div>
<button type="button" id="save">Save prescription</button>
<p class="error" id="error" role="alert"></p>
<h2>Saved prescriptions</h2>
<ul class="rows">${rows.join("")}</ul>
<script type="module" src="/medicine-search.js"></script>
<script type="module" src="/prescription.js"></script>`;
}

/** A field with no value is left out, never shown as 0. */
const fact = (name: string, value: unknown) => (value ? `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>` : "");

/** The saved words, then what the API says about each medicine now. A medicine it cannot give is null. */
export function readPage(p: Prescription & { lines: Line[] }, medicines: (Medicine | null)[]): string {
  const lines = p.lines.map((l, i) => {
    const m = medicines[i];
    return `<section class="line"><h3>${esc(l.product_name)}</h3><dl class="facts">${fact("Dose", l.dose)}${fact("Directions", l.directions)}
${fact("Generic name", m?.generic_name)}${fact("Strength", m?.strength)}${fact("Dosage form", m?.dosage_form)}${fact("Manufacturer", m?.manufacturer?.name)}</dl>
${m ? "" : `<p class="quiet">Medicine details are not available right now.</p>`}</section>`;
  });
  return `<p class="quiet">Patient reference: ${esc(p.patient_ref)}. Saved on ${dateText(p.created_at)} (Dhaka time).</p>${lines.join("")}`;
}
