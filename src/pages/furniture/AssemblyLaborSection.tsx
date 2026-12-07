import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Hammer, Plus, Trash2 } from "lucide-react";
import type { AssemblyOrder } from "../../api/endpoints/assemblyOrders";
import { assemblyErrorMessage } from "../../api/endpoints/assemblyOrders";
import { hrApi } from "../../api/endpoints/hr";
import { useAddAssemblyLabor, useRemoveAssemblyLabor } from "../../hooks/useAssemblyOrders";
import { useEmployees } from "../../hooks/useEmployees";
import { SearchableSelect } from "../../components/ui/SearchableSelect";
import { toast } from "../../stores/toastStore";
import { formatNumber } from "../../lib/utils/format";
import type { Employee } from "../../types/entities";

const money = (v: number | string | null | undefined): string =>
  v === null || v === undefined ? "—" : `${formatNumber(v)} د.ل`;

const today = () => new Date().toISOString().slice(0, 10);

/**
 * FUR-06 (user note, Dec 2026): sewing, upholstery and carpentry hours on a
 * furniture assembly order. Each entry is costed at its role's hourly rate in
 * force on the work date («أجور الأدوار»); on completion the total joins the
 * product's cost (مدين 1134 / دائن 58 أجور مباشرة محمّلة على الإنتاج).
 */
export const AssemblyLaborSection: React.FC<{ order: AssemblyOrder; canEdit: boolean }> = ({ order, canEdit }) => {
  const isDraft = order.status === "draft";
  const logs = order.labor_logs ?? [];
  const add = useAddAssemblyLabor();
  const remove = useRemoveAssemblyLabor();

  const { data: rates = [] } = useQuery({
    queryKey: ["laborRoleRates", "current"],
    queryFn: async () => (await hrApi.getCurrentRates()).data.data,
    enabled: isDraft && canEdit,
  });
  const { data: employees = [] } = useEmployees();

  const [role, setRole] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [workDate, setWorkDate] = useState(today());
  const [hours, setHours] = useState("");

  const roleOptions = useMemo(() => rates.map((r) => ({ id: r.role, label: r.role, rate: r.hourly_rate })), [rates]);
  const employee = employees.find((e) => e.id === employeeId) ?? null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(hours);
    if (!value || value <= 0) {
      toast.error("أدخل عدد ساعات أكبر من صفر.");
      return;
    }
    add.mutate(
      {
        id: order.id,
        data: { role: role || null, employee_id: employeeId || null, work_date: workDate, hours: value },
      },
      {
        onSuccess: () => {
          setHours("");
          toast.success("سُجّلت ساعات العمل.");
        },
        onError: (err) => toast.error(assemblyErrorMessage(err, "تعذّر تسجيل ساعات العمل.")),
      },
    );
  };

  if (!isDraft && logs.length === 0) return null;

  return (
    <div className="rounded-2xl border border-app-separator bg-app-bg-primary shadow-sm overflow-hidden">
      <div className="flex items-center justify-between border-b border-app-separator px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-app-label-primary">
          <Hammer className="h-4 w-4 text-app-accent" /> الأجور المباشرة (خياطة، تنجيد، نجارة…)
        </h2>
        <span className="font-mono text-xs font-bold text-app-label-primary">{money(order.summary.labor_cost ?? 0)}</span>
      </div>

      {logs.length > 0 && (
        <table className="w-full text-xs">
          <thead className="border-b border-app-separator bg-app-bg-secondary text-app-label-secondary">
            <tr>
              <th className="px-3 py-2 text-start">الدور</th>
              <th className="px-3 py-2 text-start">الموظف</th>
              <th className="px-3 py-2 text-start">التاريخ</th>
              <th className="px-3 py-2 text-end">الساعات</th>
              <th className="px-3 py-2 text-end">أجر الساعة</th>
              <th className="px-3 py-2 text-end">المبلغ</th>
              {isDraft && canEdit && <th className="px-3 py-2" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-app-separator">
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="px-3 py-2 font-semibold">{log.role}</td>
                <td className="px-3 py-2 text-app-label-secondary">{log.employee_name ?? "—"}</td>
                <td className="px-3 py-2 font-mono">{log.work_date.slice(0, 10)}</td>
                <td className="px-3 py-2 text-end font-mono">{formatNumber(log.hours, { maximumFractionDigits: 2 })}</td>
                <td className="px-3 py-2 text-end font-mono">{formatNumber(log.hourly_rate)}</td>
                <td className="px-3 py-2 text-end font-mono font-bold">{money(log.amount)}</td>
                {isDraft && canEdit && (
                  <td className="px-3 py-2 text-end">
                    <button
                      type="button"
                      title="حذف"
                      disabled={remove.isPending}
                      onClick={() =>
                        remove.mutate(
                          { id: order.id, logId: log.id },
                          { onError: (err) => toast.error(assemblyErrorMessage(err, "تعذّر الحذف.")) },
                        )
                      }
                      className="rounded-lg p-1 text-app-status-danger hover:bg-app-status-danger/10 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {isDraft && canEdit && (
        <form onSubmit={submit} className="grid grid-cols-2 gap-2 border-t border-app-separator bg-app-bg-secondary/40 p-3 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[10px] font-semibold text-app-label-secondary">الدور</label>
            <SearchableSelect<{ id: string; label: string; rate: string }>
              options={roleOptions}
              value={roleOptions.find((r) => r.id === role) ?? null}
              onChange={(r) => setRole(r ? r.id : "")}
              getOptionId={(r) => r.id}
              getOptionLabel={(r) => r.label}
              getOptionSubLabel={(r) => `${formatNumber(r.rate)} د.ل / ساعة`}
              placeholder={employee?.labor_role ? `دور الموظف: ${employee.labor_role}` : "الدور…"}
              emptyMessage="لا توجد أجور أدوار — أضفها من «أجور الأدوار»"
              size="sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold text-app-label-secondary">الموظف (اختياري)</label>
            <SearchableSelect<Employee>
              options={employees}
              value={employee}
              onChange={(emp) => setEmployeeId(emp ? emp.id : "")}
              getOptionId={(emp) => emp.id}
              getOptionLabel={(emp) => emp.entity?.name ?? emp.id}
              getOptionSubLabel={(emp) => emp.labor_role ?? ""}
              placeholder="الموظف…"
              size="sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold text-app-label-secondary">تاريخ العمل</label>
            <input
              type="date" required value={workDate} max={today()}
              onChange={(e) => setWorkDate(e.target.value)}
              className="w-full rounded-xl border border-app-separator bg-app-bg-primary px-2 py-1.5 text-xs focus:border-app-accent focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold text-app-label-secondary">الساعات</label>
            <input
              type="number" min="0" step="0.25" required value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="w-full rounded-xl border border-app-separator bg-app-bg-primary px-2 py-1.5 font-mono text-xs focus:border-app-accent focus:outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={add.isPending || (!role && !employee?.labor_role)}
              className="flex w-full items-center justify-center gap-1 rounded-xl bg-app-accent px-3 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> تسجيل ساعات
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
