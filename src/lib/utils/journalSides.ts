import type { JournalLine } from "../../api/endpoints/accounting";

/**
 * User note (Dec 10, 2026): journal entries read the classic Arabic way —
 * «من ح/» names the account that took the value (the debit side) and
 * «إلى ح/» the account that gave it (the credit side), debits first.
 */
export function journalSidePrefix(line: Pick<JournalLine, "debit" | "credit">): string {
  if (Number(line.debit) > 0) return "من ح/";
  if (Number(line.credit) > 0) return "إلى ح/";
  return "";
}

/** Debit lines before credit lines, each side keeping its posted order. */
export function debitsFirst<T extends Pick<JournalLine, "debit">>(lines: T[]): T[] {
  return [...lines.filter((l) => Number(l.debit) > 0), ...lines.filter((l) => !(Number(l.debit) > 0))];
}
