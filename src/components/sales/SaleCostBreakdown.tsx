import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Layers } from "lucide-react";
import apiClient from "../../api/client";
import { formatNumber } from "../../lib/utils/format";

/**
 * User note (Dec 2026): what a sold factory product cost — foam, fabric,
 * sewing, auxiliary materials. Read from the lots the sale drew, followed back
 * to the assembly order that made them (GET /reports/sale-cost-breakdown/{id}).
 */
interface BreakdownComponent {
  label: string;
  kind: "material" | "labor" | "other";
  total: number;
  per_unit: number;
}

interface BreakdownItem {
  inventory_item_id: string;
  item: { id: string; name: string; code: string } | null;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  assembly_orders: string[];
  components: BreakdownComponent[];
}

interface SaleCostBreakdownData {
  sales_order_id: string;
  total_cost: number;
  items: BreakdownItem[];
}

const KIND_STYLE: Record<BreakdownComponent["kind"], string> = {
  material: "bg-app-accent/10 text-app-accent",
  labor: "bg-app-status-info/15 text-app-status-info",
  other: "bg-app-bg-secondary text-app-label-secondary",
};

export const SaleCostBreakdown: React.FC<{ saleId: string }> = ({ saleId }) => {
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["saleCostBreakdown", saleId],
    queryFn: async () =>
      (await apiClient.get<{ data: SaleCostBreakdownData }>(`/reports/sale-cost-breakdown/${saleId}`)).data.data,
    enabled: open,
    retry: false,
  });

  return (
    <div className="rounded-2xl border border-app-separator bg-app-bg-primary shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-start hover:bg-app-bg-secondary/40"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-app-label-primary">
          <Layers className="h-4 w-4 text-app-accent" /> تفصيل تكلفة الفاتورة
        </span>
        <span className="flex items-center gap-2 text-xs text-app-label-secondary">
          {data && <span className="font-mono font-bold text-app-label-primary">{formatNumber(data.total_cost)} د.ل</span>}
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-app-separator p-4 space-y-4 text-xs">
          {isLoading && <div className="text-app-label-secondary">جاري التحميل…</div>}
          {isError && <div className="text-app-label-secondary">لا تملك صلاحية عرض التكاليف، أو تعذّر تحميلها.</div>}
          {data && data.items.length === 0 && <div className="text-app-label-secondary">لا توجد بضاعة صُرفت لهذه الفاتورة بعد.</div>}
          {data?.items.map((item) => (
            <div key={item.inventory_item_id} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="font-bold text-app-label-primary">
                  {item.item?.name ?? "—"}{" "}
                  <span className="font-mono text-[10px] text-app-label-tertiary">{item.item?.code}</span>
                  {item.assembly_orders.length > 0 && (
                    <span className="ms-2 text-[10px] font-normal text-app-label-secondary">
                      من فاتورة التصنيع {item.assembly_orders.join("، ")}
                    </span>
                  )}
                </div>
                <div className="font-mono text-app-label-secondary">
                  {formatNumber(item.quantity)} × {formatNumber(item.unit_cost)} = {" "}
                  <span className="font-bold text-app-label-primary">{formatNumber(item.total_cost)} د.ل</span>
                </div>
              </div>
              <table className="w-full">
                <thead className="text-app-label-secondary">
                  <tr className="border-b border-app-separator">
                    <th className="py-1.5 text-start font-semibold">البند</th>
                    <th className="py-1.5 text-end font-semibold">للوحدة</th>
                    <th className="py-1.5 text-end font-semibold">الإجمالي</th>
                    <th className="py-1.5 text-end font-semibold">النسبة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-app-separator">
                  {item.components.map((c) => (
                    <tr key={`${c.kind}-${c.label}`}>
                      <td className="py-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${KIND_STYLE[c.kind]}`}>{c.label}</span>
                      </td>
                      <td className="py-1.5 text-end font-mono">{formatNumber(c.per_unit)}</td>
                      <td className="py-1.5 text-end font-mono font-bold">{formatNumber(c.total)}</td>
                      <td className="py-1.5 text-end font-mono text-app-label-secondary">
                        {item.total_cost > 0 ? `${formatNumber((c.total / item.total_cost) * 100, { maximumFractionDigits: 1 })}%` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
