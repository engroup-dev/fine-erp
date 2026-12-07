import React from "react";
import { PrintDocument, PrintTable, Cell, PrintDialog, money } from "./PrintDocument";
import { ASSEMBLY_STATUS_LABEL, AssemblyOrder, sizeLabel } from "../../api/endpoints/assemblyOrders";
import { UOM_LABELS } from "../../api/endpoints/inventory";
import { formatDateTime, formatNumber } from "../../lib/utils/format";

const qty = (v: number | string | null | undefined): string =>
  v === null || v === undefined ? "" : formatNumber(v, { maximumFractionDigits: 4 });
const uom = (u?: string | null) => (u ? UOM_LABELS[u] ?? u : "");

/**
 * The A4 manufacturing invoice: the products made and the materials used, each
 * with its warehouse and cost. A draft prints as a pick list (lots left to
 * completion show as automatic, costs blank).
 */
export const AssemblyOrderDocument: React.FC<{ order: AssemblyOrder }> = ({ order }) => {
  const s = order.summary;
  return (
    <PrintDocument
      title="فاتورة تصنيع"
      number={order.number}
      date={order.created_at}
      issuer={null}
      meta={[
        { label: "الحالة", value: ASSEMBLY_STATUS_LABEL[order.status] ?? order.status },
        ...(order.bundle ? [{ label: "قالب الحزمة", value: order.bundle.name }] : []),
        { label: "أنشأه", value: order.created_by?.name ?? "—" },
        ...(order.completed_by && order.completed_at
          ? [{ label: "أتمّه", value: `${order.completed_by.name} — ${formatDateTime(order.completed_at)}` }]
          : []),
        ...(order.journal_entry ? [{ label: "القيد", value: order.journal_entry.reference ?? "—" }] : []),
        ...(order.notes ? [{ label: "ملاحظات", value: order.notes }] : []),
      ]}
      signatures={["مسؤول الإنتاج", "أمين المخزن", "مدير الوحدة"]}
    >
      <h3 className="text-xs font-bold">المنتجات المصنّعة</h3>
      <PrintTable head={["#", "الرمز", "المنتج", "المخزن", "الكمية", "تكلفة الوحدة", "الإجمالي", "اللوت"]}>
        {order.outputs.map((output, i) => (
          <tr key={output.id}>
            <Cell className="w-8 text-center">{i + 1}</Cell>
            <Cell className="font-mono text-[11px]">{output.inventory_item?.code ?? "—"}</Cell>
            <Cell>
              {output.inventory_item?.name ?? "—"}
              {sizeLabel(output.length_m, output.width_m, output.height_m)
                ? ` — ${sizeLabel(output.length_m, output.width_m, output.height_m)}`
                : ""}
            </Cell>
            <Cell>{output.warehouse?.name ?? "—"}</Cell>
            <Cell className="font-mono text-end">
              {qty(output.quantity)} {uom(output.inventory_item?.unit_of_measure)}
            </Cell>
            <Cell className="font-mono text-end">{output.unit_cost === null ? "" : qty(output.unit_cost)}</Cell>
            <Cell className="font-mono text-end">{output.total_cost === null ? "" : money(output.total_cost)}</Cell>
            <Cell className="font-mono text-[11px]">{(output.lots ?? []).map((l) => l.lot_number).join("، ")}</Cell>
          </tr>
        ))}
      </PrintTable>

      <h3 className="text-xs font-bold">المواد المستخدمة</h3>
      <PrintTable head={["#", "الرمز", "المادة", "المخزن", "اللوت", "الكمية", "السعر", "الإجمالي"]}>
        {order.lines.map((line, i) => (
          <tr key={line.id}>
            <Cell className="w-8 text-center">{i + 1}</Cell>
            <Cell className="font-mono text-[11px]">{line.inventory_item?.code ?? "—"}</Cell>
            <Cell>
              {line.inventory_item?.name ?? "—"}
              {sizeLabel(line.length_m, line.width_m, line.height_m)
                ? ` — ${sizeLabel(line.length_m, line.width_m, line.height_m)}`
                : ""}
            </Cell>
            <Cell>{line.warehouse?.name ?? ""}</Cell>
            <Cell className="font-mono text-[11px]">{line.stock_lot?.lot_number ?? "تلقائي"}</Cell>
            <Cell className="font-mono text-end">
              {qty(line.quantity)} {uom(line.inventory_item?.unit_of_measure)}
            </Cell>
            <Cell className="font-mono text-end">{qty(line.unit_price ?? line.unit_cost)}</Cell>
            <Cell className="font-mono text-end">{line.priced_total == null ? "" : money(line.priced_total)}</Cell>
          </tr>
        ))}
      </PrintTable>

      {s.total_cost !== null && (
        <dl className="grid grid-cols-3 gap-2 text-[11px]">
          <div>
            <dt className="text-gray-600">المواد</dt>
            <dd className="font-mono font-bold">{money(s.materials_cost ?? s.total_cost)}</dd>
          </div>
          <div>
            <dt className="text-gray-600">الأجور</dt>
            <dd className="font-mono font-bold">{money(s.labor_cost ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-gray-600">إجمالي الفاتورة</dt>
            <dd className="font-mono font-bold">{money(s.total_cost)}</dd>
          </div>
        </dl>
      )}
    </PrintDocument>
  );
};

export const AssemblyOrderPrintDialog: React.FC<{ order: AssemblyOrder | null; onClose: () => void }> = ({ order, onClose }) => (
  <PrintDialog open={Boolean(order)} onClose={onClose} title="فاتورة تصنيع">
    {order && <AssemblyOrderDocument order={order} />}
  </PrintDialog>
);
