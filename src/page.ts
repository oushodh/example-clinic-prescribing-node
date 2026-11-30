// The one page. It talks to this server only (GET /search, POST /prescriptions), never to the API.
export const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Prescription</title>
<style>body{font:16px/1.5 system-ui;max-width:44rem;margin:2rem auto;padding:0 1rem}
input,button{font:inherit;padding:.3rem}li{margin:.4rem 0}button.row{display:block;width:100%;text-align:left}
.line{border:1px solid #ccc;padding:.5rem;margin:.5rem 0}.line input{width:100%;box-sizing:border-box;margin:.2rem 0}</style></head>
<body>
<h1>Prescription</h1>
<p><small>This page only lists medicines. The prescriber decides.</small></p>
<label>Patient reference (no real names or numbers) <input id="ref" maxlength="80"></label>
<h2>Find a medicine</h2>
<input id="q" placeholder="Type 2 or more letters" autocomplete="off">
<p id="msg" role="status"></p>
<ul id="results" style="list-style:none;padding:0"></ul>
<h2>Lines</h2>
<div id="lines"></div>
<button id="save">Save prescription</button>
<p id="saved" role="status"></p>
<script>
const $ = (id) => document.getElementById(id);
const lines = [];
let timer;

$("q").addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(search, 250);
});

async function search() {
  const q = $("q").value.trim();
  $("results").replaceChildren();
  $("msg").textContent = "";
  if (q.length < 2) return;
  try {
    const res = await fetch("/search?q=" + encodeURIComponent(q));
    if (!res.ok) throw new Error();
    const { items } = await res.json();
    if (items.length === 0) $("msg").textContent = "No match.";
    for (const m of items) {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.className = "row";
      b.textContent = m.product_name + (m.generic_name ? " (" + m.generic_name + ")" : "") + (m.manufacturer ? ", " + m.manufacturer : "");
      b.onclick = () => { lines.push({ uuid: m.uuid, product_name: m.product_name, dose: "", directions: "" }); draw(); };
      li.append(b);
      $("results").append(li);
    }
  } catch {
    $("msg").textContent = "Search is unavailable. Try again.";
  }
}

function draw() {
  $("lines").replaceChildren(...lines.map((l, i) => {
    const d = document.createElement("div");
    d.className = "line";
    const t = document.createElement("strong");
    t.textContent = l.product_name;
    const dose = document.createElement("input");
    dose.placeholder = "Dose";
    dose.value = l.dose;
    dose.oninput = () => (l.dose = dose.value);
    const dir = document.createElement("input");
    dir.placeholder = "Directions";
    dir.value = l.directions;
    dir.oninput = () => (l.directions = dir.value);
    const rm = document.createElement("button");
    rm.textContent = "Remove";
    rm.onclick = () => { lines.splice(i, 1); draw(); };
    d.append(t, dose, dir, rm);
    return d;
  }));
}

$("save").onclick = async () => {
  const res = await fetch("/prescriptions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ patient_ref: $("ref").value, lines }),
  });
  const body = await res.json();
  $("saved").textContent = res.ok ? "Saved as prescription " + body.id + "." : body.error;
};
</script>
</body></html>`;
