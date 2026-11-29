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
  RE7: { code: "RE7", chapter: "CH 30", meaning: "ASSISTANCE. Require ____ assistance.", suffixes: { "10": "Towing", "6": "Medical", "4": "Fire fighting" } },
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
let signalIndexDB = [];
let acronymsDB = {};
let glossaryDB = {};

function onEl(id, evt, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener(evt, handler);
}

// IndexedDB Helper
const DB_NAME = "MTP_Offline_DB";
function openDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB not supported"));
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
  const badge = document.getElementById("db-status");
  if (badge) badge.textContent = `${txt} Offline`;
}

function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderFlagChart() {
  const grid = document.getElementById("all-flags-grid");
  if (!grid) return;

  const phoneticMap = typeof PHONETIC !== "undefined" ? PHONETIC : {
    A: ["ALFA", ".-"], B: ["BRAVO", "-..."], C: ["CHARLIE", "-.-."], D: ["DELTA", "-.."],
    E: ["ECHO", "."], F: ["FOXTROT", "..-."], G: ["GOLF", "--."], H: ["HOTEL", "...."],
    I: ["INDIA", ".."], J: ["JULIETT", ".---"], K: ["KILO", "-.-"], L: ["LIMA", ".-.."],
    M: ["MIKE", "--"], N: ["NOVEMBER", "-."], O: ["OSCAR", "---"], P: ["PAPA", ".--."],
    Q: ["QUEBEC", "--.-"], R: ["ROMEO", ".-."], S: ["SIERRA", "..."], T: ["TANGO", "-"],
    U: ["UNIFORM", "..-"], V: ["VICTOR", "...-"], W: ["WHISKEY", ".--"], X: ["XRAY", "-..-"],
    Y: ["YANKEE", "-.--"], Z: ["ZULU", "--.."],
    "0": ["ZERO", "-----"], "1": ["ONE", ".----"], "2": ["TWO", "..---"], "3": ["THREE", "...--"],
    "4": ["FOUR", "....-"], "5": ["FIVE", "....."], "6": ["SIX", "-...."], "7": ["SEVEN", "--..."],
    "8": ["EIGHT", "---.."], "9": ["NINE", "----."]
  };
  const pennantsList = typeof SPECIAL_PENNANTS !== "undefined" ? SPECIAL_PENNANTS : [
    "PREP", "INT", "NEGAT", "EMERG", "FORM", "STATION", "TURN", "CORPEN",
    "SPEED", "SCREEN", "PORT", "STBD", "ANS", "DESIG", "CODE", "1ST", "2ND", "3RD", "4TH"
  ];

  const all = [...Object.keys(phoneticMap), ...pennantsList];
  grid.innerHTML = all.map((sym) => {
    const info = phoneticMap[sym] || [sym, "Pennant"];
    const svg = typeof getFlagSVG === "function"
      ? getFlagSVG(sym)
      : `<div style="padding:8px;border:1px solid #888;border-radius:4px;"><strong>${escapeHTML(sym)}</strong></div>`;
    return `<div class="flag-card">${svg}<div><strong>${escapeHTML(sym)}</strong></div><small class="muted">${escapeHTML(info[0])}</small></div>`;
  }).join("");
}

renderFlagChart();
updateStatusBadge();

async function init() {
  try {
    const [savedSignals, savedVol1, savedIdx, savedAcr, savedGlos] = await Promise.all([
      loadFromDB("signals"),
      loadFromDB("vol1"),
      loadFromDB("signal_index"),
      loadFromDB("acronyms"),
      loadFromDB("glossary")
    ]);
    if (savedSignals && typeof savedSignals === "object") {
      signalsDB = { ...CORE_SIGNALS, ...savedSignals };
    }
    if (Array.isArray(savedVol1)) vol1Index = savedVol1;
    if (Array.isArray(savedIdx)) signalIndexDB = savedIdx;
    if (savedAcr && typeof savedAcr === "object") acronymsDB = savedAcr;
    if (savedGlos && typeof savedGlos === "object") glossaryDB = savedGlos;
  } catch (err) {
    console.warn("Offline DB load warning:", err);
  }
  updateStatusBadge();
}

// UI Tabs
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab, .tab-content").forEach((el) => el.classList.remove("active"));
    btn.classList.add("active");
    const target = document.getElementById(`tab-${btn.dataset.tab}`);
    if (target) target.classList.add("active");
    if (btn.dataset.tab === "flags") renderFlagChart();
  });
});

onEl("theme-toggle", "click", () => {
  document.body.classList.toggle("night-bridge");
});

function runDecode() {
  const inputEl = document.getElementById("signal-input");
  if (!inputEl) return;
  const val = inputEl.value.trim();
  if (!val) return;
  const res = parseSignal(val, signalsDB, VOL1_REFS);
  if (!res) return;

  const resBox = document.getElementById("decode-result");
  if (resBox) resBox.classList.remove("hidden");
  const meaningEl = document.getElementById("full-meaning");
  if (meaningEl) meaningEl.textContent = res.fullMeaning;

  const bd = document.getElementById("token-breakdown");
  if (bd) {
    bd.innerHTML = res.breakdown
      .map((b) => `<div class="token-row"><span class="token-code">${escapeHTML(b.code)}</span> ${escapeHTML(b.desc)}</div>`)
      .join("");
  }

  const subEl = document.getElementById("use-substitutes");
  const useSub = subEl ? subEl.checked : false;
  const hoistItems = buildHoistSymbols(val, useSub);
  const hoistBox = document.getElementById("flag-hoist-container");
  if (hoistBox) {
    hoistBox.innerHTML = hoistItems
      .map((it) =>
        it.type === "TACK"
          ? `<div class="hoist-tack">— TACKLINE —</div>`
          : `<div class="hoist-item">${getFlagSVG(it.symbol)}<div><strong>${escapeHTML(it.symbol)}</strong> — ${escapeHTML(it.name)}<br><small class="muted">${escapeHTML(it.morse)}</small></div></div>`
      )
      .join("");
  }

  const refCard = document.getElementById("vol1-ref-card");
  if (refCard) {
    if (res.vol1 && res.vol1.length > 0) {
      refCard.classList.remove("hidden");
      const refTitle = document.getElementById("vol1-ref-title");
      const refList = document.getElementById("vol1-ref-list");
      if (refTitle) refTitle.textContent = res.vol1[0].title;
      if (refList) refList.innerHTML = res.vol1[0].rules.map((r) => `<li>${escapeHTML(r)}</li>`).join("");
    } else {
      refCard.classList.add("hidden");
    }
  }
}

onEl("decode-btn", "click", runDecode);
onEl("signal-input", "keypress", (e) => { if (e.key === "Enter") runDecode(); });
onEl("use-substitutes", "change", runDecode);

document.querySelectorAll(".chip:not(.encode-chip)").forEach((c) => {
  c.addEventListener("click", () => {
    const inp = document.getElementById("signal-input");
    if (inp) inp.value = c.dataset.sig;
    runDecode();
  });
});

// ==========================================
// SMART PLAIN-ENGLISH TO MTP ENCODER ENGINE
// ==========================================
const STOP_WORDS = new Set([
  "i", "we", "you", "me", "my", "our", "the", "a", "an", "to", "for", "of",
  "in", "on", "at", "is", "are", "am", "be", "have", "has", "please", "give", "and", "or"
]);

const SYNONYMS = {
  want: "require", need: "require", needs: "require",
  assistant: "assistance", help: "assistance", support: "assistance",
  tow: "towing", left: "port", right: "stbd", starboard: "stbd",
  broken: "breakdown", mob: "overboard", sub: "submarine",
  plane: "air", aircraft: "air", ship: "surface", boat: "surface",
  stations: "station", position: "station"
};

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function smartEncode(rawQuery) {
  let q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return { smartMatches: [], indexMatches: [], vol1Matches: [], termMatches: [] };

  let prefix = "";
  const govRules = [
    [/^(?:prepare to|get ready to)\s+/i, "PREP "],
    [/^(?:do not|don't|cease|stop)\s+/i, "NEGAT "],
    [/^(?:emergency)\s+/i, "EMERG "],
    [/^(?:request permission to|may i)\s+/i, "BH "],
    [/^(?:my intention is to|i intend to)\s+/i, "BG "],
    [/^(?:unable to|i cannot|cannot)\s+/i, "BU "],
    [/^(?:i am ready to|ready to)\s+/i, "BF "],
    [/^(?:i recommend)\s+/i, "BC "]
  ];
  for (const [regex, code] of govRules) {
    if (regex.test(q)) {
      prefix += code;
      q = q.replace(regex, "").trim();
    }
  }
  if (q.endsWith("?")) {
    prefix = "INT " + prefix;
    q = q.replace(/\?+$/, "").trim();
  }

  const smartMatches = [];

  // 1. Maneuvering: STATION bearing/distance (e.g. "station 160", "take station bearing 160")
  const stationM = q.match(/\bstation\b.*?\b(\d{3})\b(?:.*?\b(\d{1,2})\s*(?:miles?|nm)\b)?/i);
  if (stationM) {
    const brg = stationM[1];
    const dist = stationM[2] ? `-${stationM[2]}` : "";
    const fullCode = `${prefix}STATION ${brg}${dist}`.trim();
    smartMatches.push({
      code: fullCode,
      chapter: "CH 5 (STATIONING)",
      meaning: `Take station on true bearing ${brg}° from Guide or unit indicated${stationM[2] ? `, distance ${stationM[2]} miles` : " at standard distance"}.`,
      score: 110
    });
  }

  // 2. Maneuvering: TURN / CORPEN
  const turnM = q.match(/(?:turn|wheel|corpen).*?\b(port|left|stbd|starboard|right)\b.*?\b(\d{1,3})\b/i);
  if (turnM) {
    const isWheel = /wheel|corpen/i.test(q);
    const cmd = isWheel ? "CORPEN" : "TURN";
    const dir = /port|left/i.test(turnM[1]) ? "PORT" : "STBD";
    const deg = parseInt(turnM[2], 10);
    let degCode = turnM[2];
    if (/course|true/i.test(q) || turnM[2].length === 3) {
      degCode = String(deg).padStart(3, "0");
    } else if (deg >= 10 && deg <= 180) {
      const tens = Math.floor(deg / 10);
      degCode = deg % 10 === 5 ? `${tens} ANS` : `${tens}`;
    }
    const fullCode = `${prefix}${cmd} ${dir} ${degCode}`.trim();
    smartMatches.push({
      code: fullCode,
      chapter: "MANEUVERING",
      meaning: `${isWheel ? "Alter course by wheeling" : "Turn together"} to ${dir} (${deg}°).`,
      score: 105
    });
  }

  // 3. SPEED
  const speedM = q.match(/\b(?:speed|proceed at)\b.*?\b(\d{1,2})(?:\.(\d))?\b/i);
  if (speedM) {
    let spCode = speedM[1];
    if (speedM[2]) spCode += speedM[2] === "5" ? " ANS" : ` ANS ${speedM[2]}`;
    const fullCode = `${prefix}SPEED H ${spCode}`.trim();
    smartMatches.push({
      code: fullCode,
      chapter: "MANEUVERING",
      meaning: `Proceed at speed ${speedM[1]}${speedM[2] ? "." + speedM[2] : ""} knots.`,
      score: 105
    });
  }

  // 4. EN34 Threat Warnings
  if (/\bwarning\b/i.test(q) && /\b(red|yellow|white)\b/i.test(q)) {
    const sevMap = { red: "1", yellow: "2", white: "3" };
    const sevWord = q.match(/\b(red|yellow|white)\b/i)[1].toLowerCase();
    const threatMap = {
      air: "A", surface: "B", submarine: "C", space: "D", shore: "E",
      torpedo: "F", missile: "G", bomb: "H", mine: "I", laser: "J",
      acoustic: "K", electromagnetic: "L", chemical: "M", nuclear: "N", biological: "O"
    };
    let letters = "";
    for (const [word, ch] of Object.entries(threatMap)) {
      if (new RegExp(`\\b${word}\\b`, "i").test(q)) letters += ch;
    }
    const fullCode = `${prefix}EN34-${letters}${sevMap[sevWord]}`.trim();
    smartMatches.push({
      code: fullCode,
      chapter: "THREAT WARNING",
      meaning: `Threat Warning ${sevWord.toUpperCase()} (${letters || "General"}).`,
      score: 105
    });
  }

  // 5. Score all signals + suffixes in signalsDB
  const rawWords = q.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const keywords = rawWords
    .filter((w) => !STOP_WORDS.has(w))
    .map((w) => SYNONYMS[w] || w);

  if (keywords.length > 0) {
    for (const sig of Object.values(signalsDB)) {
      let score = 0;
      const codeLow = sig.code.toLowerCase();
      const meanLow = (sig.meaning || "").toLowerCase();

      if (codeLow === q) score += 80;
      else if (codeLow.includes(q)) score += 25;

      let matchedMainWords = 0;
      for (const kw of keywords) {
        const rx = new RegExp(`\\b${escapeRegex(kw)}`, "i");
        if (rx.test(meanLow) || rx.test(codeLow)) {
          score += 12;
          matchedMainWords++;
        }
      }

      let bestSuffixKey = null;
      let bestSuffixVal = null;
      let bestSuffixScore = 0;

      if (sig.suffixes) {
        for (const [sKey, sVal] of Object.entries(sig.suffixes)) {
          const sLow = String(sVal).toLowerCase();
          let sScore = 0;
          for (const kw of keywords) {
            const rx = new RegExp(`\\b${escapeRegex(kw)}`, "i");
            if (rx.test(sLow)) sScore += 18;
          }
          if (sScore > bestSuffixScore) {
            bestSuffixScore = sScore;
            bestSuffixKey = sKey;
            bestSuffixVal = sVal;
          }
        }
      }

      if (bestSuffixScore > 0) {
        score += bestSuffixScore + (matchedMainWords > 0 ? 15 : 0);
      }

      if (score >= 8) {
        const finalCode = `${prefix}${sig.code}${bestSuffixKey ? "-" + bestSuffixKey : ""}`.trim();
        const displayMeaning = bestSuffixVal
          ? `${sig.meaning} → [${bestSuffixKey}: ${bestSuffixVal}]`
          : sig.meaning;
        smartMatches.push({
          code: finalCode,
          chapter: sig.chapter || "",
          meaning: displayMeaning,
          score
        });
      }
    }
  }

  smartMatches.sort((a, b) => b.score - a.score);

  // 6. Search Official Vol. II Alphabetical Signal Index (3,734 entries)
  const indexMatches = [];
  if (signalIndexDB.length > 0 && keywords.length > 0) {
    for (const item of signalIndexDB) {
      const hay = `${item.keyword} ${item.phrase} ${item.signal}`.toLowerCase();
      let sc = 0;
      for (const kw of keywords) {
        if (hay.includes(kw)) sc += 10;
      }
      if (sc >= 10) indexMatches.push({ ...item, score: sc });
    }
    indexMatches.sort((a, b) => b.score - a.score);
  }

  // 7. Search Vol. I Procedures
  const vol1Matches = vol1Index
    .filter((a) => a.title.toLowerCase().includes(q) || a.text.toLowerCase().includes(q))
    .slice(0, 8);

  // 8. Search Acronyms & Glossary
  const termMatches = [];
  for (const [k, v] of Object.entries(acronymsDB)) {
    if (k.toLowerCase() === q || k.toLowerCase().includes(q) || v.toLowerCase().includes(q)) {
      termMatches.push({ term: k, def: v, type: "Acronym" });
      if (termMatches.length >= 6) break;
    }
  }
  for (const [k, v] of Object.entries(glossaryDB)) {
    if (k.toLowerCase().includes(q)) {
      termMatches.push({ term: k, def: v, type: "Glossary" });
      if (termMatches.length >= 10) break;
    }
  }

  return {
    smartMatches: smartMatches.slice(0, 15),
    indexMatches: indexMatches.slice(0, 10),
    vol1Matches,
    termMatches
  };
}

function runEncodeSearch() {
  const inputEl = document.getElementById("search-input");
  const box = document.getElementById("search-results");
  if (!inputEl || !box) return;

  const q = inputEl.value.trim();
  if (q.length < 2) { box.innerHTML = ""; return; }

  const { smartMatches, indexMatches, vol1Matches, termMatches } = smartEncode(q);
  let html = "";

  if (smartMatches.length) {
    html += `<h4 style="color:var(--accent); margin:6px 0;">Recommended MTP Signals (Click to Decode &amp; View Flags)</h4>`;
    html += smartMatches.map((m, idx) =>
      `<div class="result-item ${idx === 0 ? "highlight-card" : ""}" data-code="${escapeHTML(m.code)}">
        <strong style="font-size:1.05rem; color:var(--accent);">${escapeHTML(m.code)}</strong>
        <small class="muted">(${escapeHTML(m.chapter)})</small><br>
        ${escapeHTML(m.meaning)}
      </div>`
    ).join("");
  }

  if (indexMatches.length) {
    html += `<h4 style="color:var(--accent); margin:14px 0 6px;">Vol. II Official Signal Index Matches</h4>`;
    html += indexMatches.map((im) =>
      `<div class="result-item" data-code="${escapeHTML(im.signal)}">
        <strong style="color:var(--accent);">${escapeHTML(im.signal)}</strong>
        <small class="muted">(Page ${escapeHTML(im.page)})</small><br>
        ${escapeHTML(im.phrase)}
      </div>`
    ).join("");
  }

  if (vol1Matches.length) {
    html += `<h4 style="color:var(--accent); margin:14px 0 6px;">Vol. I Procedures &amp; Doctrine</h4>`;
    html += vol1Matches.map((v) =>
      `<div class="result-item"><strong>${escapeHTML(v.title)}</strong> <small class="muted">(Page ${escapeHTML(v.page)})</small><br><small>${escapeHTML(v.text.slice(0, 260))}...</small></div>`
    ).join("");
  }

  if (termMatches.length) {
    html += `<h4 style="color:var(--accent); margin:14px 0 6px;">Acronyms &amp; Glossary</h4>`;
    html += termMatches.map((t) =>
      `<div class="result-item"><strong>${escapeHTML(t.term)}</strong> <small class="muted">(${escapeHTML(t.type)})</small><br><small>${escapeHTML(t.def)}</small></div>`
    ).join("");
  }

  box.innerHTML = html || `<p class="muted">No matching signals or procedures found.</p>`;

  box.querySelectorAll(".result-item[data-code]").forEach((item) => {
    item.addEventListener("click", () => {
      window.selectSignal(item.dataset.code);
    });
  });
}

onEl("search-input", "input", runEncodeSearch);
onEl("encode-btn", "click", runEncodeSearch);
onEl("search-input", "keypress", (e) => { if (e.key === "Enter") runEncodeSearch(); });

document.querySelectorAll(".encode-chip").forEach((c) => {
  c.addEventListener("click", () => {
    const inp = document.getElementById("search-input");
    if (inp) inp.value = c.dataset.text;
    runEncodeSearch();
  });
});

window.selectSignal = function (code) {
  const inp = document.getElementById("signal-input");
  if (inp) inp.value = code;
  const decTab = document.querySelector('.tab[data-tab="decoder"]');
  if (decTab) decTab.click();
  runDecode();
};

// Instant JSON Database Import (supports v1, v2, and v3 JSON)
onEl("btn-import-json", "click", async () => {
  const fileInput = document.getElementById("json-file");
  const file = fileInput?.files?.[0];
  if (!file) return alert("Please select mtp_database_v3.json first.");

  const statusEl = document.getElementById("import-status");
  if (statusEl) statusEl.textContent = "Loading offline database...";

  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (data.signals) {
      signalsDB = { ...CORE_SIGNALS, ...data.signals };
      await saveToDB("signals", signalsDB);
    }
    if (Array.isArray(data.vol1)) {
      vol1Index = data.vol1;
      await saveToDB("vol1", vol1Index);
    }
    if (Array.isArray(data.signal_index)) {
      signalIndexDB = data.signal_index;
      await saveToDB("signal_index", signalIndexDB);
    }
    if (data.acronyms) {
      acronymsDB = data.acronyms;
      await saveToDB("acronyms", acronymsDB);
    }
    if (data.glossary) {
      glossaryDB = data.glossary;
      await saveToDB("glossary", glossaryDB);
    }
    if (data.tables) await saveToDB("tables", data.tables);
    if (data.special_tables) await saveToDB("special_tables", data.special_tables);

    updateStatusBadge();
    if (statusEl) {
      statusEl.textContent = `Success! Loaded ${Object.keys(signalsDB).length} signals, ${signalIndexDB.length} index entries & ${vol1Index.length} Vol. I articles offline.`;
    }
  } catch (err) {
    console.error(err);
    if (statusEl) statusEl.textContent = "Error: Invalid JSON file.";
  }
});

onEl("btn-clear-db", "click", async () => {
  try {
    await Promise.all([
      saveToDB("signals", null),
      saveToDB("vol1", null),
      saveToDB("signal_index", null),
      saveToDB("acronyms", null),
      saveToDB("glossary", null),
      saveToDB("tables", null),
      saveToDB("special_tables", null)
    ]);
  } catch (e) {}
  signalsDB = { ...CORE_SIGNALS };
  vol1Index = [];
  signalIndexDB = [];
  acronymsDB = {};
  glossaryDB = {};
  updateStatusBadge();
  const statusEl = document.getElementById("import-status");
  if (statusEl) statusEl.textContent = "Offline database cleared.";
});

init();
