/**
 * User note (Dec 10, 2026): receipt and payment vouchers write the amount in
 * words (التفقيط) as well as in figures, in the usual form
 * «فقط ... دينار ليبي و ... درهم لا غير».
 */

const UNITS = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"];
const TEENS = [
  "عشرة",
  "أحد عشر",
  "اثنا عشر",
  "ثلاثة عشر",
  "أربعة عشر",
  "خمسة عشر",
  "ستة عشر",
  "سبعة عشر",
  "ثمانية عشر",
  "تسعة عشر",
];
const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const HUNDREDS = [
  "",
  "مائة",
  "مائتان",
  "ثلاثمائة",
  "أربعمائة",
  "خمسمائة",
  "ستمائة",
  "سبعمائة",
  "ثمانمائة",
  "تسعمائة",
];

/** [one, two, 3–10, 11 and up] for each power of a thousand. */
const SCALES: [string, string, string, string][] = [
  ["", "", "", ""],
  ["ألف", "ألفان", "آلاف", "ألف"],
  ["مليون", "مليونان", "ملايين", "مليون"],
  ["مليار", "ملياران", "مليارات", "مليار"],
];

interface CurrencyWords {
  name: string;
  sub: string;
  subunits: number;
}

const CURRENCIES: Record<string, CurrencyWords> = {
  LYD: { name: "دينار ليبي", sub: "درهم", subunits: 1000 },
  USD: { name: "دولار أمريكي", sub: "سنت", subunits: 100 },
  EUR: { name: "يورو", sub: "سنت", subunits: 100 },
  GBP: { name: "جنيه إسترليني", sub: "بنس", subunits: 100 },
  TND: { name: "دينار تونسي", sub: "مليم", subunits: 1000 },
  EGP: { name: "جنيه مصري", sub: "قرش", subunits: 100 },
  TRY: { name: "ليرة تركية", sub: "قرش", subunits: 100 },
  CNY: { name: "يوان صيني", sub: "فين", subunits: 100 },
  AED: { name: "درهم إماراتي", sub: "فلس", subunits: 100 },
};

function belowThousand(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;

  if (hundreds > 0) parts.push(HUNDREDS[hundreds]);

  if (rest > 0) {
    if (rest < 10) parts.push(UNITS[rest]);
    else if (rest < 20) parts.push(TEENS[rest - 10]);
    else {
      const unit = rest % 10;
      const tens = TENS[Math.floor(rest / 10)];
      parts.push(unit > 0 ? `${UNITS[unit]} و${tens}` : tens);
    }
  }

  return parts.join(" و");
}

function scaled(group: number, scale: number): string {
  if (scale === 0) return belowThousand(group);

  const [one, two, few, many] = SCALES[scale];
  if (group === 1) return one;
  if (group === 2) return two;
  // The noun follows the last two digits: 3–10 (also 103, 308…) take the plural.
  const rest = group % 100;
  if (rest >= 3 && rest <= 10) return `${belowThousand(group)} ${few}`;
  return `${belowThousand(group)} ${many}`;
}

/** A whole number in Arabic words, e.g. 1250 → «ألف ومائتان وخمسون». */
export function integerInWords(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "صفر";

  const groups: string[] = [];
  let scale = 0;

  while (n > 0 && scale < SCALES.length) {
    const group = n % 1000;
    if (group > 0) groups.unshift(scaled(group, scale));
    n = Math.floor(n / 1000);
    scale += 1;
  }

  return groups.join(" و");
}

/**
 * An amount in Arabic words with its currency, e.g.
 * amountInWords(1250.5, "LYD") → «فقط ألف ومائتان وخمسون دينار ليبي وخمسمائة درهم لا غير».
 */
export function amountInWords(amount: number, currency = "LYD"): string {
  if (!Number.isFinite(amount)) return "";

  const code = currency === "د.ل" ? "LYD" : currency.toUpperCase();
  const words = CURRENCIES[code] ?? { name: code, sub: "جزء", subunits: 100 };

  const totalSub = Math.round(Math.abs(amount) * words.subunits);
  const whole = Math.floor(totalSub / words.subunits);
  const fraction = totalSub % words.subunits;

  const parts: string[] = [];
  if (whole > 0 || fraction === 0) parts.push(`${integerInWords(whole)} ${words.name}`);
  if (fraction > 0) parts.push(`${integerInWords(fraction)} ${words.sub}`);

  return `فقط ${parts.join(" و")} لا غير`;
}
