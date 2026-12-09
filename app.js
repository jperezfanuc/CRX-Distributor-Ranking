/* CRX Distributor Rankings – static app (no build step). */
const METRICS = [
  { key: "unitsSold", label: "Units Sold", weight: 30,
    desc: "Total CRX robots the distributor has sold (booked orders) in the period. This is the clearest measure of real sales output, so it gets the largest default weight." },
  { key: "attainment", label: "Target Attainment", weight: 20,
    desc: "Units sold as a percentage of the distributor's unit target. It compares distributors fairly regardless of size. Capped at 150% so one overachiever can't skew the scale." },
  { key: "pipelineUnits", label: "Pipeline Units", weight: 15,
    desc: "Total robot units in open, qualified opportunities. It shows future sales potential and whether the distributor is building demand, not just closing what's already there." },
  { key: "leads", label: "Lead Volume", weight: 10,
    desc: "Number of CRX leads received or generated in the period. It shows market reach and how active the distributor is in its territory." },
  { key: "followUpPct", label: "Lead Follow-up %", weight: 10,
    desc: "Share of leads contacted and dispositioned within the program's follow-up window. It rewards responsiveness, so leads don't go cold." },
  { key: "siteVisits", label: "Site Visits / Audits", weight: 10,
    desc: "Number of customer plant visits, application audits, and demos completed. This is the leading field activity that turns interest into qualified opportunities." },
  { key: "certifiedTechs", label: "Certified Techs", weight: 5,
    desc: "Number of staff with current CRX/FANUC training certification. It reflects the distributor's ability to support application, installation, and service." },
];
const TIERS = [ [80,"Platinum"], [60,"Gold"], [40,"Silver"], [0,"Developing"] ];
const CSV_FIELDS = ["id","name","region","hq","leads","followUpPct","unitsSold","unitsTarget","openOpps","pipelineUnits","siteVisits","certifiedTechs","prevRank"];
const IMPORT_KEY = "crxImportedData";   // browser storage key for the last imported CSV

const state = {
  raw: [], ranked: [], period: "",
  weights: Object.fromEntries(METRICS.map(m => [m.key, m.weight])),
  sort: { key: "rank", dir: 1 },
  filter: { q: "", region: "", tier: "" },
};
const $ = s => document.querySelector(s);
const fmt = n => Number(n).toLocaleString();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

/* ---------- Load ---------- */
async function init() {
  const saved = localStorage.getItem("crxWeights");
  if (saved) Object.assign(state.weights, JSON.parse(saved));
  addClearButton();
  buildWeightControls();
  bindEvents();

  // 1) Use the last imported CSV if one is saved in this browser
  const imported = loadImported();
  if (imported) {
    setData(imported.rows, imported.period);
    return;
  }
  // 2) Otherwise fall back to the default data file
  await loadDefaultData();
}

async function loadDefaultData() {
  try {
    const res = await fetch("data/distributors.json", { cache: "no-store" });
    const json = await res.json();
    setData(json.distributors, json.period);
  } catch (e) {
    alert("Could not load data/distributors.json. Use Import CSV instead.");
  }
}

function saveImported(rows, fileName) {
  const stamp = new Date().toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const payload = { rows, period: `Imported: ${fileName} · ${stamp}` };
  try {
    localStorage.setItem(IMPORT_KEY, JSON.stringify(payload));
  } catch (e) {
    alert("The CSV loaded, but it is too large to save for the next refresh.");
  }
  return payload;
}

function loadImported() {
  try {
    const p = JSON.parse(localStorage.getItem(IMPORT_KEY));
    return p && Array.isArray(p.rows) && p.rows.length ? p : null;
  } catch (e) { return null; }
}

function addClearButton() {
  const btn = document.createElement("button");
  btn.className = "btn btn-ghost";
  btn.id = "clearImportBtn";
  btn.textContent = "Default Data";
  btn.title = "Forget the last imported CSV and reload the default data file";
  btn.hidden = !loadImported();
  $(".top-actions").insertBefore(btn, $("#printBtn"));
  btn.onclick = async () => {
    if (!confirm("Remove the saved CSV and go back to the default data?")) return;
    localStorage.removeItem(IMPORT_KEY);
    btn.hidden = true;
    await loadDefaultData();
  };
}

function setData(rows, period = "") {
  state.raw = rows.map(r => {
    const o = { ...r };
    ["leads","followUpPct","unitsSold","unitsTarget","openOpps","pipelineUnits","siteVisits","certifiedTechs","prevRank"]
      .forEach(k => o[k] = Number(o[k]) || 0);
    o.attainment = o.unitsTarget ? Math.min(150, (o.unitsSold / o.unitsTarget) * 100) : 0;
    return o;
  });
  state.period = period || state.period;
  $("#periodLabel").textContent = state.period || "Current period";
  const regions = [...new Set(state.raw.map(r => r.region).filter(Boolean))].sort();
  $("#regionFilter").innerHTML = `<option value="">All regions</option>` +
    regions.map(r => `<option>${esc(r)}</option>`).join("");
  state.filter.region = "";
  compute();
}

/* ---------- Scoring ---------- */
function compute() {
  const totalW = Object.values(state.weights).reduce((a, b) => a + b, 0) || 1;
  $("#weightTotal").textContent = totalW;
  if (!state.raw.length) return;
  const ranges = {};
  METRICS.forEach(m => {
    const vals = state.raw.map(r => r[m.key]);
    ranges[m.key] = [Math.min(...vals), Math.max(...vals)];
  });
  state.ranked = state.raw.map(r => {
    const parts = {};
    let score = 0;
    METRICS.forEach(m => {
      const [lo, hi] = ranges[m.key];
      const norm = hi === lo ? 100 : ((r[m.key] - lo) / (hi - lo)) * 100;
      const contrib = norm * (state.weights[m.key] / totalW);
      parts[m.key] = { norm, contrib };
      score += contrib;
    });
    return { ...r, score: Math.round(score * 10) / 10, parts };
  }).sort((a, b) => b.score - a.score)
    .map((r, i) => ({ ...r, rank: i + 1, tier: TIERS.find(([t]) => r.score >= t)[1] }));
  render();
}

/* ---------- Render ---------- */
function render() { renderKpis(); renderPodium(); renderTable(); }

function renderKpis() {
  const d = state.ranked;
  const units = d.reduce((a, r) => a + r.unitsSold, 0);
  const target = d.reduce((a, r) => a + r.unitsTarget, 0);
  const pipe = d.reduce((a, r) => a + r.pipelineUnits, 0);
  const kpis = [
    [d.length, "Distributors"],
    [fmt(units), "Units Sold"],
    [target ? Math.round(units / target * 100) + "%" : "—", "Channel Attainment"],
    [fmt(pipe), "Pipeline Units"],
  ];
  $("#kpis").innerHTML = kpis.map(([v, l]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("");
}

function renderPodium() {
  const top = state.ranked.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  $("#podium").innerHTML = order.map(r => `
    <div class="pod ${r.rank === 1 ? "first" : ""}" data-id="${esc(r.id)}">
      <span class="place">${r.rank}</span>
      <h3>${esc(r.name)}</h3>
      <div class="meta">${esc(r.hq)} · ${esc(r.region)}</div>
      <div class="score">${r.score.toFixed(1)} <small>/ 100</small></div>
      <div class="meta">${r.unitsSold} units · ${Math.round(r.attainment)}% of target</div>
    </div>`).join("");
}

function moveBadge(r) {
  if (!r.prevRank) return "";
  const d = r.prevRank - r.rank;
  if (d > 0) return `<span class="move up">▲${d}</span>`;
  if (d < 0) return `<span class="move down">▼${-d}</span>`;
  return `<span class="move flat">–</span>`;
}

function renderTable() {
  const { q, region, tier } = state.filter;
  let rows = state.ranked.filter(r =>
    (!q || `${r.name} ${r.hq}`.toLowerCase().includes(q)) &&
    (!region || r.region === region) &&
    (!tier || r.tier === tier));
  const { key, dir } = state.sort;
  rows.sort((a, b) => (typeof a[key] === "string" ? a[key].localeCompare(b[key]) : a[key] - b[key]) * dir);

  document.querySelectorAll("thead th").forEach(th => th.classList.toggle("sorted", th.dataset.sort === key));
  $("#rankTable tbody").innerHTML = rows.map(r => `
    <tr data-id="${esc(r.id)}">
      <td><span class="rank"><span class="badge">${r.rank}</span>${moveBadge(r)}</span></td>
      <td><span class="name">${esc(r.name)}</span><span class="sub">${esc(r.hq)}</span></td>
      <td>${esc(r.region)}</td>
      <td><span class="bar"><span class="${r.rank <= 3 ? "y" : ""}" style="width:${r.score}%"></span></span><strong>${r.score.toFixed(1)}</strong></td>
      <td><span class="tier ${r.tier}">${r.tier}</span></td>
      <td class="num">${fmt(r.unitsSold)}</td>
      <td class="num"><span class="att ${r.attainment >= 100 ? "good" : r.attainment < 70 ? "bad" : ""}">${Math.round(r.attainment)}%</span></td>
      <td class="num">${fmt(r.pipelineUnits)}</td>
      <td class="num">${fmt(r.leads)}</td>
      <td class="num">${fmt(r.siteVisits)}</td>
    </tr>`).join("");
  $("#rowCount").textContent = `Showing ${rows.length} of ${state.ranked.length} distributors`;
}

function buildWeightControls() {
  $("#weightControls").innerHTML = METRICS.map(m => `
    <div class="weight">
      <label for="w-${m.key}">
        <span class="wlabel" tabindex="0" aria-describedby="tip-${m.key}">
          ${m.label}<span class="info" aria-hidden="true">i</span>
          <span class="tip" role="tooltip" id="tip-${m.key}">${m.desc}</span>
        </span>
        <span id="wv-${m.key}">${state.weights[m.key]}</span>
      </label>
      <input type="range" id="w-${m.key}" data-key="${m.key}" min="0" max="50" step="1" value="${state.weights[m.key]}" />
    </div>`).join("");
}

function openDetail(id) {
  const r = state.ranked.find(x => x.id === id);
  if (!r) return;
  const stats = [
    [r.unitsSold + " / " + r.unitsTarget, "Units Sold / Target"],
    [Math.round(r.attainment) + "%", "Attainment"],
    [r.openOpps, "Open Opportunities"],
    [r.pipelineUnits, "Pipeline Units"],
    [r.leads, "Leads Received"],
    [r.followUpPct + "%", "Lead Follow-up"],
    [r.siteVisits, "Site Visits / Audits"],
    [r.certifiedTechs, "Certified Techs"],
  ];
  $("#modalBody").innerHTML = `
    <p class="eyebrow" style="color:#8a6d00">Rank #${r.rank} · <span class="tier ${r.tier}">${r.tier}</span></p>
    <h3>${esc(r.name)}</h3>
    <p class="meta" style="color:#6b6b6b">${esc(r.hq)} · ${esc(r.region)} · Score ${r.score.toFixed(1)}</p>
    <div class="mgrid">${stats.map(([v, l]) => `<div class="mstat"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("")}</div>
    <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:1px;border-left:4px solid var(--yellow);padding-left:8px">Score Contribution</h2>
    <div class="contrib">${METRICS.map(m => `
      <div class="contrib-row"><span title="${esc(m.desc)}">${m.label}</span>
        <span class="bar"><span class="y" style="width:${r.parts[m.key].norm}%"></span></span>
        <strong>+${r.parts[m.key].contrib.toFixed(1)}</strong></div>`).join("")}
    </div>
    <p class="note">Bar = normalized metric (0–100 vs. peers). Points = normalized value × weight.</p>`;
  $("#modal").hidden = false;
}

/* ---------- CSV ---------- */
function parseCSV(text) {
  text = text.replace(/^\uFEFF/, "");   // strip Excel BOM
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i+1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i+1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(x => x.trim() !== ""));
  if (!head) return [];
  const keys = head.map(h => h.trim());
  return body.map((r, i) => {
    const o = Object.fromEntries(keys.map((k, j) => [k, (r[j] ?? "").trim()]));
    o.id = o.id || "R" + (i + 1);
    return o;
  });
}

function exportCSV() {
  const cols = ["rank", "score", "tier", ...CSV_FIELDS, "attainment"];
  const line = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = [cols.join(","), ...state.ranked.map(r => cols.map(c => line(c === "attainment" ? Math.round(r[c]) : r[c])).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "crx-distributor-rankings.csv";
  a.click();
}

/* ---------- Events ---------- */
function bindEvents() {
  $("#weightControls").addEventListener("input", e => {
    if (!e.target.dataset.key) return;
    state.weights[e.target.dataset.key] = Number(e.target.value);
    $("#wv-" + e.target.dataset.key).textContent = e.target.value;
    localStorage.setItem("crxWeights", JSON.stringify(state.weights));
    compute();
  });
  $("#resetWeights").onclick = () => {
    METRICS.forEach(m => state.weights[m.key] = m.weight);
    localStorage.removeItem("crxWeights");
    buildWeightControls(); compute();
  };
  $("#search").oninput = e => { state.filter.q = e.target.value.toLowerCase(); renderTable(); };
  $("#regionFilter").onchange = e => { state.filter.region = e.target.value; renderTable(); };
  $("#tierFilter").onchange = e => { state.filter.tier = e.target.value; renderTable(); };
  document.querySelector("thead").onclick = e => {
    const k = e.target.closest("th")?.dataset.sort; if (!k) return;
    state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : (k === "rank" || k === "name" || k === "region" ? 1 : -1) };
    renderTable();
  };
  $("#rankTable tbody").onclick = e => { const tr = e.target.closest("tr"); if (tr) openDetail(tr.dataset.id); };
  $("#podium").onclick = e => { const p = e.target.closest(".pod"); if (p) openDetail(p.dataset.id); };
  $("#modalClose").onclick = () => $("#modal").hidden = true;
  $("#modal").onclick = e => { if (e.target.id === "modal") $("#modal").hidden = true; };
  document.addEventListener("keydown", e => { if (e.key === "Escape") $("#modal").hidden = true; });
  $("#exportBtn").onclick = exportCSV;
  $("#printBtn").onclick = () => window.print();
  $("#csvInput").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const rows = parseCSV(await f.text());
    if (!rows.length || !("name" in rows[0])) return alert("CSV needs a header row including: " + CSV_FIELDS.join(", "));
    const saved = saveImported(rows, f.name);       // remember for next refresh
    setData(saved.rows, saved.period);
    $("#clearImportBtn").hidden = false;
    e.target.value = "";
  };
}

init();
