import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  accountingApi,
  type JournalEntryFilters,
  type TrialBalanceParams,
  type AccountLedgerParams,
} from "../api/endpoints/accounting";
import { useAuthStore } from "../stores/authStore";

interface RoleWithPivot {
  pivot?: { operating_unit_id: string | null };
}

/**
 * A role bound to no unit (owner, accounting manager) sees the whole company.
 * The desktop shell always pins a unit context, so accounting queries from
 * such users pass company_wide=1 — the backend refuses the flag for anyone
 * else.
 */
export function useIsCompanyWide(): boolean {
  const user = useAuthStore((s) => s.user) as { roles?: RoleWithPivot[] } | null;
  return Boolean(user?.roles?.some((r) => r.pivot && r.pivot.operating_unit_id === null));
}

export function useAccounts() {
  return useQuery({
    queryKey: ["accounts"],
    queryFn: async () => (await accountingApi.getAccounts()).data.data,
  });
}

export function useCreateAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: accountingApi.createAccount,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["trialBalance"] });
    },
  });
}

export function useUpdateAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: import("../api/endpoints/accounting").UpdateAccountPayload }) =>
      accountingApi.updateAccount(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["account"] });
      qc.invalidateQueries({ queryKey: ["trialBalance"] });
    },
  });
}

export function useDeleteAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => accountingApi.deleteAccount(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["account"] });
      qc.invalidateQueries({ queryKey: ["trialBalance"] });
    },
  });
}

export function useReparentAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, parentAccountId }: { id: string; parentAccountId: string }) =>
      accountingApi.reparentAccount(id, parentAccountId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["account"] });
      qc.invalidateQueries({ queryKey: ["trialBalance"] });
    },
  });
}

/**
 * Save edits from the AccountEditDialog: PUT updates name / code / currency,
 * and if the parent picker changed, PATCH the parent in the same transaction.
 *
 * Returns the account state from the PUT. If the subsequent PATCH fails, the
 * PUT changes are still committed — the parent error is surfaced via the
 * PATCH's thrown rejection, which the dialog toasts separately.
 */
export function useSaveAccountEdits() {
  const update = useUpdateAccount();
  const reparent = useReparentAccount();
  return useMutation({
    mutationFn: async (vars: {
      id: string;
      payload: import("../api/endpoints/accounting").UpdateAccountPayload;
      newParentId?: string;
      currentParentId?: string | null;
    }) => {
      const updated = await update.mutateAsync({ id: vars.id, payload: vars.payload });
      if (
        vars.newParentId !== undefined &&
        vars.newParentId !== vars.currentParentId
      ) {
        await reparent.mutateAsync({ id: vars.id, parentAccountId: vars.newParentId });
        // Refresh after the reparent so the caller's stale snapshot picks up the
        // new parent_account_id.
        return accountingApi.getAccount(vars.id).then((r) => r.data.data);
      }
      return updated;
    },
    onSuccess: () => {
      // All cache invalidations are handled by the underlying mutations.
    },
  });
}

export function useAccount(accountId?: string) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["account", accountId, companyWide],
    queryFn: async () =>
      (await accountingApi.getAccount(accountId as string, companyWide)).data.data,
    enabled: Boolean(accountId),
  });
}

export function useAccountSummary(
  accountId: string | undefined,
  params: { from?: string; to?: string; view?: "children" | "leaf"; include_zero?: boolean },
  enabled = true,
) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["accountSummary", accountId, params, companyWide],
    queryFn: async () =>
      (await accountingApi.getAccountSummary(accountId as string, { ...params, company_wide: companyWide })).data,
    enabled: Boolean(accountId) && enabled,
  });
}

export function useAccountLedger(
  accountId?: string,
  params?: Omit<AccountLedgerParams, "company_wide" | "all">
) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["accountLedger", accountId, params, companyWide],
    queryFn: async () =>
      (
        await accountingApi.getAccountLedger(accountId as string, {
          ...params,
          company_wide: companyWide,
        })
      ).data,
    enabled: Boolean(accountId),
  });
}

export function useJournalEntries(params?: JournalEntryFilters & { page?: number }) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["journalEntries", params, companyWide],
    queryFn: async () =>
      (await accountingApi.getJournalEntries({ ...params, company_wide: companyWide || undefined })).data,
  });
}

export function useJournalEntry(id?: string) {
  return useQuery({
    queryKey: ["journalEntry", id],
    queryFn: async () => (await accountingApi.getJournalEntry(id as string)).data,
    enabled: Boolean(id),
  });
}

export function useCreateManualEntriesBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: accountingApi.createManualEntriesBatch,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["journalEntries"] });
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["trialBalance"] });
      qc.invalidateQueries({ queryKey: ["accountLedger"] });
      qc.invalidateQueries({ queryKey: ["accountSummary"] });
    },
  });
}

export function useCreateManualEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: accountingApi.createManualEntry,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["journalEntries"] });
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["trialBalance"] });
      qc.invalidateQueries({ queryKey: ["accountLedger"] });
    },
  });
}

/** Freeze or reactivate an account (ACC-14). */
export function useUpdateAccountStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: "active" | "frozen" }) => accountingApi.updateAccountStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["account"] });
    },
  });
}

/** Reverse a posted entry; every balance that read the original changes. */
export function useReverseEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: string; entry_date?: string; reason: string }) =>
      accountingApi.reverseEntry(id, payload),
    onSuccess: () => {
      for (const key of ["journalEntries", "journalEntry", "accounts", "account", "trialBalance", "accountLedger", "incomeStatement", "balanceSheet", "unitProfitability"]) {
        qc.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

export function useTrialBalance(params: TrialBalanceParams = {}) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["trialBalance", params, companyWide],
    queryFn: async () =>
      (await accountingApi.getTrialBalance({
        ...params,
        include_zero: params.include_zero || undefined,
        exclude_closing: params.exclude_closing || undefined,
        company_wide: (!params.operating_unit_id && companyWide) || undefined,
      })).data,
  });
}

export function useIncomeStatement(params?: { from?: string; to?: string }) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["incomeStatement", params, companyWide],
    queryFn: async () =>
      (await accountingApi.getIncomeStatement({ ...params, company_wide: companyWide || undefined })).data,
  });
}

export function useBalanceSheet(asOf?: string) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["balanceSheet", asOf, companyWide],
    queryFn: async () =>
      (await accountingApi.getBalanceSheet({ as_of: asOf, company_wide: companyWide || undefined })).data,
  });
}

export function useUnitProfitability(params?: { from?: string; to?: string }) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["unitProfitability", params, companyWide],
    queryFn: async () =>
      (await accountingApi.getUnitProfitability({ ...params, company_wide: companyWide || undefined })).data,
  });
}
