import React, { useMemo } from "react";
import type { CreditorStatementsResponse } from "../../api/endpoints/creditorStatements";
import { useIsCompanyWide } from "../../hooks/useAccounting";
import { formatDate, formatInteger } from "../../lib/utils/format";
import { Cell, PrintDialog, PrintDocument, PrintTable, money } from "./PrintDocument";

interface CreditorStatementsPrintProps {
  data: CreditorStatementsResponse;
  /** When non-empty, only these suppliers are printed. */
  onlySupplierIds?: string[];
  onClose: () => void;
}

const num = "font-mono text-end";

export const CreditorStatementsPrint: React.FC<CreditorStatementsPrintProps> = ({ data, onlySupplierIds, onClose }) => {
  const companyWide = useIsCompanyWide();
  const creditors = useMemo(() => {
    const ids = onlySupplierIds ?? [];
    return ids.length ? data.creditors.filter((c) => ids.includes(c.supplier.id)) : data.creditors;
  }, [data.creditors, onlySupplierIds]);

  const totals = creditors.reduce(
    (t, c) => ({
      opening: t.opening + c.opening_balance,
      debit: t.debit + c.total_debit,
      credit: t.credit + c.total_credit,
      closing: t.closing + c.closing_balance,
      overdue: t.overdue + c.overdue_amount,
      current: t.current + c.aging.current,
      days_31_60: t.days_31_60 + c.aging.days_31_60,
      days_61_90: t.days_61_90 + c.aging.days_61_90,
      over_90: t.over_90 + c.aging.over_90,
    }),
    { opening: 0, debit: 0, credit: 0, closing: 0, overdue: 0, current: 0, days_31_60: 0, days_61_90: 0, over_90: 0 },
  );

  return (
    <PrintDialog open onClose={onClose} title="كشف حساب الدائنين">
      <PrintDocument
        title="كشف حساب الدائنين"
        number={`${data.period.from} → ${data.period.to}`}
        date={data.generated_at}
        meta={[
          { label: "الفترة", value: `${formatDate(data.period.from)} - ${formatDate(data.period.to)}` },
          { label: "عدد الموردين", value: formatInteger(creditors.length) },
          { label: "الوحدة", value: companyWide ? "جميع الوحدات" : "الوحدة الحالية" },
        ]}
        signatures={["المحاسب", "المدير المالي"]}
      >
        <section className="space-y-3">
          <dl className="grid grid-cols-2 gap-x-8 gap-y-1.5">
            {[
              ["الرصيد الافتتاحي", totals.opening],
              ["إجمالي المدين (سداد)", totals.debit],
              ["إجمالي الدائن (مستحق)", totals.credit],
              ["الرصيد الختامي", totals.closing],
              [`المتأخر (أكثر من ${data.overdue_after_days} يومًا)`, totals.overdue],
            ].map(([label, value]) => (
              <div key={label as string} className="flex gap-2">
                <dt className="shrink-0 text-gray-600">{label}:</dt>
                <dd className="font-mono font-semibold">{money(value as number)}</dd>
              </div>
            ))}
          </dl>

          <PrintTable head={["الأعمار", "0 - 30 يوم", "31 - 60 يوم", "61 - 90 يوم", "أكثر من 90 يوم"]}>
            <tr>
              <Cell>أعمار المستحقات</Cell>
              <Cell className={num}>{money(totals.current)}</Cell>
              <Cell className={num}>{money(totals.days_31_60)}</Cell>
              <Cell className={num}>{money(totals.days_61_90)}</Cell>
              <Cell className={num}>{money(totals.over_90)}</Cell>
            </tr>
          </PrintTable>

          <PrintTable head={["المورد", "الرصيد الافتتاحي", "مدين", "دائن", "الرصيد الختامي", "المتأخر"]}>
            {creditors.map((c) => (
              <tr key={c.supplier.id}>
                <Cell>{c.supplier.name}</Cell>
                <Cell className={num}>{money(c.opening_balance)}</Cell>
                <Cell className={num}>{money(c.total_debit)}</Cell>
                <Cell className={num}>{money(c.total_credit)}</Cell>
                <Cell className={`${num} font-bold`}>{money(c.closing_balance)}</Cell>
                <Cell className={num}>{money(c.overdue_amount)}</Cell>
              </tr>
            ))}
          </PrintTable>
        </section>

        {creditors.map((c) => (
          <section key={c.supplier.id} className="print-page-break space-y-3">
            <h2 className="border-b border-black pb-1 text-sm font-bold">{c.supplier.name}</h2>
            <dl className="grid grid-cols-2 gap-x-8 gap-y-1.5">
              {[
                ["الاتصال", c.supplier.contact || "—"],
                ["الوحدة", c.supplier.operating_unit_name],
                ["المتأخر", money(c.overdue_amount)],
              ].map(([label, value]) => (
                <div key={label} className="flex gap-2">
                  <dt className="shrink-0 text-gray-600">{label}:</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <PrintTable head={["التاريخ", "المرجع", "النوع", "البيان", "مدين", "دائن", "الرصيد"]}>
              <tr className="bg-gray-50">
                <Cell colSpan={6} className="font-semibold">
                  رصيد افتتاحي
                </Cell>
                <Cell className={`${num} font-semibold`}>{money(c.opening_balance)}</Cell>
              </tr>
              {c.lines.map((l) => (
                <tr key={l.id}>
                  <Cell className="whitespace-nowrap">{formatDate(l.date)}</Cell>
                  <Cell className="font-mono">{l.reference}</Cell>
                  <Cell>{l.source_label}</Cell>
                  <Cell>{l.description ?? ""}</Cell>
                  <Cell className={num}>{l.debit ? money(l.debit) : ""}</Cell>
                  <Cell className={num}>{l.credit ? money(l.credit) : ""}</Cell>
                  <Cell className={num}>{money(l.running_balance)}</Cell>
                </tr>
              ))}
              <tr className="bg-gray-100 font-bold">
                <Cell colSpan={4}>الإجمالي / الرصيد الختامي</Cell>
                <Cell className={num}>{money(c.total_debit)}</Cell>
                <Cell className={num}>{money(c.total_credit)}</Cell>
                <Cell className={num}>{money(c.closing_balance)}</Cell>
              </tr>
            </PrintTable>
          </section>
        ))}
      </PrintDocument>
    </PrintDialog>
  );
};

export default CreditorStatementsPrint;
