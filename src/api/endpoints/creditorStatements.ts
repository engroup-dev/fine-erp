import apiClient from "../client";
import type { DebtorAging } from "./debtorStatements";

/** One ledger line on a payable account; balances are credit-normal (positive = owed). */
export interface CreditorLine {
  id: string;
  date: string;
  reference: string;
  description: string | null;
  source_type: string | null;
  source_label: string;
  source_id: string | null;
  journal_entry_id: string;
  debit: number;
  credit: number;
  running_balance: number;
}

export interface CreditorSupplier {
  id: string;
  name: string;
  contact: string;
  address: string;
  operating_unit_id: string | null;
  operating_unit_name: string;
  currency: string;
  account_id: string | null;
}

export interface CreditorSection {
  opening_balance: number;
  lines: CreditorLine[];
  total_debit: number;
  total_credit: number;
  closing_balance: number;
  aging: DebtorAging;
  overdue_amount: number;
}

export interface CreditorStatement extends CreditorSection {
  supplier: CreditorSupplier;
}

export interface CreditorOtherAccount extends CreditorSection {
  account: { id: string; account_code: string; name: string };
}

export interface CreditorStatementsResponse {
  period: { from: string; to: string };
  generated_at: string;
  overdue_after_days: number;
  creditors: CreditorStatement[];
  other_accounts: CreditorOtherAccount[];
  unlinked_suppliers: { id: string; name: string }[];
  totals: {
    opening: number;
    debit: number;
    credit: number;
    closing: number;
    creditors_count: number;
    aging: DebtorAging;
    overdue: number;
  };
}

export interface CreditorStatementParams {
  from: string;
  to: string;
  supplier_ids?: string[];
  min_balance?: number;
  include_other?: boolean;
  company_wide?: boolean;
}

const flag = (value: boolean | undefined): 0 | 1 | undefined =>
  value === undefined ? undefined : value ? 1 : 0;

export const creditorStatementsApi = {
  get: (params: CreditorStatementParams) =>
    apiClient.get<CreditorStatementsResponse>("/reports/creditor-statements", {
      params: {
        ...params,
        include_other: flag(params.include_other),
        company_wide: flag(params.company_wide),
      },
    }),
};
