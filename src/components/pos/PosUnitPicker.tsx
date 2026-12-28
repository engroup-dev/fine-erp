import React from "react";
import { Building2, Store } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useOperatingUnits } from "../../hooks/useOperatingUnits";
import { useServerConfigStore } from "../../stores/serverConfigStore";

/**
 * Shown in place of the sale form when a company-wide user opens the POS with
 * "كل الوحدات" in the navbar. A sale always belongs to one selling unit — the
 * server refuses it otherwise (OPERATING_UNIT_REQUIRED) — so the unit is asked
 * for here, up front, instead of after the cart is built. Picking one pins it,
 * exactly as the navbar switcher does.
 */
export const PosUnitPicker: React.FC = () => {
  const queryClient = useQueryClient();
  const setOperatingUnitId = useServerConfigStore((s) => s.setOperatingUnitId);
  const { data: units = [], isLoading, isError, refetch } = useOperatingUnits();

  // Showrooms first: they are where most sales happen.
  const sorted = [...units].sort(
    (a, b) => Number(b.unit_type === "store") - Number(a.unit_type === "store") || a.name.localeCompare(b.name, "ar"),
  );

  const pick = (id: string) => {
    setOperatingUnitId(id);
    // Everything on screen was fetched without a unit; refetch it for the picked one.
    queryClient.invalidateQueries();
  };

  return (
    <section className="rounded-2xl border border-app-separator bg-app-bg-primary p-6 shadow-sm" dir="rtl">
      <h3 className="flex items-center gap-2 text-sm font-bold text-app-label-primary">
        <Building2 className="h-5 w-5 text-app-accent" />
        اختر وحدة البيع
      </h3>
      <p className="mt-1 text-xs text-app-label-secondary">
        كل عملية بيع تُسجَّل على وحدة تشغيلية واحدة. اختر الوحدة التي تبيع منها للمتابعة — يمكنك تغييرها لاحقاً من
        خانة الوحدة أعلى الفاتورة.
      </p>

      {isLoading && <p className="mt-4 text-xs text-app-label-secondary">جارٍ تحميل الوحدات…</p>}

      {isError && (
        <div className="mt-4 flex items-center gap-3 text-xs text-app-status-danger">
          <span>تعذّر تحميل الوحدات التشغيلية.</span>
          <button type="button" onClick={() => void refetch()} className="font-bold underline">
            إعادة المحاولة
          </button>
        </div>
      )}

      {!isLoading && !isError && sorted.length === 0 && (
        <p className="mt-4 text-xs text-app-label-secondary">
          لا توجد وحدات تشغيلية متاحة لحسابك. راجع مدير النظام لإضافتك إلى وحدة.
        </p>
      )}

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((unit) => (
          <button
            key={unit.id}
            type="button"
            onClick={() => pick(unit.id)}
            className="flex items-center gap-2 rounded-xl border border-app-separator bg-app-bg-secondary px-4 py-3 text-start text-xs font-bold text-app-label-primary transition-colors hover:border-app-accent hover:bg-app-accent/10"
          >
            {unit.unit_type === "store" ? (
              <Store className="h-4 w-4 shrink-0 text-app-accent" />
            ) : (
              <Building2 className="h-4 w-4 shrink-0 text-app-label-secondary" />
            )}
            <span className="flex-1">
              {unit.name}
              {!unit.revenue_account_id && (
                <span className="block text-[10px] font-normal text-app-status-yellow">بلا حساب إيرادات — لا تبيع قبل ربطها</span>
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};
