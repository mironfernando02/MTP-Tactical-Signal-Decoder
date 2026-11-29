const GOVERNING_PENNANTS = {
  PREP: "Prepare to",
  INT: "Question / Inquiry:",
  NEGAT: "Cease / Do not (Negative):",
  EMERG: "EMERGENCY (Act as soon as understood):"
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
  BJ: "If you desire",
  BK: "When you desire",
  BL: "When ready",
  BM: "Enemy/opponent is or I am being",
  BN: "When able",
  BT: "All following signals governed by time/execute:",
  BU: "Unable to",
  BV: "Supplementary Table action/info:",
  BX: "[End of governed group series]",
  BY: "Report when action completed",
  BZ: "Well done"
};

function parseSignal(rawInput, signalsDB, vol1Refs) {
  const input = rawInput.trim().toUpperCase().replace(/\s+/g, " ");
  if (!input) return null;

  const breakdown = [];
  const sentenceParts = [];
  const matchedVol1 = [];

  // Special Handling for TURN / CORPEN / SPEED / FORM / STATION / SCREEN
  const turnMatch = input.match(/^TURN\s+(PORT|STBD)\s+(\d{1,3})(?:\s+ANS)?$/);
  if (turnMatch) {
    const dir = turnMatch[1] === "PORT" ? "port" : "starboard";
    const num = turnMatch[2];
    const hasAns = input.includes("ANS");
    let amount = num.length === 3 ? `to true course ${num}°` : `${parseInt(num) * 10 + (hasAns ? 5 : 0)}°`;
    sentenceParts.push(`Turn together to ${dir} ${amount}.`);
    breakdown.push({ code: "TURN", desc: "Turn together action pennant" });
    breakdown.push({ code: turnMatch[1], desc: `Direction: ${dir}` });
    breakdown.push({ code: num + (hasAns ? " ANS" : ""), desc: amount });
    if (vol1Refs["TURN"]) matchedVol1.push(vol1Refs["TURN"]);
    return { fullMeaning: sentenceParts.join(" "), breakdown, vol1: matchedVol1 };
  }

  // Split into segments by space or tackline while keeping track of structure
  const parts = input.split(/[\s-]+/).filter(Boolean);
  let i = 0;

  while (i < parts.length) {
    const tok = parts[i];

    // 1. Governing Pennants
    if (GOVERNING_PENNANTS[tok]) {
      // Check if EMERG + next letter/digit is in DB (e.g. EMERG Q2 -> EMERG Q)
      if (tok === "EMERG" && i + 1 < parts.length) {
        const nextTok = parts[i + 1];
        const emKey = `EMERG ${nextTok[0]}`;
        if (signalsDB[emKey]) {
          const entry = signalsDB[emKey];
          let text = entry.meaning;
          if (nextTok.length > 1 && entry.suffixes && entry.suffixes[nextTok.slice(1)]) {
            text += ` [${entry.suffixes[nextTok.slice(1)]}]`;
          }
          sentenceParts.push(`EMERGENCY: ${text}`);
          breakdown.push({ code: `EMERG ${nextTok}`, desc: text });
          i += 2;
          continue;
        }
      }
      sentenceParts.push(GOVERNING_PENNANTS[tok]);
      breakdown.push({ code: tok, desc: GOVERNING_PENNANTS[tok] });
      i++;
      continue;
    }

    // 2. Governing Groups (BA - BZ)
    if (GOVERNING_GROUPS[tok]) {
      if (tok !== "BX") sentenceParts.push(GOVERNING_GROUPS[tok]);
      breakdown.push({ code: tok, desc: GOVERNING_GROUPS[tok] });
      i++;
      continue;
    }

    // 3. Time Indicator (e.g. T1845 or 19T1845)
    if (/^T\d{2,4}[A-Z]?$/.test(tok)) {
      const timeStr = tok.slice(1);
      const desc = `Commence at time ${timeStr.length === 2 ? timeStr + "00" : timeStr}`;
      sentenceParts.push(desc);
      breakdown.push({ code: tok, desc });
      i++;
      continue;
    }

    // 4. DESIG (Plain Text)
    if (tok === "DESIG" && i + 1 < parts.length) {
      const literal = parts[i + 1];
      sentenceParts.push(`"${literal}"`);
      breakdown.push({ code: `DESIG ${literal}`, desc: `Plain text / literal: ${literal}` });
      i += 2;
      continue;
    }

    // 5. Two-word Maneuvering Signals (e.g. FORM 3, STATION X, CORPEN N, G FORM)
    if (i + 1 < parts.length) {
      const twoWord = `${tok} ${parts[i + 1]}`;
      if (signalsDB[twoWord]) {
        const entry = signalsDB[twoWord];
        sentenceParts.push(entry.meaning);
        breakdown.push({ code: twoWord, desc: entry.meaning });
        checkVol1(tok, vol1Refs, matchedVol1);
        checkVol1(parts[i + 1], vol1Refs, matchedVol1);
        i += 2;
        continue;
      }
    }

    // 6. Standard Vocabulary Signal (e.g. RS8, AD5, TA36, ED18, O, 5)
    if (signalsDB[tok]) {
      const entry = signalsDB[tok];
      let meaningText = entry.meaning;
      let consumed = 1;

      // Check if following tokens are suffixes / List A / List B / List C
      const appliedSuffixes = [];
      while (i + consumed < parts.length) {
        const next = parts[i + consumed];
        if (GOVERNING_GROUPS[next] || GOVERNING_PENNANTS[next] || signalsDB[next]) break;

        // Combined suffix like "13P" or "8A" or "3A"
        const combo = next.match(/^(\d{1,2})([A-Z])$/);
        if (combo && entry.lists) {
          const valA = entry.lists.A?.[combo[1]] || entry.suffixes?.[combo[1]];
          const valB = entry.lists.B?.[combo[2]] || entry.suffixes?.[combo[2]];
          if (valA || valB) {
            if (valA) appliedSuffixes.push(valA);
            if (valB) appliedSuffixes.push(valB);
            breakdown.push({ code: next, desc: [valA, valB].filter(Boolean).join(" / ") });
            consumed++;
            continue;
          }
        }
        // Single suffix match
        if (entry.suffixes && entry.suffixes[next]) {
          appliedSuffixes.push(entry.suffixes[next]);
          breakdown.push({ code: next, desc: entry.suffixes[next] });
          consumed++;
          continue;
        }
        // PORT / STBD modifier
        if (next === "PORT" || next === "STBD") {
          appliedSuffixes.push(`${next} side`);
          breakdown.push({ code: next, desc: `${next} side` });
          consumed++;
          continue;
        }
        break;
      }

      if (appliedSuffixes.length > 0) {
        meaningText += ` → [${appliedSuffixes.join(", ")}]`;
      }

      sentenceParts.push(meaningText);
      breakdown.unshift({ code: tok, desc: entry.meaning });
      checkVol1(tok, vol1Refs, matchedVol1);
      checkVol1(tok.slice(0, 2), vol1Refs, matchedVol1);
      i += consumed;
      continue;
    }

    // 7. Fallback for numbers, bearings, ranges, or call signs
    if (/^\d{3}$/.test(tok)) {
      sentenceParts.push(`bearing/course ${tok}°`);
      breakdown.push({ code: tok, desc: `True bearing or course: ${tok}°` });
    } else {
      sentenceParts.push(tok);
      breakdown.push({ code: tok, desc: "Parameter / Call Sign / Value" });
    }
    i++;
  }

  return {
    fullMeaning: sentenceParts.join(" — "),
    breakdown,
    vol1: matchedVol1
  };
}

function checkVol1(key, vol1Refs, targetArr) {
  if (vol1Refs[key] && !targetArr.includes(vol1Refs[key])) {
    targetArr.push(vol1Refs[key]);
  }
}
