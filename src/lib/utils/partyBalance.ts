import { formatNumber } from "./format";
import type { Account } from "../../api/endpoints/accounting";

/**
 * A party's ledger balance in words a cashier reads at a glance, from debit
 * minus credit: positive is owed to the company (عليه), negative is owed by it
 * (له). User note, Dec 10 2026.
 */
export function describePartyBalance(signed: number, currency = "د.ل"): { text: string; tone: "owes" | "owed" | "clear" } {
  const value = Math.round(signed * 1000) / 1000;
  if (value > 0) return { text: `عليه ${formatNumber(value)} ${currency}`, tone: "owes" };
  if (value < 0) return { text: `له ${formatNumber(-value)} ${currency}`, tone: "owed" };
  return { text: "لا يوجد رصيد", tone: "clear" };
}

/** The chart of accounts lists balances on each account's normal side; this turns one back into debit minus credit. */
export function signedAccountBalance(account: Pick<Account, "balance" | "type">): number {
  const balance = Number(account.balance ?? 0);
  return account.type === "asset" || account.type === "expense" ? balance : -balance;
}
