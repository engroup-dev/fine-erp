import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Download, Info, Printer, Truck, Wallet, X } from "lucide-react";
import { useCreditorStatements } from "../../hooks/useCreditorStatements";
import { useSuppliers } from "../../hooks/useProcurement";
import type {
  CreditorSection,
  CreditorStatementParams,
  CreditorStatementsResponse,
} from "../../api/endpoints/creditorStatements";
import type { Supplier } from "../../types/procurement";
import { formatInteger, formatNumber } from "../../lib/utils/format";
import { downloadCsv, toCsv, type CsvColumn } from "../../lib/utils/csv";
import { SearchableSelect } from "../../components/ui/SearchableSelect";
import { CreditorStatementSection } from "../../components/accounting/CreditorStatementSection";
import { CreditorStatementsPrint } from "../../components/print/CreditorStatementsPrint";

interface CreditorFilters {
  from: string;
  to: string;
  supplierIds: string[];
  minBalance: string;
  includeOther: boolean;
}

const isoDate = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validIso = (v: string | null): v is string => {
  if (!v || !ISO_DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00`);
  return !Number.isNaN(d.getTime()) && isoDate(d) === v;
};

const supplierIdParam = (search?: URLSearchParams): string | null => search?.get("supplier_id")?.trim() || null;

/** `?from=&to=` override the default period; `?supplier_id=` narrows to one supplier. */
function defaultFilters(search?: URLSearchParams): CreditorFilters {
  const now = new Date();
  const qFrom = search?.get("from") ?? null;
  const qTo = search?.get("to") ?? null;
  const qSupplier = supplierIdParam(search);
  return {
    from: validIso(qFrom) ? qFrom : isoDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: validIso(qTo) ? qTo : isoDate(now),
    supplierIds: qSupplier ? [qSupplier] : [],
    minBalance: "",
    includeOther: false,
  };
}

function toParams(f: CreditorFilters): CreditorStatementParams {
  const minBalance = f.minBalance.trim() === "" ? NaN : Number(f.minBalance);
  return {
    from: f.from,
    to: f.to,
    supplier_ids: f.supplierIds.length ? f.supplierIds : undefined,
    min_balance: Number.isFinite(minBalance) ? minBalance : undefined,
    include_other: f.includeOther,
  };
}

interface CsvRow {
  party: string;
  date: string;
  reference: string;
  kind: string;
  description: string;
  debit: number | null;
  credit: number | null;
  balance: number | null;
}

const CSV_COLUMNS: CsvColumn<CsvRow>[] = [
  { header: "المورد / الحساب", value: (r) => r.party },
  { header: "التاريخ", value: (r) => r.date },
  { header: "المرجع", value: (r) => r.reference },
  { header: "النوع", value: (r) => r.kind },
  { header: "البيان", value: (r) => r.description },
  { header: "مدين", value: (r) => r.debit },
  { header: "دائن", value: (r) => r.credit },
  { header: "الرصيد", value: (r) => r.balance },
];

function sectionRows(section: CreditorSection, party: string): CsvRow[] {
  const blank: Omit<CsvRow, "description" | "balance"> = { party, date: "", reference: "", kind: "", debit: null, credit: null };
  return [
    { ...blank, description: "رصيد افتتاحي", balance: section.opening_balance },
    ...section.lines.map((l) => ({
      party,
      date: l.date,
      reference: l.reference,
      kind: l.source_label,
      description: l.description ?? "",
      debit: l.debit,
      credit: l.credit,
      balance: l.running_balance,
    })),
    { ...blank, description: "الرصيد الختامي", balance: section.closing_balance },
  ];
}

function buildCsvRows(data: CreditorStatementsResponse): CsvRow[] {
  const rows = data.creditors.flatMap((c) => sectionRows(c, c.supplier.name));
  for (const other of data.other_accounts) {
    rows.push(...sectionRows(other, `${other.account.account_code} — ${other.account.name}`));
  }
  rows.push({
    party: "",
    date: "",
    reference: "",
    kind: "",
    description: "إجمالي الدائنين",
    debit: data.totals.debit,
    credit: data.totals.credit,
    balance: data.totals.closing,
  });
  return rows;
}

const SummaryCard: React.FC<{ label: string; value: string; icon: React.ReactNode; tone?: string; unit?: boolean }> = ({
  label,
  value,
  icon,
  tone = "text-app-label-primary",
  unit = true,
}) => (
  <div className="rounded-2xl border border-app-separator bg-app-bg-primary p-4 shadow-sm">
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-app-label-secondary">{label}</span>
      {icon}
    </div>
    <p className={`mt-2 font-mono text-xl font-bold ${tone}`}>
      {value} {unit && <span className="text-xs font-normal">د.ل</span>}
    </p>
  </div>
);

const inputClass =
  "rounded-xl border border-app-separator bg-app-bg-secondary px-3 py-1.5 text-xs text-app-label-primary focus:border-app-accent focus:outline-none";

/**
 * «كشف حساب الدائنين» (user note, Dec 20, 2026): each supplier's own payable
 * account from the general ledger for a period, like the debtors statement.
 */
export const CreditorStatementsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<CreditorFilters>(() => defaultFilters(searchParams));
  const [submitted, setSubmitted] = useState<CreditorStatementParams | null>(() =>
    (validIso(searchParams.get("from")) && validIso(searchParams.get("to"))) || supplierIdParam(searchParams)
      ? toParams(defaultFilters(searchParams))
      : null,
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showPrint, setShowPrint] = useState(false);

  const { data: suppliers = [], isLoading: suppliersLoading } = useSuppliers();
  const { data, isLoading, isError, error } = useCreditorStatements(submitted);

  const supplierById = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);
  const availableSuppliers = useMemo(
    () => suppliers.filter((s) => !filters.supplierIds.includes(s.id)),
    [suppliers, filters.supplierIds],
  );

  const patch = (p: Partial<CreditorFilters>) => setFilters((f) => ({ ...f, ...p }));

  const handleShow = () => {
    setSelectedIds([]);
    setSubmitted(toParams(filters));
  };

  const toggleSelect = (id: string) =>
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const allSelected = Boolean(data?.creditors.length) && selectedIds.length === data?.creditors.length;

  const handleExport = () => {
    if (!data) return;
    downloadCsv(`كشف-حساب-الدائنين-${data.period.from}-${data.period.to}.csv`, toCsv(buildCsvRows(data), CSV_COLUMNS));
  };

  const isEmpty = data && data.creditors.length === 0 && data.other_accounts.length === 0;
  const errMessage =
    (error as { response?: { data?: { message?: string } } } | null)?.response?.data?.message ??
    "تعذر تحميل كشف حساب الدائنين.";

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold text-app-label-primary">كشف حساب الدائنين</h1>
        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPrint(true)}
            disabled={!data || data.creditors.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-app-separator bg-app-bg-primary px-3 py-1.5 text-xs font-semibold text-app-label-primary hover:bg-app-fill-f1 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            طباعة
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={!data}
            className="flex items-center gap-1.5 rounded-xl border border-app-separator bg-app-bg-primary px-3 py-1.5 text-xs font-semibold text-app-label-primary hover:bg-app-fill-f1 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            تصدير CSV
          </button>
        </div>
      </div>

      {showPrint && data && (
        <CreditorStatementsPrint data={data} onlySupplierIds={selectedIds} onClose={() => setShowPrint(false)} />
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-app-separator bg-app-bg-primary p-3 shadow-sm">
        <label className="flex items-center gap-2 text-xs text-app-label-secondary">
          من
          <input type="date" value={filters.from} onChange={(e) => patch({ from: e.target.value })} className={inputClass} />
        </label>
        <label className="flex items-center gap-2 text-xs text-app-label-secondary">
          إلى
          <input type="date" value={filters.to} onChange={(e) => patch({ to: e.target.value })} className={inputClass} />
        </label>
        <div className="w-56">
          <SearchableSelect<Supplier>
            options={availableSuppliers}
            value={null}
            onChange={(s) => s && patch({ supplierIds: [...filters.supplierIds, s.id] })}
            getOptionId={(s) => s.id}
            getOptionLabel={(s) => s.name}
            placeholder="إضافة مورد…"
            loading={suppliersLoading}
            size="sm"
            ariaLabel="الموردون"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-app-label-secondary">
          الحد الأدنى للرصيد
          <input
            type="number"
            value={filters.minBalance}
            onChange={(e) => patch({ minBalance: e.target.value })}
            className={`${inputClass} w-28 font-mono`}
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-app-label-secondary">
          <input
            type="checkbox"
            checked={filters.includeOther}
            onChange={(e) => patch({ includeOther: e.target.checked })}
            className="h-4 w-4 accent-app-accent"
          />
          إظهار حسابات الدائنين غير المرتبطة بمورد
        </label>
        <button
          type="button"
          onClick={handleShow}
          disabled={!filters.from || !filters.to}
          className="rounded-xl bg-app-accent px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          عرض
        </button>
        {filters.supplierIds.length > 0 && (
          <div className="flex w-full flex-wrap gap-2">
            {filters.supplierIds.map((id) => (
              <span
                key={id}
                className="flex items-center gap-1 rounded-full bg-app-accent/15 px-2.5 py-1 text-[11px] text-app-accent"
              >
                {supplierById.get(id)?.name ?? id}
                <button
                  type="button"
                  aria-label="إزالة"
                  onClick={() => patch({ supplierIds: filters.supplierIds.filter((x) => x !== id) })}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {!submitted && (
        <div className="flex h-40 items-center justify-center text-xs text-app-label-secondary">
          حدد الفترة ثم اضغط «عرض».
        </div>
      )}
      {submitted && isLoading && (
        <div className="flex h-48 items-center justify-center text-xs text-app-label-secondary">جارٍ التحميل…</div>
      )}
      {submitted && isError && (
        <div className="rounded-2xl border border-app-status-danger/30 bg-app-status-danger/10 p-4 text-xs text-app-status-danger">
          {errMessage}
        </div>
      )}
      {isEmpty && (
        <div className="flex h-40 items-center justify-center text-xs text-app-label-secondary">
          لا توجد أرصدة أو حركات للموردين في هذه الفترة
        </div>
      )}

      {data && data.unlinked_suppliers.length > 0 && (
        <div className="flex items-start gap-2 rounded-2xl border border-app-status-yellow/30 bg-app-status-yellow/10 p-3 text-xs text-app-label-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-app-status-yellow" />
          <span>
            {formatInteger(data.unlinked_suppliers.length)} مورد بلا حساب خاص في دليل الحسابات، فلا يظهرون هنا ودفعاتهم
            على حساب الدفعات المقدمة للموردين (15): {data.unlinked_suppliers.map((s) => s.name).join("، ")}. اربط كل مورد
            بحسابه من شاشة الموردين ليظهر كشفه.
          </span>
        </div>
      )}

      {data && !isEmpty && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SummaryCard
              label="عدد الموردين"
              value={formatInteger(data.totals.creditors_count)}
              icon={<Truck className="h-4 w-4 text-app-accent" />}
              unit={false}
            />
            <SummaryCard
              label="الرصيد الافتتاحي"
              value={formatNumber(data.totals.opening)}
              icon={<Wallet className="h-4 w-4 text-app-accent" />}
            />
            <SummaryCard
              label="إجمالي الدائن (مستحقات)"
              value={formatNumber(data.totals.credit)}
              icon={<ArrowDownLeft className="h-4 w-4 text-app-status-danger" />}
            />
            <SummaryCard
              label="إجمالي المدين (سداد)"
              value={formatNumber(data.totals.debit)}
              icon={<ArrowUpRight className="h-4 w-4 text-app-status-positive" />}
              tone="text-app-status-positive"
            />
            <SummaryCard
              label="الرصيد الختامي المستحق"
              value={formatNumber(data.totals.closing)}
              icon={<Wallet className="h-4 w-4 text-app-accent" />}
              tone="text-app-accent"
            />
            <SummaryCard
              label={`المتأخر (أكثر من ${data.overdue_after_days} يومًا)`}
              value={formatNumber(data.totals.overdue)}
              icon={<AlertCircle className="h-4 w-4 text-app-status-danger" />}
              tone="text-app-status-danger"
            />
          </div>

          {data.creditors.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-app-label-secondary">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() => setSelectedIds(allSelected ? [] : data.creditors.map((c) => c.supplier.id))}
                className="h-4 w-4 accent-app-accent"
              />
              تحديد الكل للطباعة ({formatInteger(selectedIds.length)} محدد)
            </label>
          )}

          <div className="space-y-3">
            {data.creditors.map((c) => (
              <CreditorStatementSection
                key={c.supplier.id}
                section={c}
                supplier={c.supplier}
                selected={selectedIds.includes(c.supplier.id)}
                onToggleSelect={() => toggleSelect(c.supplier.id)}
              />
            ))}
            {data.other_accounts.map((o) => (
              <CreditorStatementSection
                key={o.account.id}
                section={o}
                title={`${o.account.account_code} — ${o.account.name} (غير مرتبط بمورد)`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default CreditorStatementsPage;
