import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileSpreadsheet, Printer } from "lucide-react";
import { useAccountSummary } from "../../hooks/useAccounting";
import type { TrialBalanceRow } from "../../api/endpoints/accounting";
import { formatNumber } from "../../lib/utils/format";
import { toCsv, downloadCsv } from "../../lib/utils/csv";
import { BalanceWithSide } from "../table-columns/chartOfAccountsColumns";
import { PrintDialog, PrintDocument, PrintTable, Cell } from "../print/PrintDocument";

interface Props {
  accountId: string;
  accountCode: string;
  accountName: string;
  from: string;
  to: string;
  /** Open a sub-account's statement; by default its account page. */
  onOpenAccount?: (accountId: string) => void;
}

/** A balance as «X مدين» / «X دائن» for print and CSV. */
const sided = (value: number) =>
  Math.abs(value) < 0.00005 ? "0.00" : `${formatNumber(Math.abs(value))} ${value > 0 ? "مدين" : "دائن"}`;

/**
 * The summary («إجمالي») statement of an account (user note, Dec 20, 2026):
 * one row per sub-account with its opening balance, the period's debit and
 * credit, and its closing balance. A row opens that account's own statement.
 */
export const AccountSummaryStatement: React.FC<Props> = ({ accountId, accountCode, accountName, from, to, onOpenAccount }) => {
  const navigate = useNavigate();
  const [view, setView] = useState<"children" | "leaf">("children");
  const [printing, setPrinting] = useState(false);

  const { data, isLoading, error } = useAccountSummary(accountId, {
    from: from || undefined,
    to: to || undefined,
    view,
  });

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          opening: acc.opening + Number(r.opening_balance),
          debit: acc.debit + Number(r.period_debit),
          credit: acc.credit + Number(r.period_credit),
          closing: acc.closing + Number(r.closing_balance),
        }),
        { opening: 0, debit: 0, credit: 0, closing: 0 },
      ),
    [rows],
  );

  const openAccount = (row: TrialBalanceRow) => {
    if (onOpenAccount) {
      onOpenAccount(row.account_id);
      return;
    }
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    const qs = query.toString();
    navigate(`/accounting/accounts/${row.account_id}${qs ? `?${qs}` : ""}`);
  };

  const exportCsv = () => {
    const csv = toCsv<TrialBalanceRow>(rows, [
      { header: "رمز الحساب", value: (r) => r.account_code },
      { header: "اسم الحساب", value: (r) => r.name },
      { header: "رصيد أول المدة", value: (r) => Number(r.opening_balance) },
      { header: "مدين", value: (r) => Number(r.period_debit) },
      { header: "دائن", value: (r) => Number(r.period_credit) },
      { header: "الرصيد الختامي", value: (r) => Number(r.closing_balance) },
    ]);
    downloadCsv(`summary-${accountCode}-${from || "start"}-${to || "today"}.csv`, csv);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="inline-flex rounded-lg border border-app-separator bg-app-bg-secondary p-0.5">
          {(
            [
              ["children", "الحسابات المباشرة"],
              ["leaf", "كل الحسابات الفرعية"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setView(key)}
              className={`rounded-md px-3 py-1 font-semibold ${
                view === key ? "bg-app-accent text-white" : "text-app-label-secondary hover:text-app-label-primary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={rows.length === 0}
          className="ms-auto flex items-center gap-1 rounded-lg border border-app-separator bg-app-bg-primary px-2.5 py-1.5 text-app-label-secondary hover:bg-app-fill-f1 disabled:opacity-50"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
        </button>
        <button
          type="button"
          onClick={() => setPrinting(true)}
          disabled={rows.length === 0}
          className="flex items-center gap-1 rounded-lg border border-app-separator bg-app-bg-primary px-2.5 py-1.5 text-app-label-secondary hover:bg-app-fill-f1 disabled:opacity-50"
        >
          <Printer className="h-3.5 w-3.5" /> كشف إجمالي
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-app-separator bg-app-bg-primary">
        {isLoading ? (
          <div className="flex h-36 items-center justify-center text-xs text-app-label-secondary">جارٍ تحميل الكشف…</div>
        ) : error ? (
          <div className="flex h-24 items-center justify-center text-xs text-app-status-danger">تعذر تحميل الكشف الإجمالي.</div>
        ) : rows.length === 0 ? (
          <div className="flex h-24 items-center justify-center text-xs text-app-label-secondary">
            لا توجد أرصدة أو حركات للحسابات الفرعية في هذه الفترة.
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-app-bg-secondary text-app-label-secondary">
              <tr>
                <th className="px-3 py-2 text-start font-semibold">الحساب</th>
                <th className="px-3 py-2 text-end font-semibold">رصيد أول المدة</th>
                <th className="px-3 py-2 text-end font-semibold">مدين</th>
                <th className="px-3 py-2 text-end font-semibold">دائن</th>
                <th className="px-3 py-2 text-end font-semibold">الرصيد الختامي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-app-separator">
              {rows.map((row) => (
                <tr
                  key={row.account_id}
                  onClick={() => openAccount(row)}
                  className="cursor-pointer hover:bg-app-fill-f1"
                  title="فتح كشف حساب هذا الحساب"
                >
                  <td className="px-3 py-2">
                    <span className="font-mono font-bold text-app-accent">{row.account_code}</span>
                    <span className="ms-2 text-app-label-primary">{row.name}</span>
                    {row.account_id === accountId && (
                      <span className="ms-2 text-[10px] text-app-label-tertiary">(قيود مباشرة)</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-end">
                    <BalanceWithSide value={Number(row.opening_balance)} />
                  </td>
                  <td className="px-3 py-2 text-end font-mono">{formatNumber(Number(row.period_debit))}</td>
                  <td className="px-3 py-2 text-end font-mono">{formatNumber(Number(row.period_credit))}</td>
                  <td className="px-3 py-2 text-end">
                    <BalanceWithSide value={Number(row.closing_balance)} />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-app-separator bg-app-bg-secondary font-bold">
              <tr>
                <td className="px-3 py-2">الإجمالي ({rows.length} حساب)</td>
                <td className="px-3 py-2 text-end">
                  <BalanceWithSide value={totals.opening} />
                </td>
                <td className="px-3 py-2 text-end font-mono">{formatNumber(totals.debit)}</td>
                <td className="px-3 py-2 text-end font-mono">{formatNumber(totals.credit)}</td>
                <td className="px-3 py-2 text-end">
                  <BalanceWithSide value={totals.closing} />
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      <PrintDialog open={printing} onClose={() => setPrinting(false)} title="طباعة الكشف الإجمالي">
        <PrintDocument
          title="كشف حساب إجمالي"
          number={`${accountCode} — ${accountName}`}
          meta={[
            { label: "الفترة", value: `${from || "بداية الدفاتر"} — ${to || "اليوم"}` },
            { label: "رصيد أول المدة", value: sided(totals.opening) },
            { label: "الرصيد الختامي", value: sided(totals.closing) },
          ]}
          signatures={["المحاسب", "المدير المالي"]}
        >
          <PrintTable head={["الحساب", "رصيد أول المدة", "مدين", "دائن", "الرصيد الختامي"]}>
            {rows.map((row) => (
              <tr key={row.account_id}>
                <Cell>
                  <span className="font-mono">{row.account_code}</span> {row.name}
                </Cell>
                <Cell className="text-end font-mono">{sided(Number(row.opening_balance))}</Cell>
                <Cell className="text-end font-mono">{formatNumber(Number(row.period_debit))}</Cell>
                <Cell className="text-end font-mono">{formatNumber(Number(row.period_credit))}</Cell>
                <Cell className="text-end font-mono">{sided(Number(row.closing_balance))}</Cell>
              </tr>
            ))}
            <tr className="font-bold">
              <Cell>الإجمالي</Cell>
              <Cell className="text-end font-mono">{sided(totals.opening)}</Cell>
              <Cell className="text-end font-mono">{formatNumber(totals.debit)}</Cell>
              <Cell className="text-end font-mono">{formatNumber(totals.credit)}</Cell>
              <Cell className="text-end font-mono">{sided(totals.closing)}</Cell>
            </tr>
          </PrintTable>
        </PrintDocument>
      </PrintDialog>
    </>
  );
};
