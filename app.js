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

async function init() {
  const savedSignals = await loadFromDB("signals");
  if (savedSignals) {
    signalsDB = { ...CORE_SIGNALS, ...savedSignals };
    document.getElementById("db-status").textContent = `${Object.keys(signalsDB).length} Signals Offline`;
  }
  renderFlagChart();
}

// Reconstruct proper visual lines from PDF.js items using Y/X coordinates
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

document.getElementById("search-input").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  const box = document.getElementById("search-results");
  if (q.length < 2) { box.innerHTML = ""; return; }

  const matches = Object.values(signalsDB)
    .filter((s) => s.code.toLowerCase().includes(q) || s.meaning.toLowerCase().includes(q))
    .slice(0, 40);

  box.innerHTML = matches.length
    ? matches.map((m) => `<div class="result-item" onclick="selectSignal('${m.code}')"><strong>${m.code}</strong> <small class="muted">(${m.chapter || ""})</small><br>${m.meaning}</div>`).join("")
    : `<p class="muted">No matching signals found.</p>`;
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

// Improved Client-Side PDF.js Extractor
document.getElementById("btn-import-vol2").addEventListener("click", async () => {
  const file = document.getElementById("pdf-vol2").files[0];
  if (!file) return alert("Please select MTP 1(D) Vol. II PDF first.");

  const pBox = document.getElementById("progress-box");
  const pBar = document.getElementById("import-progress");
  const pText = document.getElementById("progress-text");
  pBox.classList.remove("hidden");

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const total = pdf.numPages;
  const extracted = {};

  const sigRegex = /^([A-Z]{2}\s?\d{1,3}|[1-4679][A-Z]|X[A-Z]{2}|EMERG(?:\s+[A-Z0-9])?|(?:FORM|STATION|TURN|CORPEN|SPEED|SCREEN)(?:\s+[A-Z0-9]{1,2})?|[A-Z]\s+(?:FORM|STATION|TURN|CORPEN|SPEED|SCREEN))\*?\s*(?:\.{2,}|—|-|\s)(.+)$/;

  let currentChapter = "VOL II";
  for (let p = 75; p <= total; p++) {
    pBar.value = Math.round((p / total) * 100);
    pText.textContent = `Scanning Vol. II: Page ${p} of ${total}...`;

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
  document.getElementById("db-status").textContent = `${Object.keys(signalsDB).length} Signals Offline`;
  pText.textContent = `Done! Saved ${Object.keys(signalsDB).length} signals to offline device storage.`;
});

document.getElementById("btn-clear-db").addEventListener("click", async () => {
  await saveToDB("signals", null);
  signalsDB = { ...CORE_SIGNALS };
  document.getElementById("db-status").textContent = "Core Signals Loaded";
  alert("Offline database cleared.");
});

init();
