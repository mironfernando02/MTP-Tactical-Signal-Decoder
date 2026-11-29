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

// Instant JSON Database Import
document.getElementById("btn-import-json").addEventListener("click", async () => {
  const file = document.getElementById("json-file").files[0];
  if (!file) return alert("Please select mtp_database.json first.");

  const statusEl = document.getElementById("import-status");
  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (data.signals) {
      signalsDB = { ...CORE_SIGNALS, ...data.signals };
      await saveToDB("signals", signalsDB);
    }
    if (data.vol1) {
      vol1Index = data.vol1;
      await saveToDB("vol1", vol1Index);
    }

    updateStatusBadge();
    statusEl.textContent = `Success! Loaded ${Object.keys(signalsDB).length} signals & ${vol1Index.length} Vol. I articles offline.`;
  } catch (err) {
    statusEl.textContent = "Error: Invalid JSON file.";
  }
});

document.getElementById("btn-clear-db").addEventListener("click", async () => {
  await saveToDB("signals", null);
  await saveToDB("vol1", null);
  signalsDB = { ...CORE_SIGNALS };
  vol1Index = [];
  updateStatusBadge();
  document.getElementById("import-status").textContent = "Offline database cleared.";
});

init();
