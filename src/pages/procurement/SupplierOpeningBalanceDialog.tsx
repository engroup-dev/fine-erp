import React, { useState } from "react";
import type { Supplier } from "../../types/procurement";
import { usePostSupplierOpeningBalance } from "../../hooks/useProcurement";
import { supplierErrorMessage } from "../../api/endpoints/procurement";
import { toast } from "../../stores/toastStore";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogBody, DialogFooter } from "../../components/ui/Dialog";

/**
 * What the company already owed a supplier — or had advanced to it — on the
 * day it started using the system. Posts once on the supplier's own ledger
 * account against «أرصدة افتتاحية» (34); a later correction is a manual entry.
 */
interface SupplierOpeningBalanceDialogProps {
  supplier: Supplier | null;
  onClose: () => void;
}

type Direction = "payable" | "advance";

export const SupplierOpeningBalanceDialog: React.FC<SupplierOpeningBalanceDialogProps> = ({ supplier, onClose }) => (
  <Dialog open={supplier !== null} onOpenChange={(open) => !open && onClose()}>
    {supplier && <OpeningForm key={supplier.id} supplier={supplier} onClose={onClose} />}
  </Dialog>
);

const OpeningForm: React.FC<{ supplier: Supplier; onClose: () => void }> = ({ supplier, onClose }) => {
  const post = usePostSupplierOpeningBalance();
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<Direction>("payable");
  const [entryDate, setEntryDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!amount.trim() || Number.isNaN(value) || value <= 0) {
      setError("أدخل مبلغاً أكبر من صفر.");
      return;
    }
    setError(null);
    post.mutate(
      { id: supplier.id, amount: direction === "payable" ? value : -value, entryDate: entryDate || undefined },
      {
        onSuccess: () => {
          toast.success(`تم ترحيل الرصيد الافتتاحي للمورد «${supplier.name}».`);
          onClose();
        },
        onError: (err) => setError(supplierErrorMessage(err, "تعذر ترحيل الرصيد الافتتاحي.")),
      }
    );
  };

  const inputClass =
    "w-full rounded-xl border border-app-separator bg-app-bg-secondary px-3 py-2 text-xs text-app-label-primary focus:border-app-accent focus:outline-none";

  return (
    <DialogContent size="md">
      <form onSubmit={submit}>
        <DialogHeader>
          <DialogTitle>رصيد افتتاحي — {supplier.name}</DialogTitle>
          <DialogClose />
        </DialogHeader>
        <DialogBody>
          <div className="space-y-4 text-xs" dir="rtl">
            <p className="text-app-label-secondary">
              الرصيد القائم مع المورد قبل بدء العمل على المنظومة. يُرحَّل مرة واحدة على حساب المورد
              {supplier.account ? <span className="font-mono"> ({supplier.account.account_code})</span> : null} مقابل
              حساب «أرصدة افتتاحية»، ويظهر في أرصدة الموردين وكشف حساب المورد. أي تصحيح لاحق يكون بقيد تسوية يدوي.
            </p>

            {!supplier.account && (
              <div className="rounded-xl border border-app-status-orange/30 bg-app-status-orange/10 p-3 text-app-status-orange">
                المورد غير مربوط بحساب في شجرة الحسابات — اربطه بحساب من «تعديل» أولاً.
              </div>
            )}

            <fieldset className="flex gap-4">
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={direction === "payable"} onChange={() => setDirection("payable")} />
                مستحق للمورد (علينا)
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={direction === "advance"} onChange={() => setDirection("advance")} />
                دفعة مقدمة للمورد (لنا)
              </label>
            </fieldset>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block font-semibold text-app-label-secondary mb-1">
                  المبلغ (د.ل) <span className="text-app-status-danger">*</span>
                </span>
                <input
                  type="number" min="0" step="0.01" required value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={`${inputClass} font-mono`} placeholder="0.00"
                />
              </label>
              <label className="block">
                <span className="block font-semibold text-app-label-secondary mb-1">تاريخ الرصيد (اختياري — اليوم افتراضيًا)</span>
                <input
                  type="date" value={entryDate} max={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            {error && (
              <div className="rounded-xl border border-app-status-danger/30 bg-app-status-danger/10 p-3 text-app-status-danger">
                {error}
              </div>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <button
            type="submit"
            disabled={post.isPending || !supplier.account}
            className="rounded-xl bg-app-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-50"
          >
            {post.isPending ? "جاري الترحيل..." : "ترحيل الرصيد الافتتاحي"}
          </button>
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-app-label-secondary">
            إلغاء
          </button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
};
