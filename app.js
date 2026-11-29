if (typeof pdfjsLib !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(console.error);
}

const CORE_SIGNALS = {
  A: { code: "A", chapter: "CH 2", meaning: "DIVERS OR FRIENDLY EOD PERSONNEL DOWN.", suffixes: {} },
  B: { code: "B", chapter: "CH 2", meaning: "WEAPON PRACTICES / FUELING OR TRANSFERRING EXPLOSIVES.", suffixes: {} },
  C: { code: "C", chapter: "CH 2", meaning: "AFFIRMATIVE (YES / PERMISSION GRANTED).", suffixes: {} },
  O: { code: "O", chapter: "CH 2", meaning: "MAN OVERBOARD.", suffixes: {} },
  "5": { code: "5", chapter: "CH 2", meaning: "BREAKDOWN: I have a breakdown or I am not under control.", suffixes: {} },
  TA36: { code: "TA36", chapter: "CH 33", meaning: "Show no light.", suffixes: {} },
  ED18: { code: "ED18", chapter: "CH 18", meaning: "Weigh anchor.", suffixes: { "1": "Weigh second anchor", "2": "Secure anchors" } },
  RS8: {
    code: "RS8", chapter: "CH 31",
    meaning: "Replenish/transfer ____ by ____ at ____ transfer station.",
    suffixes: { "1": "Ammunition", "4": "Diesel oil", "13": "Movies", "14": "Personnel", "31": "FWD", "32": "AMID", "33": "AFT" },
    lists: {
      A: { "1": "Ammunition", "4": "Diesel oil", "13": "Movies", "14": "Personnel" },
      B: { A: "Abeam", P: "Light line", S: "Probe coupling" }
    }
  },
  "EMERG Q": {
    code: "EMERG Q", chapter: "CH 3",
    meaning: "Investigating unclassified ____ contact which might be a submarine.",
    suffixes: { "1": "Visual", "2": "Radar", "3": "Sonobuoy" }
  }
};

const VOL1_REFS = {
  TURN: {
    title: "MTP 1(D) Vol. I — Turn-Together & Tactical Diameters",
    rules: [
      "Reduced Tactical Diameter is used for turns of unspecified amount and emergency turns.",
      "Tactical Diameters: Carrier 2,500 yd (Red: 1,500) | Large ships 1,200 yd (Red: 1,000) | Small ships/Subs 800 yd (Red: 600).",
      "At night or low visibility, turns > 90° should be executed in 2 or more increments."
    ]
  },
  CORPEN: {
    title: "MTP 1(D) Vol. I — Wheeling Limits (Art. 2202–2221)",
    rules: [
      "Max Wheel: Single Column 180° | Line Abreast / Multiple Line 90° | Diamond 30°.",
      "DO NOT wheel in Circular Formations or Line of Bearing."
    ]
  },
  O: {
    title: "MTP 1(D) Vol. I — Man Overboard (Art. 2250–2254)",
    rules: [
      "Sound at least 6 short blasts; drop lifebuoy & marker; hoist Flag OSCAR by day (2 pulsating red lights vertically at night).",
      "In Column: Ship losing man stops engines & holds course. Ships ahead stand on; ships astern haul out (Odd to STBD, Even to PORT)."
    ]
  },
  RS: {
    title: "MTP 1(D) Vol. I — Replenishment at Sea (Art. 3128)",
    rules: [
      "Normal fueling speed: 10–18 kt. Light mail up to 25 kt. Personnel/heavy up to 16 kt.",
      "Ships engaged in RAS (other than VERTREP) have right of way over carriers in flight ops, but give way to MCM units."
    ]
  }
};

let signalsDB = { ...CORE_SIGNALS };
let vol1Index = [];

// IndexedDB Helper
const DB_NAME = "MTP_Offline_DB";
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("store")) db.createObjectStore("store");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveToDB(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("store", "readwrite");
    tx.objectStore("store").put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadFromDB(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("store", "readonly");
    const req = tx.objectStore("store").get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function updateStatusBadge() {
  const sigCount = Object.keys(signalsDB).length;
  const vol1Count = vol1Index.length;
  let txt = `${sigCount} Signals`;
  if (vol1Count > 0) txt += ` • ${vol1Count} Vol. I Articles`;
  document.getElementById("db-status").textContent = `${txt} Offline`;
}

async function init() {
  const savedSignals = await loadFromDB("signals");
  if (savedSignals) signalsDB = { ...CORE_SIGNALS, ...savedSignals };
  const savedVol1 = await loadFromDB("vol1");
  if (savedVol1) vol1Index = savedVol1;

  updateStatusBadge();
  renderFlagChart();
}

function extractLinesFromPage(content) {
  const rows = [];
  for (const item of content.items) {
    const str = item.str;
    if (!str || !str.trim()) continue;
    const x = item.transform[4];
    const y = item.transform[5];
    let row = rows.find((r) => Math.abs(r.y - y) < 4);
    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }
    row.items.push({ x, str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => {
    r.items.sort((a, b) => a.x - b.x);
    return r.items.map((i) => i.str).join(" ").replace(/\s+/g, " ").trim();
  });
}

// UI Tabs
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab, .tab-content").forEach((el) => el.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

document.getElementById("theme-toggle").addEventListener("click", () => {
  document.body.classList.toggle("night-bridge");
});

function runDecode() {
  const val = document.getElementById("signal-input").value.trim();
  if (!val) return;
  const res = parseSignal(val, signalsDB, VOL1_REFS);
  if (!res) return;

  document.getElementById("decode-result").classList.remove("hidden");
  document.getElementById("full-meaning").textContent = res.fullMeaning;

  const bd = document.getElementById("token-breakdown");
  bd.innerHTML = res.breakdown
    .map((b) => `<div class="token-row"><span class="token-code">${b.code}</span> ${b.desc}</div>`)
    .join("");

  const useSub = document.getElementById("use-substitutes").checked;
  const hoistItems = buildHoistSymbols(val, useSub);
  document.getElementById("flag-hoist-container").innerHTML = hoistItems
    .map((it) =>
      it.type === "TACK"
        ? `<div class="hoist-tack">— TACKLINE —</div>`
        : `<div class="hoist-item">${getFlagSVG(it.symbol)}<div><strong>${it.symbol}</strong> — ${it.name}<br><small class="muted">${it.morse}</small></div></div>`
    )
    .join("");

  const refCard = document.getElementById("vol1-ref-card");
  if (res.vol1 && res.vol1.length > 0) {
    refCard.classList.remove("hidden");
    document.getElementById("vol1-ref-title").textContent = res.vol1[0].title;
    document.getElementById("vol1-ref-list").innerHTML = res.vol1[0].rules.map((r) => `<li>${r}</li>`).join("");
  } else {
    refCard.classList.add("hidden");
  }
}

document.getElementById("decode-btn").addEventListener("click", runDecode);
document.getElementById("signal-input").addEventListener("keypress", (e) => { if (e.key === "Enter") runDecode(); });
document.getElementById("use-substitutes").addEventListener("change", runDecode);
document.querySelectorAll(".chip").forEach((c) => {
  c.addEventListener("click", () => {
    document.getElementById("signal-input").value = c.dataset.sig;
    runDecode();
  });
});

// Search both Vol. II Signals & Vol. I Procedures
document.getElementById("search-input").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  const box = document.getElementById("search-results");
  if (q.length < 2) { box.innerHTML = ""; return; }

  const sigMatches = Object.values(signalsDB)
    .filter((s) => s.code.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q))
    .slice(0, 30);

  const vol1Matches = vol1Index
    .filter((a) => a.title.toLowerCase().includes(q) || a.text.toLowerCase().includes(q))
    .slice(0, 15);

  let html = "";
  if (sigMatches.length) {
    html += `<h4 style="color:var(--accent); margin:6px 0;">Vol. II Tactical Signals</h4>`;
    html += sigMatches.map((m) =>
      `<div class="result-item" onclick="selectSignal('${m.code}')"><strong>${m.code}</strong> <small class="muted">(${m.chapter || ""})</small><br>${m.meaning}</div>`
    ).join("");
  }
  if (vol1Matches.length) {
    html += `<h4 style="color:var(--accent); margin:12px 0 6px;">Vol. I Procedures & Doctrine</h4>`;
    html += vol1Matches.map((v) =>
      `<div class="result-item"><strong>${v.title}</strong> <small class="muted">(Page ${v.page})</small><br><small>${v.text.slice(0, 260)}...</small></div>`
    ).join("");
  }

  box.innerHTML = html || `<p class="muted">No matching signals or procedures found.</p>`;
});

window.selectSignal = function (code) {
  document.getElementById("signal-input").value = code;
  document.querySelector('.tab[data-tab="decoder"]').click();
  runDecode();
};

function renderFlagChart() {
  const grid = document.getElementById("all-flags-grid");
  const all = [...Object.keys(PHONETIC), ...SPECIAL_PENNANTS];
  grid.innerHTML = all.map((sym) => {
    const info = PHONETIC[sym] || [sym, "Pennant"];
    return `<div class="flag-card">${getFlagSVG(sym)}<div><strong>${sym}</strong></div><small class="muted">${info[0]}</small></div>`;
  }).join("");
}

// SINGLE BUTTON: Import both Vol. II & Vol. I PDFs
document.getElementById("btn-import-all").addEventListener("click", async () => {
  const fileVol2 = document.getElementById("pdf-vol2").files[0];
  const fileVol1 = document.getElementById("pdf-vol1").files[0];

  if (!fileVol2 && !fileVol1) {
    return alert("Please select at least one PDF (Vol. II and/or Vol. I).");
  }

  const btn = document.getElementById("btn-import-all");
  const pBox = document.getElementById("progress-box");
  const pBar = document.getElementById("import-progress");
  const pText = document.getElementById("progress-text");

  btn.disabled = true;
  pBox.classList.remove("hidden");
  pBar.value = 0;

  let summary = [];

  // 1. Process Volume II (Signals)
  if (fileVol2) {
    pText.textContent = "Loading Vol. II PDF...";
    const buffer = await fileVol2.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const total = pdf.numPages;
    const extracted = {};

    const sigRegex = /^([A-Z]{2}\s?\d{1,3}|[1-4679][A-Z]|X[A-Z]{2}|EMERG(?:\s+[A-Z0-9])?|(?:FORM|STATION|TURN|CORPEN|SPEED|SCREEN)(?:\s+[A-Z0-9]{1,2})?|[A-Z]\s+(?:FORM|STATION|TURN|CORPEN|SPEED|SCREEN))\*?\s*(?:\.{2,}|—|-|\s)(.+)$/;
    let currentChapter = "VOL II";

    for (let p = 75; p <= total; p++) {
      const pct = fileVol1 ? Math.round(((p - 74) / (total - 74)) * 50) : Math.round(((p - 74) / (total - 74)) * 100);
      pBar.value = Math.min(pct, fileVol1 ? 50 : 99);
      pText.textContent = `Scanning Vol. II (Signals): Page ${p} of ${total}...`;

      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const lines = extractLinesFromPage(content);

      if (lines.slice(0, 5).some((l) => l === "INDEX")) break;

      let currentCode = null;
      for (const line of lines) {
        if (!line || line === "NATO-UNCLASSIFIED" || line.startsWith("MTP 1(D)") || /^(ORIGINAL|CHANGE \d+)$/.test(line)) continue;
        if (/^CHAPTER\s+\d+/.test(line)) { currentChapter = line; currentCode = null; continue; }

        const m = line.match(sigRegex);
        if (m && m[2].replace(/[\.\s]/g, "").length > 2) {
          currentCode = m[1].replace(/^([A-Z]{2})\s+(\d+)/, "$1$2").trim();
          extracted[currentCode] = {
            code: currentCode,
            chapter: currentChapter,
            page: p,
            meaning: m[2].replace(/^[\.\s]+/, "").trim(),
            suffixes: {},
            lists: { A: {}, B: {} }
          };
        } else if (currentCode) {
          const smNum = line.match(/^(\d{1,2})\.\s+(.+)$/);
          const smLet = line.match(/^([A-Z])\.\s+(.+)$/);
          if (smNum) {
            extracted[currentCode].suffixes[smNum[1]] = smNum[2].trim();
            extracted[currentCode].lists.A[smNum[1]] = smNum[2].trim();
          } else if (smLet) {
            extracted[currentCode].suffixes[smLet[1]] = smLet[2].trim();
            extracted[currentCode].lists.B[smLet[1]] = smLet[2].trim();
          } else if (Object.keys(extracted[currentCode].suffixes).length === 0 && !line.startsWith("Example")) {
            extracted[currentCode].meaning += " " + line;
          }
        }
      }
    }

    signalsDB = { ...CORE_SIGNALS, ...extracted };
    await saveToDB("signals", signalsDB);
    summary.push(`${Object.keys(signalsDB).length} Vol. II Signals`);
  }

  // 2. Process Volume I (Procedures)
  if (fileVol1) {
    pText.textContent = "Loading Vol. I PDF...";
    const buffer = await fileVol1.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const total = pdf.numPages;
    const articles = [];
    let currentArt = null;

    for (let p = 45; p <= total; p++) {
      const base = fileVol2 ? 50 : 0;
      const span = fileVol2 ? 50 : 100;
      pBar.value = Math.min(base + Math.round(((p - 44) / (total - 44)) * span), 99);
      pText.textContent = `Scanning Vol. I (Procedures): Page ${p} of ${total}...`;

      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const lines = extractLinesFromPage(content);

      if (lines.slice(0, 5).some((l) => l === "INDEX")) break;

      for (const line of lines) {
        if (!line || line.startsWith("MTP 1(D)") || /^(ORIGINAL|CHANGE \d+|NOT RELEASABLE)$/.test(line)) continue;
        // Match Vol. I Article headers like "2250 MAN OVERBOARD" or "1430 GENERAL DEGREES OF READINESS"
        const am = line.match(/^(\d{4,5})\s+([A-Z][A-Z0-9\s,\-\/()]{3,})$/);
        if (am && !line.includes("SPARE") && !line.includes("NOT RELEASABLE")) {
          if (currentArt && currentArt.text.length > 20) articles.push(currentArt);
          currentArt = { page: p, title: `${am[1]} ${am[2].trim()}`, text: "" };
        } else if (currentArt && currentArt.text.length < 1200) {
          currentArt.text += " " + line;
        }
      }
    }
    if (currentArt && currentArt.text.length > 20) articles.push(currentArt);

    vol1Index = articles;
    await saveToDB("vol1", vol1Index);
    summary.push(`${vol1Index.length} Vol. I Articles`);
  }

  pBar.value = 100;
  updateStatusBadge();
  pText.textContent = `Done! Saved offline: ${summary.join(" & ")}.`;
  btn.disabled = false;
});

document.getElementById("btn-clear-db").addEventListener("click", async () => {
  await saveToDB("signals", null);
  await saveToDB("vol1", null);
  signalsDB = { ...CORE_SIGNALS };
  vol1Index = [];
  updateStatusBadge();
  alert("Offline database cleared.");
});

init();
