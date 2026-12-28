import React, { useMemo, useState } from "react";
import { AlertTriangle, Building2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useOperatingUnits, useUpdateOperatingUnit } from "../../hooks/useOperatingUnits";
import { useAccounts } from "../../hooks/useAccounting";
import { usePermissions } from "../../hooks/usePermissions";
import { useServerConfigStore } from "../../stores/serverConfigStore";
import { apiErrorMessage } from "../../api/endpoints/production";
import type { Account } from "../../api/endpoints/accounting";
import type { OperatingUnit } from "../../types/entities";
import { leafAccounts } from "../../lib/utils/coa";
import { toast } from "../../stores/toastStore";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { SearchableSelect } from "../ui/SearchableSelect";

/** Links the unit's sales revenue account without leaving the sale (owner and admin, as on the unit page). */
const RevenueAccountPicker: React.FC<{ unit: OperatingUnit }> = ({ unit }) => {
  const { data: accounts = [], isLoading } = useAccounts();
  const update = useUpdateOperatingUnit();
  const options = useMemo(
    () =>
      leafAccounts(accounts).filter(
        // Sales only: 404 is sales returns and 407 allowed discounts, though both are revenue accounts.
        (a) => a.type === "revenue" && a.account_code.startsWith("4") && !/^40[47]/.test(a.account_code),
      ),
    [accounts],
  );

  return (
    <div className="w-full max-w-sm">
      <SearchableSelect<Account>
        options={options}
        value={null}
        onChange={(a) =>
          a &&
          update.mutate(
            { id: unit.id, revenue_account_id: a.id },
            {
              onSuccess: () => toast.success(`رُبطت مبيعات «${unit.name}» بحساب ${a.account_code}`),
              onError: (err) => toast.error(apiErrorMessage(err, "تعذّر تحديد حساب الإيرادات")),
            },
          )
        }
        getOptionId={(a) => a.id}
        getOptionLabel={(a) => `${a.account_code} — ${a.name}`}
        getOptionSearchText={(a) => `${a.account_code} ${a.name}`}
        placeholder="اختر حساب إيرادات المبيعات…"
        disabled={isLoading || update.isPending}
        size="sm"
      />
    </div>
  );
};

/**
 * User note (Dec 26, 2026): a sale was refused because its unit has no sales
 * revenue account, while the sale page neither named the unit nor let anyone
 * change it. Shows the selling unit, lets a company-wide user switch it (as the
 * navbar does), and says before the cart is built when the unit cannot sell.
 * Prices, stock lots and treasuries in the cart belong to the current unit, so
 * a switch empties it (the page remounts the sale form) and asks first.
 */
export const PosUnitField: React.FC<{ unitId: string | undefined; canSwitch: boolean; cartCount: number }> = ({
  unitId,
  canSwitch,
  cartCount,
}) => {
  const queryClient = useQueryClient();
  const setOperatingUnitId = useServerConfigStore((s) => s.setOperatingUnitId);
  const [pendingUnitId, setPendingUnitId] = useState<string | null>(null);
  const { hasRole } = usePermissions();
  const { data: units = [] } = useOperatingUnits();
  const unit = units.find((u) => u.id === unitId);

  if (!unit) return null;

  const switchTo = (id: string) => {
    setPendingUnitId(null);
    setOperatingUnitId(id);
    // Stock, prices and treasuries on screen belong to the previous unit.
    void queryClient.invalidateQueries();
  };

  const cannotSell = !unit.revenue_account_id;

  return (
    <section className="space-y-3 rounded-2xl border border-app-separator bg-app-bg-primary p-4 shadow-sm">
      <label className="flex flex-wrap items-center gap-3 text-xs font-bold text-app-label-primary">
        <span className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-app-accent" />
          الوحدة التشغيلية (وحدة البيع)
        </span>
        {canSwitch ? (
          <select
            value={unit.id}
            onChange={(e) => (cartCount > 0 ? setPendingUnitId(e.target.value) : switchTo(e.target.value))}
            className="min-w-[14rem] rounded-xl border border-app-separator bg-app-bg-secondary px-3 py-2 text-xs focus:border-app-accent focus:outline-none"
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
                {u.revenue_account_id ? "" : " — بلا حساب إيرادات"}
              </option>
            ))}
          </select>
        ) : (
          <span className="rounded-xl bg-app-bg-secondary px-3 py-2">{unit.name}</span>
        )}
      </label>

      {cannotSell && (
        <div className="space-y-2 rounded-xl border border-app-status-yellow/40 bg-app-status-yellow/10 p-3 text-xs">
          <p className="flex items-start gap-2 font-semibold text-app-label-primary">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-app-status-yellow" />
            <span>
              لا يمكن البيع من «{unit.name}» لأنها غير مرتبطة بحساب إيرادات مبيعات.{" "}
              {canSwitch ? "اختر وحدة أخرى من القائمة أعلاه" : "راجع مدير النظام"}
              {hasRole(["owner", "admin"]) ? "، أو حدّد حسابها هنا:" : canSwitch ? "، أو راجع مدير النظام لربطها بحساب." : " لربطها بحساب."}
            </span>
          </p>
          {hasRole(["owner", "admin"]) && <RevenueAccountPicker unit={unit} />}
        </div>
      )}

      <ConfirmDialog
        isOpen={pendingUnitId !== null}
        onClose={() => setPendingUnitId(null)}
        onConfirm={() => pendingUnitId && switchTo(pendingUnitId)}
        variant="warning"
        title="تغيير وحدة البيع"
        message={`ستُفرَّغ السلة لأن أسعار بنودها ومخزونها تخص «${unit.name}». هل تريد المتابعة؟`}
        confirmText="تغيير الوحدة"
      />
    </section>
  );
};
