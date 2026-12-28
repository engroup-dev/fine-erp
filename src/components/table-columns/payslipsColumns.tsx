import React, { useMemo } from "react";
import { PencilLine } from "lucide-react";
import { usePayCodes } from "../../hooks/usePayItems";
import {
  isAdvanceDeduction,
  isLockedDeduction,
  type Deduction,
  type PayrollRun,
  type Payslip,
  type PayslipAddition,
} from "../../api/endpoints/hr";
import { ColumnDef } from "../ui/DataTable";

const fmt = (v: number | string) =>
  Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 });

const LOCKED_TITLE: Partial<Record<NonNullable<Deduction["source"]>, string>> = {
  pay_item: "استقطاع ثابت من بطاقة الموظف (البدلات والاستقطاعات) — يُعدَّل هناك لا هنا",
  adjustment: "جزاء معتمد لهذا الشهر — يُعدَّل من صفحة المكافآت والجزاءات لا هنا",
};

/**
 * Payroll's own lines — read-only: HR-12 advance recovery from the advance schedule,
 * and HR-13 standing deductions and approved one-off penalties.
 */
const LockedDeduction: React.FC<{ d: Deduction; nameOf: (code: string) => string }> = ({ d, nameOf }) => (
  <span
    className="rounded bg-app-accent/10 px-1.5 py-0.5 text-app-accent"
    title={d.source ? LOCKED_TITLE[d.source] : "يُستقطع آلياً من جدول أقساط السلفة ولا يُعدّل يدوياً"}
  >
    {isAdvanceDeduction(d) ? "استرداد سلفة" : nameOf(d.type)}
    {d.period ? ` (${d.period})` : ""}
    {d.source === "adjustment" ? " (لمرة واحدة)" : ""}: {fmt(d.amount)}
  </span>
);

/** HR-13: the allowances and bonuses payroll added to gross pay. */
const AdditionsCell: React.FC<{ payslip: Payslip }> = ({ payslip }) => {
  const { nameOf } = usePayCodes();
  const additions: PayslipAddition[] = payslip.additions ?? [];
  if (additions.length === 0) return <span className="font-mono text-app-label-tertiary">—</span>;
  return (
    <div className="flex flex-col items-end gap-0.5">
      <span className="font-mono">{fmt(payslip.additions_pay ?? 0)}</span>
      <div className="flex flex-wrap justify-end gap-1 text-[10px] font-mono text-app-label-secondary">
        {additions.map((a, i) => (
          <span
            key={a.pay_item_id ?? a.adjustment_id ?? i}
            className="rounded bg-app-status-positive/10 px-1.5 py-0.5 text-app-status-positive"
            title={
              a.source === "manual"
                ? "أُدخلت يدويًا على هذه القسيمة"
                : a.source === "adjustment"
                  ? (a.reason ?? "مكافأة لمرة واحدة")
                  : "بدل ثابت من بطاقة الموظف"
            }
          >
            {nameOf("addition", a.type)}
            {a.source === "adjustment" ? " (لمرة واحدة)" : a.calc === "percent_of_base" ? ` ${fmt(a.value ?? 0)}٪` : ""}: {fmt(a.amount)}
          </span>
        ))}
      </div>
    </div>
  );
};

/** Payroll's own deductions, then the hand-entered ones. Edited in PayslipEditDialog. */
const DeductionsCell: React.FC<{ payslip: Payslip }> = ({ payslip }) => {
  const { nameOf } = usePayCodes();
  const deductions = payslip.deductions ?? [];
  if (deductions.length === 0) return <span className="font-mono text-app-label-tertiary">—</span>;
  const deductionName = (code: string) => nameOf("deduction", code);
  return (
    <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-app-label-secondary">
      {deductions.filter(isLockedDeduction).map((d, i) => (
        <LockedDeduction key={`locked-${d.installment_id ?? d.pay_item_id ?? d.adjustment_id ?? i}`} d={d} nameOf={deductionName} />
      ))}
      {deductions
        .filter((d) => !isLockedDeduction(d))
        .map((d, i) => (
          <span key={i}>
            {deductionName(d.type)}: {fmt(d.amount)}
          </span>
        ))}
    </div>
  );
};

export interface UsePayslipsColumnsArgs {
  run: PayrollRun;
  onEdit: (payslip: Payslip) => void;
}

export function usePayslipsColumns({ run, onEdit }: UsePayslipsColumnsArgs): ColumnDef<Payslip, unknown>[] {
  return useMemo<ColumnDef<Payslip, unknown>[]>(
    () => [
      {
        id: "employee",
        header: "الموظف",
        accessorFn: (p) => p.employee?.entity?.name ?? p.employee_id,
        meta: { className: "font-bold text-app-label-primary" },
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5">
            {row.original.employee?.entity?.name ?? row.original.employee_id.slice(0, 8)}
            {row.original.manual_edit && (
              <span
                className="rounded bg-app-status-yellow/15 px-1.5 py-0.5 text-[10px] font-semibold text-app-status-yellow"
                title={row.original.manual_edit.reason ?? undefined}
              >
                معدّلة يدويًا
              </span>
            )}
          </span>
        ),
      },
      // The run is edited while in review; a submitted one is first sent back («إعادة للتعديل»).
      // Beside the name, so it is never hidden past the sideways scroll.
      ...(run.status === "calculated" && !run.needs_recalculation
        ? [
            {
              id: "edit",
              header: "",
              enableSorting: false,
              meta: { export: false },
              cell: ({ row }: { row: { original: Payslip } }) => (
                <button
                  type="button"
                  onClick={() => onEdit(row.original)}
                  className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-app-accent px-2.5 py-1 text-[11px] font-bold text-app-accent hover:bg-app-accent/10"
                >
                  <PencilLine className="h-3.5 w-3.5" /> تعديل
                </button>
              ),
            },
          ]
        : []),
      {
        id: "unit",
        header: "الوحدة",
        accessorFn: (p) => p.operating_unit?.name,
        meta: { className: "text-app-label-secondary" },
        cell: ({ row }) => row.original.operating_unit?.name,
      },
      {
        accessorKey: "base_pay",
        header: "أساسي",
        meta: { align: "end", className: "font-mono" },
        cell: ({ row }) => fmt(row.original.base_pay),
      },
      {
        accessorKey: "attendance_pay",
        header: "حضور",
        meta: { align: "end", className: "font-mono" },
        cell: ({ row }) => fmt(row.original.attendance_pay),
      },
      {
        id: "overtime",
        header: "إضافي",
        accessorFn: (p) => Number(p.overtime_pay ?? 0),
        meta: { align: "end", className: "font-mono" },
        // HR-14: overtime pay is its own figure inside gross.
        cell: ({ row }) =>
          Number(row.original.overtime_pay ?? 0) > 0 ? (
            fmt(row.original.overtime_pay ?? 0)
          ) : (
            <span className="text-app-label-tertiary">—</span>
          ),
      },
      {
        accessorKey: "labor_log_pay",
        header: "إنتاج",
        meta: { align: "end", className: "font-mono" },
        cell: ({ row }) => fmt(row.original.labor_log_pay),
      },
      {
        id: "additions",
        header: "بدلات ومكافآت",
        accessorFn: (p) => Number(p.additions_pay ?? 0),
        meta: { align: "end" },
        cell: ({ row }) => <AdditionsCell payslip={row.original} />,
      },
      {
        accessorKey: "gross_pay",
        header: "إجمالي",
        meta: { align: "end", className: "font-mono font-bold" },
        cell: ({ row }) => fmt(row.original.gross_pay),
      },
      {
        id: "deductions",
        header: "استقطاعات",
        meta: { exportValue: (p) => (p.deductions ?? []).reduce((sum, d) => sum + Number(d.amount || 0), 0) },
        enableSorting: false,
        cell: ({ row }) => <DeductionsCell payslip={row.original} />,
      },
      {
        accessorKey: "net_pay",
        header: "صافي",
        meta: { align: "end", className: "font-mono font-bold text-app-status-positive" },
        cell: ({ row }) => fmt(row.original.net_pay),
      },
    ],
    [run.status, run.needs_recalculation, onEdit],
  );
}
