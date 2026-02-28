// patterns.js

// EMAIL
const RE_EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/ig;

// NL POSTCODE (1234AB of 1234 AB)
const RE_NL_POSTCODE = /\b([1-9][0-9]{3})\s?([A-Z]{2})\b/ig;

// IBAN (broad match)
const RE_IBAN = /\b([A-Z]{2}\d{2}[A-Z0-9]{11,30})\b/ig;

// BSN candidate = 9 digits
const RE_BSN = /\b(\d{9})\b/g;

function maskEmail(email) {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const maskedLocal =
    local.length <= 2 ? "•".repeat(local.length) : local[0] + "•".repeat(local.length - 2) + local.slice(-1);
  return `${maskedLocal}@${domain}`;
}

function maskIBAN(iban) {
  const s = iban.replace(/\s+/g, "").toUpperCase();
  if (s.length <= 10) return s.replace(/.(?=.{4})/g, "•");
  return `${s.slice(0, 4)}••••••••${s.slice(-4)}`;
}

function maskBSN(bsn) {
  return `••••••${bsn.slice(-3)}`;
}

// mod97 streaming (iban)
function ibanToNumericString(iban) {
  const rearranged = (iban.slice(4) + iban.slice(0, 4)).toUpperCase();
  let out = "";
  for (const ch of rearranged) {
    if (ch >= "A" && ch <= "Z") out += String(ch.charCodeAt(0) - 55);
    else out += ch;
  }
  return out;
}

function mod97(numStr) {
  let remainder = 0;
  for (let i = 0; i < numStr.length; i++) {
    const c = numStr.charCodeAt(i) - 48;
    if (c < 0 || c > 9) continue;
    remainder = (remainder * 10 + c) % 97;
  }
  return remainder;
}

function validateIBAN(raw) {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) return false;
  if (iban.length < 15 || iban.length > 34) return false;
  return mod97(ibanToNumericString(iban)) === 1;
}

// BSN 11-proef
function validateBSN(bsn9) {
  if (!/^\d{9}$/.test(bsn9)) return false;
  const digits = bsn9.split("").map((d) => parseInt(d, 10));
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += digits[i] * (9 - i);
  sum += digits[8] * -1;
  return sum % 11 === 0;
}

function addUnique(arr, value, limit = 20) {
  if (arr.includes(value)) return;
  if (arr.length >= limit) return;
  arr.push(value);
}

function scanText(text, out) {
  if (!text || typeof text !== "string") return;

  for (const m of text.matchAll(RE_EMAIL)) {
    out.counts.email++;
    addUnique(out.samples.email, maskEmail(m[0]));
  }

  for (const m of text.matchAll(RE_NL_POSTCODE)) {
    out.counts.postcode++;
    addUnique(out.samples.postcode, `${m[1]} ${m[2].toUpperCase()}`);
  }

  for (const m of text.matchAll(RE_IBAN)) {
    const iban = m[1];
    if (!validateIBAN(iban)) continue;
    out.counts.iban++;
    addUnique(out.samples.iban, maskIBAN(iban));
  }

  for (const m of text.matchAll(RE_BSN)) {
    const bsn = m[1];
    if (!validateBSN(bsn)) continue;
    out.counts.bsn++;
    addUnique(out.samples.bsn, maskBSN(bsn));
  }
}

function emptyResult() {
  return {
    counts: { email: 0, postcode: 0, iban: 0, bsn: 0 },
    samples: { email: [], postcode: [], iban: [], bsn: [] },
    meta: { lastUpdated: Date.now(), sources: { dom: 0, fetch: 0, xhr: 0 } }
  };
}

// Expose helpers to content.js
window.__PII_SNIFFER__ = {
  emptyResult,
  scanText
};
