import React, { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { FileText } from "lucide-react";
import { useAccounts } from "../../hooks/useAccounting";
import { ACCOUNT_TYPE_LABEL, type Account } from "../../api/endpoints/accounting";
import { SearchableSelect } from "../../components/ui/SearchableSelect";
import { AccountDetailsContent } from "../../components/accounting/AccountDetailsContent";

/**
 * «كشف حساب»: the statement of any account, picked by code or name, detailed
 * or summary (user note, Dec 20, 2026: easy access to any account's statement).
 * The chosen account is kept in the address (?account=) so it can be linked.
 */
export const AccountStatementPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const accountId = searchParams.get("account") ?? "";
  const { data: accounts = [], isLoading } = useAccounts();

  const selected = useMemo(() => accounts.find((a) => a.id === accountId) ?? null, [accounts, accountId]);

  const choose = (id: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set("account", id);
    else next.delete("account");
    setSearchParams(next, { replace: false });
  };

  return (
    <div className="space-y-4 p-6" dir="rtl">
      <div className="flex items-center gap-2">
        <FileText className="h-5 w-5 text-app-accent" />
        <div>
          <h1 className="text-lg font-bold text-app-label-primary">كشف حساب</h1>
          <p className="text-xs text-app-label-secondary">
            اختر أي حساب من دليل الحسابات برمزه أو اسمه. للحسابات الرئيسية يمكن اختيار كشف تفصيلي أو إجمالي.
          </p>
        </div>
      </div>

      <div className="max-w-xl">
        <SearchableSelect<Account>
          options={accounts}
          value={selected}
          onChange={(acc) => choose(acc ? acc.id : null)}
          getOptionId={(acc) => acc.id}
          getOptionLabel={(acc) => `${acc.account_code} - ${acc.name} (${ACCOUNT_TYPE_LABEL[acc.type]})`}
          getOptionSearchText={(acc) => `${acc.account_code} ${acc.name}`}
          placeholder={isLoading ? "جارٍ تحميل الحسابات…" : "ابحث برمز الحساب أو اسمه…"}
        />
      </div>

      {selected ? (
        <div className="space-y-4">
          <div className="text-sm font-bold text-app-label-primary">
            <span className="font-mono text-app-accent">{selected.account_code}</span> — {selected.name}
          </div>
          {/* Remount per account so filters and the detailed/summary choice start fresh. */}
          <AccountDetailsContent key={selected.id} accountId={selected.id} onOpenAccount={(id) => choose(id)} />
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-app-separator p-10 text-center text-xs text-app-label-secondary">
          اختر حسابًا لعرض كشفه.
        </div>
      )}
    </div>
  );
};
