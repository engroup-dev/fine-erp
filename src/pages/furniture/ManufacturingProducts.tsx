import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { AsyncSearchableSelect } from "../../components/ui/AsyncSearchableSelect";
import { inventoryApi, UOM_LABELS } from "../../api/endpoints/inventory";
import type { InventoryItem } from "../../api/endpoints/inventory";
import { formatNumber } from "../../lib/utils/format";

/** One product row of a new manufacturing invoice. */
export interface ProductDraft {
  key: string;
  item: InventoryItem | null;
  qty: string;
  warehouseId: string;
  length: string;
  width: string;
  height: string;
  /** Used only once the user splits the cost by hand. */
  percent: string;
}

let productSeq = 0;

export const emptyProduct = (warehouseId = ""): ProductDraft => ({
  key: `p${++productSeq}`,
  item: null,
  qty: "1",
  warehouseId,
  length: "",
  width: "",
  height: "",
  percent: "",
});

const round4 = (n: number) => Math.round(n * 10000) / 10000;
export const productQtyValid = (p: ProductDraft) => p.qty.trim() !== "" && round4(Number(p.qty)) >= 0.0001;

/** Pieces that must carry a size (AssemblyOrderService::resolveOutputs). */
const needsSize = (item: InventoryItem | null) =>
  item !== null &&
  (item.item_type === "cut_template_piece" ||
    item.item_type === "slice" ||
    (item.price_basis === "m3" && item.unit_of_measure !== "m3"));

/** The row's size; null when none is given, "invalid" when only part of it is. */
export const productSize = (p: ProductDraft): [number, number, number] | null | "invalid" => {
  const raw = [p.length, p.width, p.height].map((d) => d.trim());
  if (raw.every((d) => d === "")) return null;
  const dims = raw.map(Number);
  if (raw.some((d) => d === "") || dims.some((d) => Number.isNaN(d) || d <= 0)) return "invalid";
  return [dims[0], dims[1], dims[2]];
};

/** Products measured in different units cannot be split by quantity. */
export const mixedUnits = (products: ProductDraft[]) =>
  new Set(products.map((p) => p.item?.unit_of_measure).filter(Boolean)).size > 1;

/** Each product's share of the cost, in percent: typed, or its share of the quantity. */
export const costShares = (products: ProductDraft[], manual: boolean): number[] => {
  if (manual) return products.map((p) => Number(p.percent) || 0);
  const total = products.reduce((sum, p) => sum + (productQtyValid(p) ? Number(p.qty) : 0), 0);
  return products.map((p) => (total > 0 && productQtyValid(p) ? (Number(p.qty) / total) * 100 : 0));
};

export const productProblems = (p: ProductDraft): string[] => {
  const problems: string[] = [];
  if (!p.item) problems.push("اختر المنتج");
  if (!productQtyValid(p)) problems.push("الكمية أكبر من صفر");
  if (!p.warehouseId) problems.push("اختر المخزن");
  const size = productSize(p);
  if (size === "invalid") problems.push("المقاس: الأبعاد الثلاثة موجبة أو لا شيء");
  else if (size === null && needsSize(p.item)) problems.push("أدخل مقاس القطعة");
  return problems;
};

const cellInput =
  "w-full rounded-lg border border-app-separator bg-app-bg-secondary px-2 py-1 text-xs font-mono focus:border-app-accent focus:outline-none";

/** The products side of the invoice: what comes out, how much, where it goes and its share of the cost. */
export const ManufacturingProducts: React.FC<{
  products: ProductDraft[];
  warehouses: { id: string; label: string }[];
  manual: boolean;
  /** The invoice total when it can be estimated, to show each product's unit cost. */
  total: number | null;
  onChange: (products: ProductDraft[]) => void;
  onManualChange: (manual: boolean) => void;
}> = ({ products, warehouses, manual, total, onChange, onManualChange }) => {
  const shares = costShares(products, manual);
  const several = products.length > 1;
  const set = (key: string, patch: Partial<ProductDraft>) =>
    onChange(products.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  /** The first typed percentage starts from the split shown so far. */
  const typePercent = (key: string, value: string) => {
    onChange(
      products.map((p, i) => ({
        ...p,
        percent: p.key === key ? value : manual ? p.percent : String(Math.round(shares[i] * 100) / 100),
      })),
    );
    onManualChange(true);
  };

  const percentTotal = round4(shares.reduce((sum, s) => sum + s, 0));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-app-label-primary">المنتجات المصنّعة ({formatNumber(products.length)})</h2>
        <button
          type="button"
          onClick={() => onChange([...products, emptyProduct(products[products.length - 1]?.warehouseId)])}
          className="flex items-center gap-1.5 rounded-xl border border-app-separator bg-app-bg-secondary px-3 py-1.5 text-xs font-semibold text-app-label-primary hover:bg-app-fill-f1 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" /> إضافة منتج
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-app-separator bg-app-bg-primary shadow-sm">
        <table className="w-full text-start text-xs">
          <thead className="border-b border-app-separator bg-app-bg-secondary text-app-label-secondary font-bold">
            <tr>
              <th className="px-3 py-3 text-start min-w-56">المنتج</th>
              <th className="px-3 py-3 text-start w-28">الكمية</th>
              <th className="px-3 py-3 text-start min-w-40">يُورَّد إلى مخزن</th>
              <th className="px-3 py-3 text-start w-56">المقاس (م)</th>
              {several && <th className="px-3 py-3 text-start w-24">نسبة التكلفة %</th>}
              <th className="px-3 py-3 text-end">تكلفة الوحدة</th>
              <th className="px-3 py-3 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-app-separator text-app-label-primary">
            {products.map((product, index) => {
              const problems = productProblems(product);
              const unit = product.item?.unit_of_measure;
              return (
                <tr key={product.key} className="align-top">
                  <td className="px-3 py-2">
                    <AsyncSearchableSelect<InventoryItem>
                      value={product.item}
                      onChange={(item) =>
                        set(product.key, {
                          item,
                          length: needsSize(item) && item?.length_m ? String(Number(item.length_m)) : "",
                          width: needsSize(item) && item?.width_m ? String(Number(item.width_m)) : "",
                          height: needsSize(item) && item?.height_m ? String(Number(item.height_m)) : "",
                        })
                      }
                      queryKey={["manufacturingProductItems"]}
                      fetcher={async ({ search, page }) => {
                        const res = await inventoryApi.getItems({ search: search || undefined, page, per_page: 20 });
                        return { data: res.data.data, hasMore: res.data.current_page < res.data.last_page };
                      }}
                      getOptionId={(i) => i.id}
                      getOptionLabel={(i) => `${i.name} (${i.code})`}
                      getOptionDisabled={(i) =>
                        i.item_type === "foam_block" ||
                        Number(i.container_capacity) > 0 ||
                        products.some((p) => p.key !== product.key && p.item?.id === i.id)
                      }
                      placeholder="ابحث باسم المنتج أو رمزه…"
                      size="sm"
                    />
                    {problems.length > 0 && <div className="mt-1 text-[10px] text-app-status-danger">{problems.join(" · ")}</div>}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={product.qty}
                      onChange={(e) => set(product.key, { qty: e.target.value })}
                      className={cellInput}
                      dir="ltr"
                    />
                    <div className="mt-0.5 text-[10px] text-app-label-tertiary">{unit ? UOM_LABELS[unit] ?? unit : ""}</div>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={product.warehouseId}
                      onChange={(e) => set(product.key, { warehouseId: e.target.value })}
                      className="w-full rounded-lg border border-app-separator bg-app-bg-secondary px-2 py-1 text-xs focus:border-app-accent focus:outline-none"
                    >
                      <option value="">اختر…</option>
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1" dir="ltr">
                      {(["length", "width", "height"] as const).map((dim) => (
                        <input
                          key={dim}
                          type="number"
                          min={0}
                          step="any"
                          value={product[dim]}
                          onChange={(e) => set(product.key, { [dim]: e.target.value })}
                          placeholder={dim === "length" ? "ط" : dim === "width" ? "ع" : "س"}
                          className={`${cellInput} w-16`}
                        />
                      ))}
                    </div>
                  </td>
                  {several && (
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={manual ? product.percent : String(Math.round(shares[index] * 100) / 100)}
                        onChange={(e) => typePercent(product.key, e.target.value)}
                        className={cellInput}
                        dir="ltr"
                      />
                    </td>
                  )}
                  <td className="px-3 py-2 text-end font-mono">
                    {total !== null && productQtyValid(product) ? (
                      `${formatNumber((total * (several ? shares[index] / 100 : 1)) / Number(product.qty), { maximumFractionDigits: 4 })} د.ل`
                    ) : (
                      <span className="text-[10px] text-app-label-tertiary">عند الإتمام</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      disabled={!several}
                      onClick={() => onChange(products.filter((p) => p.key !== product.key))}
                      className="rounded-lg p-1 text-app-label-tertiary hover:bg-app-status-danger/10 hover:text-app-status-danger disabled:opacity-30"
                      aria-label="حذف المنتج"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {several && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-app-label-tertiary">
          {manual ? (
            <>
              <span className={Math.abs(percentTotal - 100) > 0.001 ? "font-semibold text-app-status-danger" : ""}>
                مجموع النسب: {formatNumber(percentTotal, { maximumFractionDigits: 4 })}%
              </span>
              <button type="button" onClick={() => onManualChange(false)} className="font-semibold text-app-accent hover:underline">
                التقسيم حسب الكمية
              </button>
            </>
          ) : mixedUnits(products) ? (
            <span className="font-semibold text-app-status-danger">وحدات القياس مختلفة — أدخل نسبة التكلفة لكل منتج.</span>
          ) : (
            <span>التكلفة تُقسم حسب الكمية، فتتساوى تكلفة الوحدة. اكتب نسبة لتقسيمها بنفسك.</span>
          )}
        </div>
      )}
    </div>
  );
};
