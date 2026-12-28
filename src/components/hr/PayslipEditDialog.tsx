import React, { useState } from "react";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/Dialog";
import { useUpdatePayslip } from "../../hooks/useHr";
import { usePayCodes } from "../../hooks/usePayItems";
import { ADVANCE_PAY_CODES, DEDUCTION_ROLE_LABEL, type PayItemKind } from "../../api/endpoints/payItems";
import { apiErrorMessage, apiErrorPayload } from "../../api/endpoints/production";
import { isAdvanceDeduction, isLockedDeduction, type Payslip } from "../../api/endpoints/hr";
import { formatNumber } from "../../lib/utils/format";

type PayField = "base_pay" | "attendance_pay" | "overtime_pay";

const PAY_FIELDS: { field: PayField; label: string }[] = [
  { field: "base_pay", label: "الراتب الأساسي" },
  { field: "attendance_pay", label: "أجر الحضور" },
  { field: "overtime_pay", label: "العمل الإضافي" },
];

interface EditLine {
  key: string;
  type: string;
  amount: string;
}

const newLine = (type = "", amount = ""): EditLine => ({ key: crypto.randomUUID(), type, amount });
const sum = (amounts: (number | string | null | undefined)[]) => amounts.reduce<number>((s, a) => s + Number(a || 0), 0);
const same = (a: number, b: number) => Math.abs(a - b) < 0.00001;
const input =
  "w-full rounded-xl border border-app-separator bg-app-bg-secondary px-3 py-2 text-xs focus:border-app-accent focus:outline-none";

/** The hand-entered additions or deductions of a payslip, under the ones payroll keeps. */
const LinesEditor: React.FC<{
  kind: PayItemKind;
  title: string;
  fixed: { label: string; amount: number }[];
  lines: EditLine[];
  onChange: (lines: EditLine[]) => void;
}> = ({ kind, title, fixed, lines, onChange }) => {
  const { allowanceTypes, deductionTypes, nameOf } = usePayCodes();
  const types = (kind === "addition" ? allowanceTypes : deductionTypes).filter(
    // Advance recovery comes from the advance's own schedule; the server refuses a typed one.
    (t) => t.isActive && !ADVANCE_PAY_CODES.includes(t.code.trim().toUpperCase()),
  );
  const patch = (key: string, change: Partial<EditLine>) =>
    onChange(lines.map((l) => (l.key === key ? { ...l, ...change } : l)));

  return (
    <section className="space-y-2 rounded-2xl border border-app-separator p-3">
      <h4 className="text-xs font-bold text-app-label-primary">{title}</h4>
      {fixed.map((line, i) => (
        <div key={i} className="flex justify-between rounded-lg bg-app-fill-f1 px-3 py-1.5 text-[11px] text-app-label-secondary">
          <span>{line.label}</span>
          <span className="font-mono">{formatNumber(line.amount)}</span>
        </div>
      ))}
      {lines.map((l) => {
        const type = types.find((t) => t.code === l.type);
        return (
          <div key={l.key} className="flex items-start gap-2">
            <div className="flex-1">
              <select
                aria-label="النوع"
                required
                value={l.type}
                onChange={(e) => patch(l.key, { type: e.target.value })}
                className={input}
              >
                <option value="">اختر النوع…</option>
                {/* A code since switched off, or typed before the list existed, stays selectable on its own line. */}
                {l.type && !type && <option value={l.type}>{nameOf(kind, l.type)}</option>}
                {types.map((t) => (
                  <option key={t.id} value={t.code}>
                    {t.name}
                  </option>
                ))}
              </select>
              {kind === "deduction" && l.type && (
                <span className="text-[10px] text-app-label-tertiary">
                  {DEDUCTION_ROLE_LABEL[type?.fields.account_role === "expense_reduction" ? "expense_reduction" : "liability"]}
                </span>
              )}
            </div>
            <input
              type="number"
              aria-label="المبلغ"
              required
              min="0.01"
              step="any"
              value={l.amount}
              placeholder="المبلغ"
              onChange={(e) => patch(l.key, { amount: e.target.value })}
              className={`${input} max-w-[8rem] font-mono`}
            />
            <button
              type="button"
              aria-label="حذف السطر"
              onClick={() => onChange(lines.filter((x) => x.key !== l.key))}
              className="p-2 text-app-label-tertiary hover:text-app-status-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => onChange([...lines, newLine()])}
        className="flex items-center gap-1 text-[11px] font-bold text-app-accent hover:opacity-80"
      >
        <Plus className="h-3.5 w-3.5" /> إضافة سطر
      </button>
    </section>
  );
};

/**
 * User note (Dec 26, 2026): edit an employee's payslip during review — the pay
 * figures (with a reason) and one-off additions and deductions. The server
 * works out gross, net and the advance recovery again.
 */
export const PayslipEditDialog: React.FC<{ payslip: Payslip; onClose: () => void }> = ({ payslip, onClose }) => {
  const { nameOf } = usePayCodes();
  const update = useUpdatePayslip();
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState(payslip.manual_edit?.reason ?? "");
  const [pay, setPay] = useState<Record<PayField, string>>({
    base_pay: String(Number(payslip.base_pay)),
    attendance_pay: String(Number(payslip.attendance_pay)),
    overtime_pay: String(Number(payslip.overtime_pay ?? 0)),
  });

  const keptAdditions = (payslip.additions ?? []).filter((a) => a.source !== "manual");
  const keptDeductions = (payslip.deductions ?? []).filter(isLockedDeduction);
  const [additions, setAdditions] = useState(() =>
    (payslip.additions ?? []).filter((a) => a.source === "manual").map((a) => newLine(a.type, String(a.amount))),
  );
  const [deductions, setDeductions] = useState(() =>
    (payslip.deductions ?? []).filter((d) => !isLockedDeduction(d)).map((d) => newLine(d.type, String(d.amount))),
  );

  const payChanged = PAY_FIELDS.some(({ field }) => !same(Number(pay[field]), Number(payslip[field] ?? 0)));
  const gross =
    sum(Object.values(pay)) +
    Number(payslip.labor_log_pay || 0) +
    sum(keptAdditions.map((a) => a.amount)) +
    sum(additions.map((a) => a.amount));
  const net = gross - sum(keptDeductions.map((d) => d.amount)) - sum(deductions.map((d) => d.amount));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const toLines = (lines: EditLine[]) => lines.map((l) => ({ type: l.type, amount: Number(l.amount) }));
    update.mutate(
      {
        payslipId: payslip.id,
        base_pay: Number(pay.base_pay),
        attendance_pay: Number(pay.attendance_pay),
        overtime_pay: Number(pay.overtime_pay),
        additions: toLines(additions),
        deductions: toLines(deductions),
        reason: reason.trim() || undefined,
      },
      {
        onSuccess: onClose,
        onError: (err) =>
          setError(
            apiErrorPayload(err)?.code === "INVALID_DEDUCTIONS"
              ? "الاستقطاعات أكبر من إجمالي الراتب، فلا يمكن أن يصبح الصافي سالبًا."
              : apiErrorMessage(err, "تعذر حفظ تعديل القسيمة."),
          ),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <div>
            <DialogTitle>تعديل قسيمة {payslip.employee?.entity?.name ?? ""}</DialogTitle>
            <DialogDescription>
              يُحسب الإجمالي والصافي آليًا. إعادة احتساب المسير تلغي هذا التعديل وتبني القسيمة من جديد.
            </DialogDescription>
          </div>
          <DialogClose />
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-app-status-danger/30 bg-app-status-danger/10 p-3 text-xs text-app-status-danger">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {PAY_FIELDS.map(({ field, label }) => {
                const calculated = payslip.manual_edit?.calculated[field];
                return (
                  <label key={field} className="text-xs font-semibold text-app-label-secondary">
                    {label}
                    <input
                      type="number"
                      required
                      min="0"
                      step="any"
                      value={pay[field]}
                      onChange={(e) => setPay({ ...pay, [field]: e.target.value })}
                      className={`${input} mt-1 font-mono`}
                    />
                    {calculated !== undefined && !same(calculated, Number(pay[field])) && (
                      <span className="text-[10px] font-normal text-app-label-tertiary">المحتسب: {formatNumber(calculated)}</span>
                    )}
                  </label>
                );
              })}
            </div>

            <label className="block text-xs font-semibold text-app-label-secondary">
              سبب التعديل {payChanged && <span className="text-app-status-danger">*</span>}
              <input
                type="text"
                required={payChanged}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مطلوب عند تغيير الراتب أو أجر الحضور أو العمل الإضافي"
                className={`${input} mt-1`}
              />
            </label>

            <LinesEditor
              kind="addition"
              title="البدلات والمكافآت"
              fixed={keptAdditions.map((a) => ({ label: nameOf("addition", a.type), amount: a.amount }))}
              lines={additions}
              onChange={setAdditions}
            />
            <LinesEditor
              kind="deduction"
              title="الاستقطاعات"
              fixed={keptDeductions.map((d) => ({
                label: isAdvanceDeduction(d) ? "استرداد سلفة" : nameOf("deduction", d.type),
                amount: d.amount,
              }))}
              lines={deductions}
              onChange={setDeductions}
            />

            <div className="flex justify-between rounded-xl bg-app-fill-f1 px-4 py-2 text-xs font-bold">
              <span>
                الإجمالي: <span className="font-mono">{formatNumber(gross)}</span>
              </span>
              <span className={net < 0 ? "text-app-status-danger" : "text-app-status-positive"}>
                الصافي: <span className="font-mono">{formatNumber(net)}</span>
              </span>
            </div>
          </DialogBody>
          <DialogFooter>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-app-label-secondary hover:bg-app-fill-f1"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={update.isPending}
              className="rounded-xl bg-app-accent px-5 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              {update.isPending ? "جارٍ الحفظ…" : "حفظ التعديل"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
