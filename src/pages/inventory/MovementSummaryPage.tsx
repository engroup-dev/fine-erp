import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeftRight, Download, Printer } from "lucide-react";
import { useMovementSummary } from "../../hooks/useStockMovementCard";
import { useWarehouses } from "../../hooks/useWarehouses";
import type { MovementSummaryParams, MovementSummaryRow } from "../../api/endpoints/stockMovementCard";
import { ITEM_TYPE_LABELS } from "../../api/endpoints/categories";
import { formatNumber } from "../../lib/utils/format";
import { downloadCsv, toCsv } from "../../lib/utils/csv";
import { PrintDialog, PrintDocument, PrintTable, Cell } from "../../components/print/PrintDocument";

const isoDate = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const qty = (v: number) => formatNumber(v, { maximumFractionDigits: 4 });

const inputClass =
  "rounded-xl border border-app-separator bg-app-bg-secondary px-3 py-1.5 text-xs text-app-label-primary focus:border-app-accent focus:outline-none";

/** «وارد 50 مشتريات، 5 مرتجع» — the kinds behind a total. */
const breakdown = (groups: Record<string, number>, labels: Record<string, string>) =>
  Object.entries(groups)
    .filter(([, v]) => v > 0)
    .map(([g, v]) => `${labels[g] ?? g}: ${qty(v)}`)
    .join("، ");

/**
 * «حركة المواد الواردة والصادرة» (user note, Dec 20, 2026): every material's
 * opening, in, out and closing for a period, in quantity and value, with the
 * kinds of movement behind each total. A row opens that material's card.
 */
export const MovementSummaryPage: React.FC = () => {
  const navigate = useNavigate();
  const now = new Date();
  const [from, setFrom] = useState(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(isoDate(now));
  const [warehouseId, setWarehouseId] = useState("");
  const [itemType, setItemType] = useState("");
  const [search, setSearch] = useState("");
  const [submitted, setSubmitted] = useState<MovementSummaryParams | null>(null);
  const [printing, setPrinting] = useState(false);

  const { data: warehouses } = useWarehouses();
  const { data, isLoading, isError } = useMovementSummary(submitted);

  const rows: MovementSummaryRow[] = useMemo(() => data?.items ?? [], [data]);
  const labels = data?.group_labels ?? {};
  const warehouseName = warehouses?.find((w) => w.id === submitted?.warehouse_id)?.name ?? "كل المخازن";

  const show = () =>
    setSubmitted({
      from,
      to,
      warehouse_id: warehouseId || undefined,
      item_type: itemType || undefined,
      search: search.trim() || undefined,
    });

  const openCard = (row: MovementSummaryRow) => {
    if (!submitted) return;
    const query = new URLSearchParams({ from: submitted.from, to: submitted.to });
    if (submitted.warehouse_id) query.set("warehouse_id", submitted.warehouse_id);
    navigate(`/inventory/items/${row.item.id}/movement-card?${query.toString()}`);
  };

  const exportCsv = () => {
    if (!data) return;
    const csv = toCsv<MovementSummaryRow>(rows, [
      { header: "الرمز", value: (r) => r.item.code },
      { header: "المادة", value: (r) => r.item.name },
      { header: "الوحدة", value: (r) => r.item.unit ?? "" },
      { header: "رصيد أول المدة", value: (r) => r.opening_qty },
      { header: "قيمة أول المدة", value: (r) => r.opening_value },
      { header: "الوارد", value: (r) => r.in_qty },
      { header: "قيمة الوارد", value: (r) => r.in_value },
      { header: "تفصيل الوارد", value: (r) => breakdown(r.in_by_group, labels) },
      { header: "الصادر", value: (r) => r.out_qty },
      { header: "قيمة الصادر", value: (r) => r.out_value },
      { header: "تفصيل الصادر", value: (r) => breakdown(r.out_by_group, labels) },
      { header: "رصيد آخر المدة", value: (r) => r.closing_qty },
      { header: "قيمة آخر المدة", value: (r) => r.closing_value },
    ]);
    downloadCsv(`حركة-المواد-${data.from}-${data.to}.csv`, csv);
  };

  return (
    <div className="space-y-4 p-6" dir="rtl">
      <div className="flex flex-wrap items-center gap-3">
        <ArrowLeftRight className="h-6 w-6 text-app-accent" />
        <div>
          <h1 className="text-lg font-bold text-app-label-primary">حركة المواد الواردة والصادرة</h1>
          <p className="text-xs text-app-label-secondary">
            رصيد أول المدة والوارد والصادر ورصيد آخر المدة لكل مادة، بالكمية والقيمة. اضغط على مادة لفتح كرت حركتها.
          </p>
        </div>
        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPrinting(true)}
            disabled={!data || rows.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-app-separator bg-app-bg-primary px-3 py-1.5 text-xs font-semibold text-app-label-primary hover:bg-app-fill-f1 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" /> طباعة
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!data || rows.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-app-separator bg-app-bg-primary px-3 py-1.5 text-xs font-semibold text-app-label-primary hover:bg-app-fill-f1 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> تصدير CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-app-separator bg-app-bg-primary p-3 shadow-sm">
        <label className="flex items-center gap-2 text-xs text-app-label-secondary">
          من
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
        </label>
        <label className="flex items-center gap-2 text-xs text-app-label-secondary">
          إلى
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
        </label>
        <label className="flex items-center gap-2 text-xs text-app-label-secondary">
          المخزن
          <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={inputClass}>
            <option value="">كل المخازن</option>
            {warehouses?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-app-label-secondary">
          النوع
          <select value={itemType} onChange={(e) => setItemType(e.target.value)} className={inputClass}>
            <option value="">كل الأنواع</option>
            {Object.entries(ITEM_TYPE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && show()}
          placeholder="بحث باسم المادة أو رمزها…"
          className={`${inputClass} w-52`}
        />
        <button
          type="button"
          onClick={show}
          disabled={!from || !to}
          className="rounded-xl bg-app-accent px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          عرض
        </button>
      </div>

      {!submitted && (
        <div className="flex h-40 items-center justify-center text-xs text-app-label-secondary">
          حدد الفترة ثم اضغط «عرض».
        </div>
      )}
      {submitted && isLoading && (
        <div className="flex h-40 items-center justify-center text-xs text-app-label-secondary">جارٍ التحميل…</div>
      )}
      {submitted && isError && (
        <div className="rounded-2xl border border-app-status-danger/30 bg-app-status-danger/10 p-4 text-xs text-app-status-danger">
          تعذر تحميل تقرير حركة المواد.
        </div>
      )}

      {data && (
        <div className="overflow-x-auto rounded-2xl border border-app-separator bg-app-bg-primary shadow-sm">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-app-separator bg-app-bg-secondary text-[11px] font-bold text-app-label-secondary">
                <th className="px-3 py-2 text-start" rowSpan={2}>
                  المادة
                </th>
                <th className="px-3 py-1 text-center" colSpan={2}>
                  أول المدة
                </th>
                <th className="px-3 py-1 text-center text-app-status-positive" colSpan={2}>
                  الوارد
                </th>
                <th className="px-3 py-1 text-center text-app-status-danger" colSpan={2}>
                  الصادر
                </th>
                <th className="px-3 py-1 text-center" colSpan={2}>
                  آخر المدة
                </th>
              </tr>
              <tr className="border-b border-app-separator bg-app-bg-secondary text-[10px] text-app-label-tertiary">
                {["الكمية", "القيمة", "الكمية", "القيمة", "الكمية", "القيمة", "الكمية", "القيمة"].map((h, i) => (
                  <th key={i} className="px-3 py-1 text-end font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-app-separator">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-app-label-secondary">
                    لا توجد حركات أو أرصدة في هذه الفترة.
                  </td>
                </tr>
              )}
              {rows.map((row) => (
                <tr
                  key={row.item.id}
                  onClick={() => openCard(row)}
                  className="cursor-pointer hover:bg-app-fill-f1/50"
                  title="فتح كرت حركة المادة"
                >
                  <td className="px-3 py-2">
                    <div className="font-semibold text-app-label-primary">{row.item.name}</div>
                    <div className="font-mono text-[10px] text-app-label-tertiary">
                      {row.item.code}
                      {row.item.unit ? ` · ${row.item.unit}` : ""}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-end font-mono">{qty(row.opening_qty)}</td>
                  <td className="px-3 py-2 text-end font-mono text-app-label-secondary">{formatNumber(row.opening_value)}</td>
                  <td className="px-3 py-2 text-end font-mono text-app-status-positive" title={breakdown(row.in_by_group, labels)}>
                    {row.in_qty > 0 ? qty(row.in_qty) : "—"}
                  </td>
                  <td className="px-3 py-2 text-end font-mono text-app-label-secondary">
                    {row.in_value ? formatNumber(row.in_value) : "—"}
                  </td>
                  <td className="px-3 py-2 text-end font-mono text-app-status-danger" title={breakdown(row.out_by_group, labels)}>
                    {row.out_qty > 0 ? qty(row.out_qty) : "—"}
                  </td>
                  <td className="px-3 py-2 text-end font-mono text-app-label-secondary">
                    {row.out_value ? formatNumber(row.out_value) : "—"}
                  </td>
                  <td className="px-3 py-2 text-end font-mono font-bold">{qty(row.closing_qty)}</td>
                  <td className="px-3 py-2 text-end font-mono text-app-label-secondary">{formatNumber(row.closing_value)}</td>
                </tr>
              ))}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-app-separator bg-app-bg-secondary font-bold">
                  <td className="px-3 py-2">الإجمالي ({rows.length} مادة)</td>
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 text-end font-mono">{formatNumber(data.totals.opening_value)}</td>
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 text-end font-mono">{formatNumber(data.totals.in_value)}</td>
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 text-end font-mono">{formatNumber(data.totals.out_value)}</td>
                  <td className="px-3 py-2" />
                  <td className="px-3 py-2 text-end font-mono">{formatNumber(data.totals.closing_value)}</td>
                </tr>
              </tfoot>
            )}
          </table>
          <p className="border-t border-app-separator px-3 py-2 text-[10px] text-app-label-tertiary">
            القيمة = الكمية × تكلفة الوحدة في كل حركة. مرّر المؤشر على الوارد أو الصادر لرؤية تفصيله حسب نوع الحركة.
          </p>
        </div>
      )}

      <PrintDialog open={printing && Boolean(data)} onClose={() => setPrinting(false)} title="طباعة حركة المواد">
        {data && (
          <PrintDocument
            title="حركة المواد الواردة والصادرة"
            number={`${data.from} → ${data.to}`}
            meta={[
              { label: "الفترة", value: `${data.from} — ${data.to}` },
              { label: "المخزن", value: warehouseName },
              { label: "عدد المواد", value: String(rows.length) },
            ]}
            signatures={["أمين المخزن", "المحاسب"]}
          >
            <PrintTable
              head={["المادة", "أول المدة", "الوارد", "تفصيل الوارد", "الصادر", "تفصيل الصادر", "آخر المدة", "قيمة آخر المدة"]}
            >
              {rows.map((row) => (
                <tr key={row.item.id}>
                  <Cell>
                    {row.item.name} <span className="font-mono text-[10px]">({row.item.code})</span>
                  </Cell>
                  <Cell className="text-end font-mono">{qty(row.opening_qty)}</Cell>
                  <Cell className="text-end font-mono">{qty(row.in_qty)}</Cell>
                  <Cell className="text-[10px]">{breakdown(row.in_by_group, labels)}</Cell>
                  <Cell className="text-end font-mono">{qty(row.out_qty)}</Cell>
                  <Cell className="text-[10px]">{breakdown(row.out_by_group, labels)}</Cell>
                  <Cell className="text-end font-mono">{qty(row.closing_qty)}</Cell>
                  <Cell className="text-end font-mono">{formatNumber(row.closing_value)}</Cell>
                </tr>
              ))}
              <tr className="font-bold">
                <Cell colSpan={7}>إجمالي قيمة آخر المدة</Cell>
                <Cell className="text-end font-mono">{formatNumber(data.totals.closing_value)}</Cell>
              </tr>
            </PrintTable>
          </PrintDocument>
        )}
      </PrintDialog>
    </div>
  );
};

export default MovementSummaryPage;
