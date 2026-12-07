import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Printer, XCircle } from "lucide-react";
import { useAssemblyOrder, useCancelAssemblyOrder, useCompleteAssemblyOrder } from "../../hooks/useAssemblyOrders";
import { usePermissions } from "../../hooks/usePermissions";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { AssemblyOrderPrintDialog } from "../../components/print/AssemblyOrderDocument";
import { AssemblyLaborSection } from "./AssemblyLaborSection";
import { toast } from "../../stores/toastStore";
import { UOM_LABELS } from "../../api/endpoints/inventory";
import { formatDateTime, formatNumber } from "../../lib/utils/format";
import {
  ASSEMBLY_STATUS_LABEL,
  ASSEMBLY_STATUS_ORDER,
  ASSEMBLY_STATUS_STYLE,
  assemblyErrorMessage,
  sizeLabel,
} from "../../api/endpoints/assemblyOrders";

const qty4 = (v: number | string | null | undefined): string =>
  v === null || v === undefined || v === "" ? "—" : formatNumber(v, { maximumFractionDigits: 4 });
const money = (v: number | string | null | undefined): string =>
  v === null || v === undefined ? "—" : `${formatNumber(v)} د.ل`;
const uom = (u?: string | null) => (u ? UOM_LABELS[u] ?? u : "");

/**
 * One manufacturing invoice: header and status chips, its products with their
 * costs and lots, and its materials with the price and actual cost of each. A
 * draft is completed (moves the stock and posts the entry) or cancelled
 * (nothing was reserved).
 */
export const AssemblyOrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("edit-manufacturing-invoices|edit-furniture");

  const { data: order, isLoading } = useAssemblyOrder(id);
  const complete = useCompleteAssemblyOrder();
  const cancel = useCancelAssemblyOrder();

  const [confirmAction, setConfirmAction] = useState<"complete" | "cancel" | null>(null);
  const [isPrintOpen, setIsPrintOpen] = useState(false);

  const handleConfirm = async () => {
    if (!order || !confirmAction) return;
    try {
      if (confirmAction === "complete") {
        const done = await complete.mutateAsync({ id: order.id, recordVersion: order.record_version });
        toast.success(
          `تم إتمام ${done.number} — دخلت المنتجات المخزن بتكلفة ${money(done.summary.total_cost)}`,
        );
      } else {
        await cancel.mutateAsync({ id: order.id, recordVersion: order.record_version });
        toast.success(`تم إلغاء ${order.number}.`);
      }
    } catch (err) {
      toast.error(assemblyErrorMessage(err, "تعذّر تنفيذ الإجراء."));
    }
    setConfirmAction(null);
  };

  if (isLoading) {
    return <div className="flex h-64 items-center justify-center text-xs text-app-label-secondary">جارٍ تحميل فاتورة التصنيع…</div>;
  }

  if (!order) {
    return <div className="p-6 text-center text-xs text-app-label-secondary">تعذر العثور على فاتورة التصنيع.</div>;
  }

  const s = order.summary;
  const isDraft = order.status === "draft";
  const productSummary = order.outputs
    .map((o) => `${qty4(o.quantity)} ${uom(o.inventory_item?.unit_of_measure)} ${o.inventory_item?.name ?? "—"} إلى ${o.warehouse?.name ?? "—"}`)
    .join("، ");

  return (
    <div className="space-y-6 p-6" dir="rtl">
      <button
        onClick={() => navigate("/manufacturing-invoices")}
        className="flex items-center gap-1 text-xs font-semibold text-app-accent hover:underline w-fit"
      >
        <ArrowRight className="h-4 w-4" />
        العودة إلى فواتير التصنيع
      </button>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-app-label-primary flex items-center gap-2">
            <span className="font-mono">{order.number}</span>
            <span className={`px-2 py-1 text-[10px] font-bold rounded-full ${ASSEMBLY_STATUS_STYLE[order.status]}`}>
              {ASSEMBLY_STATUS_LABEL[order.status]}
            </span>
          </h1>
          <p className="text-xs text-app-label-secondary">
            {productSummary}
            {order.bundle ? ` — من قالب الحزمة: ${order.bundle.name}` : ""}
          </p>
          <p className="text-[11px] text-app-label-tertiary">
            أنشأه {order.created_by?.name ?? "—"} في {formatDateTime(order.created_at)}
            {order.completed_by && order.completed_at ? ` · أتمّه ${order.completed_by.name} في ${formatDateTime(order.completed_at)}` : ""}
            {order.cancelled_at ? ` · أُلغي في ${formatDateTime(order.cancelled_at)}` : ""}
            {order.journal_entry ? ` · القيد ${order.journal_entry.reference ?? ""}` : ""}
          </p>
          {order.notes && <p className="text-[11px] text-app-label-secondary">ملاحظات: {order.notes}</p>}

          {/* Status-chip bar */}
          {order.status !== "cancelled" && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {ASSEMBLY_STATUS_ORDER.map((st) => {
                const reached = ASSEMBLY_STATUS_ORDER.indexOf(st) <= ASSEMBLY_STATUS_ORDER.indexOf(order.status);
                return (
                  <span
                    key={st}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      st === order.status
                        ? "bg-app-accent text-white"
                        : reached
                          ? "bg-app-accent/15 text-app-accent"
                          : "bg-app-fill-f1 text-app-label-tertiary"
                    }`}
                  >
                    {ASSEMBLY_STATUS_LABEL[st]}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsPrintOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-app-separator bg-app-bg-secondary px-3 py-2 text-xs font-semibold text-app-label-primary hover:bg-app-fill-f1 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" /> طباعة
          </button>
          {isDraft && canEdit && (
            <>
              <button
                onClick={() => setConfirmAction("cancel")}
                className="flex items-center gap-1.5 rounded-xl border border-app-status-danger/30 bg-app-status-danger/10 px-3 py-2 text-xs font-semibold text-app-status-danger hover:bg-app-status-danger/20 transition-colors"
              >
                <XCircle className="w-3.5 h-3.5" /> إلغاء الفاتورة
              </button>
              <button
                onClick={() => setConfirmAction("complete")}
                className="flex items-center gap-1.5 rounded-xl bg-app-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-90 transition-all active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4" /> إتمام التصنيع
              </button>
            </>
          )}
        </div>
      </div>

      {/* Cost summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-app-separator bg-app-bg-primary p-3">
          <div className="text-[11px] text-app-label-secondary">المواد</div>
          <div className="font-mono text-sm font-bold text-app-label-primary">{formatNumber(s.lines_total)}</div>
        </div>
        <div className="rounded-xl border border-app-separator bg-app-bg-primary p-3">
          <div className="text-[11px] text-app-label-secondary">
            {s.total_cost === null ? "تقدير المواد" : "تكلفة الفاتورة"}
          </div>
          <div className="font-mono text-sm font-bold text-app-label-primary">
            {money(s.total_cost ?? s.estimated_materials_cost ?? null)}
          </div>
          {s.total_cost !== null && (
            <div className="text-[10px] text-app-label-tertiary">
              مواد {money(s.materials_cost ?? s.total_cost)} + أجور {money(s.labor_cost ?? 0)}
            </div>
          )}
        </div>
        <div className="rounded-xl border border-app-separator bg-app-bg-primary p-3">
          <div className="text-[11px] text-app-label-secondary">تكلفة المواد الفعلية</div>
          <div className="font-mono text-sm font-bold text-app-label-primary">{money(s.materials_actual_cost ?? null)}</div>
        </div>
        <div className="rounded-xl border border-app-separator bg-app-bg-primary p-3">
          <div className="text-[11px] text-app-label-secondary">فرق الأسعار (حساب 52)</div>
          <div className="font-mono text-sm font-bold text-app-label-primary">{money(s.variance ?? null)}</div>
        </div>
      </div>

      {/* Products */}
      <div className="overflow-x-auto rounded-2xl border border-app-separator bg-app-bg-primary shadow-sm">
        <table className="w-full text-start text-xs">
          <thead className="border-b border-app-separator bg-app-bg-secondary text-app-label-secondary font-bold">
            <tr>
              <th className="px-3 py-3 text-start">المنتج</th>
              <th className="px-3 py-3 text-start">المخزن</th>
              <th className="px-3 py-3 text-end">الكمية</th>
              <th className="px-3 py-3 text-end">النسبة</th>
              <th className="px-3 py-3 text-end">تكلفة الوحدة</th>
              <th className="px-3 py-3 text-end">الإجمالي</th>
              <th className="px-3 py-3 text-start">اللوتات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-app-separator text-app-label-primary">
            {order.outputs.map((output) => (
              <tr key={output.id}>
                <td className="px-3 py-2">
                  <div className="font-medium">{output.inventory_item?.name ?? "—"}</div>
                  <div className="text-[10px] font-mono text-app-label-tertiary">
                    {output.inventory_item?.code}
                    {sizeLabel(output.length_m, output.width_m, output.height_m)
                      ? ` · ${sizeLabel(output.length_m, output.width_m, output.height_m)}`
                      : ""}
                  </div>
                </td>
                <td className="px-3 py-2">{output.warehouse?.name ?? "—"}</td>
                <td className="px-3 py-2 text-end font-mono">
                  {qty4(output.quantity)} <span className="text-[10px] text-app-label-tertiary">{uom(output.inventory_item?.unit_of_measure)}</span>
                </td>
                <td className="px-3 py-2 text-end font-mono">
                  {output.cost_percent === null ? "حسب الكمية" : `${qty4(output.cost_percent)}%`}
                </td>
                <td className="px-3 py-2 text-end font-mono">{output.unit_cost === null ? "—" : qty4(output.unit_cost)}</td>
                <td className="px-3 py-2 text-end font-mono font-bold">{money(output.total_cost)}</td>
                <td className="px-3 py-2 font-mono text-[11px]">
                  {(output.lots ?? []).length === 0
                    ? "—"
                    : (output.lots ?? []).map((lot) => <div key={lot.id}>{lot.lot_number}</div>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isDraft && (
        <div className="rounded-xl border border-app-separator bg-app-bg-secondary p-3 text-[11px] text-app-label-secondary">
          المسودة لا تحجز شيئاً. عند الإتمام تُصرف كل مادة من لوتها المختار أو من الأقدم المطابق في مخزنها، ويُرفض الإتمام كاملاً إن لم يكفِ المخزون.
        </div>
      )}

      {/* Components and cost breakdown */}
      <div className="overflow-x-auto rounded-2xl border border-app-separator bg-app-bg-primary shadow-sm">
        <table className="w-full text-start text-xs">
          <thead className="border-b border-app-separator bg-app-bg-secondary text-app-label-secondary font-bold">
            <tr>
              <th className="px-3 py-3 text-start w-10">#</th>
              <th className="px-3 py-3 text-start">المادة</th>
              <th className="px-3 py-3 text-start">من مخزن</th>
              <th className="px-3 py-3 text-start">المقاس</th>
              <th className="px-3 py-3 text-start">اللوت</th>
              <th className="px-3 py-3 text-end">الكمية</th>
              <th className="px-3 py-3 text-end">السعر</th>
              <th className="px-3 py-3 text-end">التكلفة الفعلية</th>
              <th className="px-3 py-3 text-end">الإجمالي</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-app-separator text-app-label-primary">
            {order.lines.map((line, i) => (
              <tr key={line.id}>
                <td className="px-3 py-2 font-mono text-app-label-tertiary">{i + 1}</td>
                <td className="px-3 py-2">
                  <div className="font-medium">{line.inventory_item?.name ?? "—"}</div>
                  <div className="text-[10px] font-mono text-app-label-tertiary">{line.inventory_item?.code}</div>
                </td>
                <td className="px-3 py-2">{line.warehouse?.name ?? "أي مخزن"}</td>
                <td className="px-3 py-2 font-mono text-[11px]">{sizeLabel(line.length_m, line.width_m, line.height_m) ?? "—"}</td>
                <td className="px-3 py-2">
                  {line.stock_lot ? (
                    <span className="font-mono text-[11px]">{line.stock_lot.lot_number}</span>
                  ) : (
                    <span className="text-[11px] text-app-label-tertiary">تلقائي — الأقدم أولاً</span>
                  )}
                </td>
                <td className="px-3 py-2 text-end font-mono">
                  {qty4(line.quantity)} <span className="text-[10px] text-app-label-tertiary">{uom(line.inventory_item?.unit_of_measure)}</span>
                </td>
                <td className="px-3 py-2 text-end font-mono">
                  {line.unit_price == null ? "الفعلي" : formatNumber(line.unit_price, { maximumFractionDigits: 4 })}
                </td>
                <td className="px-3 py-2 text-end font-mono">
                  {line.unit_cost === null ? "—" : formatNumber(line.unit_cost, { maximumFractionDigits: 4 })}
                </td>
                <td className="px-3 py-2 text-end font-mono font-bold">{money(line.priced_total)}</td>
              </tr>
            ))}
          </tbody>
          {s.total_cost !== null && (
            <tfoot className="border-t border-app-separator bg-app-bg-secondary font-bold">
              <tr>
                <td colSpan={8} className="px-3 py-2 text-end">
                  إجمالي المواد
                </td>
                <td className="px-3 py-2 text-end font-mono">{money(s.materials_cost ?? s.total_cost)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <AssemblyLaborSection order={order} canEdit={canEdit} />

      <AssemblyOrderPrintDialog order={isPrintOpen ? order : null} onClose={() => setIsPrintOpen(false)} />

      <ConfirmDialog
        isOpen={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirm}
        title={confirmAction === "complete" ? "إتمام التصنيع" : "إلغاء فاتورة التصنيع"}
        message={
          confirmAction === "complete"
            ? `ستُصرف مواد "${order.number}" من مخازنها، ويدخل: ${productSummary}، ويُرحّل القيد. لا يمكن التراجع.`
            : `سيُلغى "${order.number}". لم يُحجز له شيء، فلا أثر على المخزون.`
        }
        confirmText={confirmAction === "complete" ? "إتمام" : "إلغاء الفاتورة"}
        cancelText="تراجع"
        variant={confirmAction === "cancel" ? "danger" : "primary"}
        isLoading={complete.isPending || cancel.isPending}
      />
    </div>
  );
};
