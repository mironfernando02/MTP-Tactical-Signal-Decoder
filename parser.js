const GOVERNING_PENNANTS = {
  PREP: "Prepare to",
  INT: "Question / Inquiry:",
  NEGAT: "Do not / Cease:",
  EMERG: "EMERGENCY (Act immediately):"
};

const GOVERNING_GROUPS = {
  BA: "Action is being carried out (or I am)",
  BB: "Action is completed (or I have)",
  BC: "I recommend",
  BD: "Report time when you will be ready to",
  BE: "Report when ready to",
  BF: "Ready to",
  BG: "My present intention is to",
  BH: "Request permission to",
  BI: "Action is not being carried out (or I am not)",
  BJ: "If you desire,",
  BK: "When you desire,",
  BL: "When ready,",
  BM: "Enemy/opponent is (or I am being)",
  BN: "When able,",
  BT: "All following signals governed by time/execute:",
  BU: "Unable to",
  BV: "Supplementary Table:",
  BX: "[End of governed series]",
  BY: "Report when action completed:",
  BZ: "Well done."
};

const EN34_THREATS = {
  A: "Air", B: "Surface", C: "Submarine", D: "Space", E: "Shore",
  F: "Torpedo", G: "Missile", H: "Bomb", I: "Mine", J: "Laser",
  K: "Acoustic", L: "Electromagnetic", M: "Chemical", N: "Nuclear",
  O: "Biological", P: "Physical"
};

const EN34_SEVERITY = { "1": "RED", "2": "YELLOW", "3": "WHITE" };

const EN34_VOL1 = {
  title: "MTP 1(D) Vol. I — Threat Warnings (Art. 1470)",
  rules: [
    "WARNING WHITE (3): Attack is unlikely without adequate warning.",
    "WARNING YELLOW (2): Attack is probable.",
    "WARNING RED (1): Attack is imminent, or has already commenced."
  ]
};

// Replaces one blank at a time cleanly across multiple blanks
function fillNextBlank(text, val) {
  const cleanVal = String(val).trim();
  if (!cleanVal) return text;
  const formattedVal = cleanVal.charAt(0).toLowerCase() + cleanVal.slice(1);
  return text
    .replace(/\s*_+\s*/, ` ${formattedVal} `)
    .replace(/\(\s+/g, "(")
    .replace(/\s+([.,;)])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanTacticalText(raw) {
  let t = String(raw || "").trim();
  if (!t) return "";

  // 1. Remove leading ALL-CAPS index header if followed by another sentence
  t = t.replace(/^[A-Z0-9\s\/\-]+\.\s+(?=[A-Z][a-z])/, "");

  // 2. Remove instructional sentences
  t = t.replace(/[^.]*\b(may be indicated|may be used|may be added|See Article|Inferior to NEGAT|following DESIG)[^.]*\.?/gi, "");

  // 3. Remove "(from List A)", "(List B)", "(from Table F)" tags
  t = t.replace(/\(\s*(?:from\s+)?(?:List\s+[A-C]|Table\s+[A-Z])\s*\)/gi, "");

  // 4. Clean optional boilerplate inside parentheses after a filled blank
  t = t.replace(/\(\s*([^()]+?)\s+with weapon\(s\)[^)]*\)/gi, "$1");
  t = t.replace(/\(\s*([^()]+?)\s+rig or means[^)]*\)/gi, "$1");

  // 5. Remove leftover "(or ____)" or empty parentheses
  t = t.replace(/\(\s*(?:or\s+)?_+\s*\)/gi, "");
  t = t.replace(/\(\s*\)/g, "");

  // 6. Clean any remaining unfilled underscores gracefully
  t = t.replace(/\s*_+\s*/g, " [unspecified] ");

  // 7. Normalize spacing & punctuation
  t = t.replace(/\s+([.,;:])/g, "$1").replace(/\s+/g, " ").trim();

  // 8. Convert leading ALL-CAPS action word to Title Case only if followed by lowercase words
  t = t.replace(/^([A-Z]{2,})(\s+[a-z])/, (_, w, rest) => w.charAt(0) + w.slice(1).toLowerCase() + rest);

  if (t && !/[.!?]$/.test(t)) t += ".";
  return t;
}

function parseSignal(rawInput, signalsDB = {}, vol1Refs = {}) {
  let input = String(rawInput || "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!input) return null;

  // Normalize spaces in codes like "EN 34" -> "EN34" and "FLAG 5" -> "5"
  input = input.replace(/\b([A-Z]{2})\s+(\d{1,3})\b/g, "$1$2");
  input = input.replace(/\bFLAG\s*([A-Z0-9])\b/g, "$1");

  const breakdown = [];
  const sentenceParts = [];
  const matchedVol1 = [];

  // 1. Special Maneuvering Patterns (TURN, CORPEN, SPEED)
  const turnMatch = input.match(/^(?:(PREP|INT|NEGAT|EMERG)\s+)?TURN\s+(PORT|STBD)\s+(\d{1,3})(?:\s+ANS)?$/);
  if (turnMatch) {
    const gov = turnMatch[1] ? GOVERNING_PENNANTS[turnMatch[1]] + " " : "";
    const dir = turnMatch[2] === "PORT" ? "port" : "starboard";
    const num = turnMatch[3];
    const hasAns = /\bANS\b/.test(input);
    const amount = num.length === 3
      ? `to true course ${num}°`
      : `${parseInt(num, 10) * 10 + (hasAns ? 5 : 0)}°`;

    if (turnMatch[1]) breakdown.push({ code: turnMatch[1], desc: GOVERNING_PENNANTS[turnMatch[1]] });
    breakdown.push({ code: "TURN", desc: "Turn together" });
    breakdown.push({ code: turnMatch[2], desc: `Direction: ${dir}` });
    breakdown.push({ code: num + (hasAns ? " ANS" : ""), desc: amount });
    checkVol1("TURN", vol1Refs, matchedVol1);
    return { fullMeaning: `${gov}Turn together to ${dir} ${amount}.`, breakdown, vol1: matchedVol1 };
  }

  const corpenWheel = input.match(/^(?:(PREP|INT|NEGAT|EMERG)\s+)?CORPEN\s+(PORT|STBD)\s+(\d{1,3})(?:\s+ANS)?$/);
  if (corpenWheel) {
    const gov = corpenWheel[1] ? GOVERNING_PENNANTS[corpenWheel[1]] + " " : "";
    const dir = corpenWheel[2] === "PORT" ? "port" : "starboard";
    const num = corpenWheel[3];
    const hasAns = /\bANS\b/.test(input);
    const amount = num.length === 3
      ? `to true course ${num}°`
      : `${parseInt(num, 10) * 10 + (hasAns ? 5 : 0)}°`;

    if (corpenWheel[1]) breakdown.push({ code: corpenWheel[1], desc: GOVERNING_PENNANTS[corpenWheel[1]] });
    breakdown.push({ code: "CORPEN", desc: "Alter course by wheeling" });
    breakdown.push({ code: corpenWheel[2], desc: `Direction: ${dir}` });
    breakdown.push({ code: num + (hasAns ? " ANS" : ""), desc: amount });
    checkVol1("CORPEN", vol1Refs, matchedVol1);
    return { fullMeaning: `${gov}Alter course by wheeling to ${dir} ${amount}.`, breakdown, vol1: matchedVol1 };
  }

  const speedMatch = input.match(/^(?:(PREP|INT|NEGAT)\s+)?SPEED(?:\s+H)?\s+(\d{1,2}(?:\.\d)?)(?:\s+ANS(?:\s+(\d))?)?$/);
  if (speedMatch) {
    const gov = speedMatch[1] ? GOVERNING_PENNANTS[speedMatch[1]] + " " : "";
    let kts = speedMatch[2];
    if (/\bANS\b/.test(input) && !kts.includes(".")) {
      kts += speedMatch[3] ? `.${speedMatch[3]}` : ".5";
    }
    const isH = /\bSPEED\s+H\b/.test(input);
    const msg = isH
      ? `${gov}Proceed at speed ${kts} knots.`
      : `${gov}Guide proceed at speed ${kts} knots; other ships maintain station.`;
    if (speedMatch[1]) breakdown.push({ code: speedMatch[1], desc: GOVERNING_PENNANTS[speedMatch[1]] });
    breakdown.push({ code: isH ? "SPEED H" : "SPEED", desc: isH ? "Proceed at speed" : "Guide proceed at speed" });
    breakdown.push({ code: `${kts} kt`, desc: `${kts} knots` });
    return { fullMeaning: msg, breakdown, vol1: matchedVol1 };
  }

  // 2. General Token-by-Token Smart Parser
  const parts = input.split(/[\s\-\/]+/).filter(Boolean);
  let i = 0;

  while (i < parts.length) {
    const tok = parts[i];

    // Call Sign Heading: e.g., "2Q DE A9" -> "[From 2Q to A9]"
    if (i + 2 < parts.length && parts[i + 1] === "DE") {
      const fromCS = parts[i];
      const toCS = parts[i + 2];
      sentenceParts.push(`[From ${fromCS} to ${toCS}]`);
      breakdown.push({ code: `${fromCS} DE ${toCS}`, desc: `Call Signs — From: ${fromCS}, To: ${toCS}` });
      i += 3;
      continue;
    }

    if (tok === "DE") {
      sentenceParts.push("[From / This is]");
      breakdown.push({ code: "DE", desc: "From / This is (Call sign separator)" });
      i++;
      continue;
    }

    // Dedicated EN34 Handler (works anywhere in a signal)
    if (tok === "EN34") {
      breakdown.push({ code: "EN34", desc: "THREAT WARNING" });
      let consumed = 1;
      const warnings = [];

      while (i + consumed < parts.length) {
        const next = parts[i + consumed];
        const afterNext = parts[i + consumed + 1];

        const mFull = next.match(/^([A-P]+)([1-3])$/);
        if (mFull) {
          const threatNames = mFull[1].split("").map((ch) => EN34_THREATS[ch]).filter(Boolean);
          const sev = EN34_SEVERITY[mFull[2]];
          const phrase = `${threatNames.join(" and ")} warning ${sev}`;
          warnings.push(phrase);
          breakdown.push({ code: next, desc: phrase });
          consumed++;
          continue;
        }

        if (/^[A-P]+$/.test(next) && afterNext && /^[1-3]$/.test(afterNext)) {
          const threatNames = next.split("").map((ch) => EN34_THREATS[ch]).filter(Boolean);
          const sev = EN34_SEVERITY[afterNext];
          const phrase = `${threatNames.join(" and ")} warning ${sev}`;
          warnings.push(phrase);
          breakdown.push({ code: `${next}${afterNext}`, desc: phrase });
          consumed += 2;
          continue;
        }

        if (/^[1-3]$/.test(next)) {
          const sev = EN34_SEVERITY[next];
          const phrase = `Threat warning ${sev}`;
          warnings.push(phrase);
          breakdown.push({ code: next, desc: phrase });
          consumed++;
          continue;
        }

        break;
      }

      sentenceParts.push(warnings.length ? warnings.join(", ") + "." : "Threat warning.");
      if (!matchedVol1.includes(EN34_VOL1)) matchedVol1.push(EN34_VOL1);
      i += consumed;
      continue;
    }

    if (GOVERNING_PENNANTS[tok]) {
      if (tok === "EMERG" && i + 1 < parts.length) {
        const nextTok = parts[i + 1];
        const emKey = `EMERG ${nextTok[0]}`;
        if (signalsDB[emKey]) {
          const entry = signalsDB[emKey];
          let text = entry.meaning;
          breakdown.push({ code: emKey, desc: entry.meaning });
          if (nextTok.length > 1 && entry.suffixes?.[nextTok.slice(1)]) {
            const suf = entry.suffixes[nextTok.slice(1)];
            text = /_+/.test(text) ? fillNextBlank(text, suf) : `${text} (${suf})`;
            breakdown.push({ code: nextTok.slice(1), desc: suf });
          }
          sentenceParts.push(`EMERGENCY: ${cleanTacticalText(text)}`);
          i += 2;
          continue;
        }
      }
      sentenceParts.push(GOVERNING_PENNANTS[tok]);
      breakdown.push({ code: tok, desc: GOVERNING_PENNANTS[tok] });
      i++;
      continue;
    }

    if (GOVERNING_GROUPS[tok]) {
      if (tok !== "BX") sentenceParts.push(GOVERNING_GROUPS[tok]);
      breakdown.push({ code: tok, desc: GOVERNING_GROUPS[tok] });
      i++;
      continue;
    }

    if (/^T\d{2,4}[A-Z]?$/.test(tok)) {
      const t = tok.slice(1);
      const desc = `at time ${t.length === 2 ? t + "00" : t}`;
      sentenceParts.push(desc);
      breakdown.push({ code: tok, desc: `Time indicator: ${desc}` });
      i++;
      continue;
    }

    if (tok === "DESIG" && i + 1 < parts.length) {
      const literal = parts[i + 1];
      sentenceParts.push(`"${literal}"`);
      breakdown.push({ code: `DESIG ${literal}`, desc: `Plain text: ${literal}` });
      i += 2;
      continue;
    }

    if (i + 1 < parts.length) {
      const twoWord = `${tok} ${parts[i + 1]}`;
      if (signalsDB[twoWord]) {
        const entry = signalsDB[twoWord];
        sentenceParts.push(cleanTacticalText(entry.meaning));
        breakdown.push({ code: twoWord, desc: entry.meaning });
        checkVol1(tok, vol1Refs, matchedVol1);
        checkVol1(parts[i + 1], vol1Refs, matchedVol1);
        i += 2;
        continue;
      }
    }

    if (signalsDB[tok]) {
      const entry = signalsDB[tok];
      let meaningText = entry.meaning;
      breakdown.push({ code: tok, desc: entry.meaning });
      let consumed = 1;
      const extraDetails = [];

      while (i + consumed < parts.length) {
        const next = parts[i + consumed];

        const isCurrentSuffix = Boolean(
          (entry.suffixes && entry.suffixes[next]) ||
          (entry.lists?.A && entry.lists.A[next]) ||
          (entry.lists?.B && entry.lists.B[next])
        );

        if (!isCurrentSuffix && (next === "EN34" || next === "DE" || GOVERNING_GROUPS[next] || GOVERNING_PENNANTS[next] || signalsDB[next] || next === "DESIG")) {
          break;
        }

        // Direct suffix match first (including combo keys like "1A" if present in suffixes)
        if (entry.suffixes && entry.suffixes[next]) {
          const sVal = entry.suffixes[next];
          if (/_+/.test(meaningText)) {
            meaningText = fillNextBlank(meaningText, sVal);
          } else {
            extraDetails.push(sVal);
          }
          breakdown.push({ code: next, desc: sVal });
          consumed++;
          continue;
        }

        // List A + List B combo suffix (e.g., "13P" -> A:"13", B:"P")
        const combo = next.match(/^(\d{1,2})([A-Z])$/);
        if (combo) {
          const valA = entry.lists?.A?.[combo[1]] || entry.suffixes?.[combo[1]];
          const valB = entry.lists?.B?.[combo[2]] || entry.suffixes?.[combo[2]];
          if (valA || valB) {
            if (valA) {
              if (/_+/.test(meaningText)) meaningText = fillNextBlank(meaningText, valA);
              else extraDetails.push(valA);
            }
            if (valB) {
              if (/_+/.test(meaningText)) meaningText = fillNextBlank(meaningText, valB);
              else extraDetails.push(valB);
            }
            breakdown.push({ code: next, desc: [valA, valB].filter(Boolean).join(" | ") });
            consumed++;
            continue;
          }
        }

        if (next === "PORT" || next === "STBD") {
          extraDetails.push(`${next} side`);
          breakdown.push({ code: next, desc: `${next} side` });
          consumed++;
          continue;
        }

        if (/this (?:unit|ship) or (?:unit|ship) indicated|unit indicated/i.test(meaningText) && /^[A-Z0-9]{2,5}$/.test(next) && !signalsDB[next]) {
          meaningText = meaningText.replace(/this (?:unit|ship) or (?:unit|ship) indicated|unit indicated/i, next);
          breakdown.push({ code: next, desc: `Call Sign / Unit: ${next}` });
          consumed++;
          continue;
        }

        break;
      }

      if (extraDetails.length > 0) {
        meaningText += ` (${extraDetails.join(", ")})`;
      }

      sentenceParts.push(cleanTacticalText(meaningText));
      checkVol1(tok, vol1Refs, matchedVol1);
      checkVol1(tok.slice(0, 2), vol1Refs, matchedVol1);
      i += consumed;
      continue;
    }

    if (/^\d{3}$/.test(tok)) {
      sentenceParts.push(`bearing ${tok}°`);
      breakdown.push({ code: tok, desc: `True bearing / course: ${tok}°` });
    } else if (/^\d{1,2}$/.test(tok)) {
      sentenceParts.push(`value/range ${tok}`);
      breakdown.push({ code: tok, desc: `Numeral parameter: ${tok}` });
    } else {
      sentenceParts.push(tok);
      breakdown.push({ code: tok, desc: "Call Sign / Parameter" });
    }
    i++;
  }

  return {
    fullMeaning: sentenceParts.join(" ").replace(/\s+/g, " ").trim(),
    breakdown,
    vol1: matchedVol1
  };
}

function checkVol1(key, vol1Refs, targetArr) {
  if (vol1Refs && vol1Refs[key] && !targetArr.includes(vol1Refs[key])) {
    targetArr.push(vol1Refs[key]);
  }
}
