import apiClient from "../client";

export interface StockMovementCardItem {
  id: string;
  name: string;
  code: string;
  unit: string | null;
}

export interface StockMovementCardRow {
  id: string;
  date: string | null;
  movement_type: string;
  group: string;
  /** Arabic name of the group (backend 1.18+). */
  group_label?: string;
  reference_document_type: string | null;
  reference_id: string | null;
  reason: string;
  warehouse: { id: string; name: string } | null;
  in: number;
  out: number;
  balance: number;
  unit_cost: number;
  in_value?: number;
  out_value?: number;
}

export interface StockMovementCardTotals {
  in: number;
  out: number;
  in_value?: number;
  out_value?: number;
}

export interface StockMovementCardResponse {
  item: StockMovementCardItem;
  from: string | null;
  to: string | null;
  warehouse_id: string | null;
  opening_balance: number;
  opening_value?: number;
  rows: StockMovementCardRow[];
  totals: StockMovementCardTotals;
  closing_balance: number;
  closing_value?: number;
}

export interface StockMovementCardParams {
  from?: string;
  to?: string;
  warehouse_id?: string;
  operating_unit_id?: string;
  company_wide?: boolean;
}

const flag = (value: boolean | undefined): 0 | 1 | undefined =>
  value === undefined ? undefined : value ? 1 : 0;

/** One material in the period movement summary (user note, Dec 20, 2026). */
export interface MovementSummaryRow {
  item: { id: string; name: string; code: string; unit: string | null; item_type: string; category: string | null };
  opening_qty: number;
  opening_value: number;
  in_qty: number;
  in_value: number;
  out_qty: number;
  out_value: number;
  closing_qty: number;
  closing_value: number;
  /** Quantity in or out per kind of movement, keyed by group. */
  in_by_group: Record<string, number>;
  out_by_group: Record<string, number>;
}

export interface MovementSummaryResponse {
  from: string;
  to: string;
  warehouse_id: string | null;
  items: MovementSummaryRow[];
  totals: { opening_value: number; in_value: number; out_value: number; closing_value: number };
  group_labels: Record<string, string>;
}

export interface MovementSummaryParams {
  from: string;
  to: string;
  warehouse_id?: string;
  item_type?: string;
  search?: string;
  include_idle?: boolean;
  company_wide?: boolean;
}

export const stockMovementCardApi = {
  summary: (params: MovementSummaryParams) =>
    apiClient.get<MovementSummaryResponse>("/inventory/movement-summary", {
      params: {
        ...params,
        warehouse_id: params.warehouse_id || undefined,
        item_type: params.item_type || undefined,
        search: params.search || undefined,
        include_idle: flag(params.include_idle),
        company_wide: flag(params.company_wide),
      },
    }),

  get: (itemId: string, params?: StockMovementCardParams) =>
    apiClient.get<StockMovementCardResponse>(`/inventory/items/${itemId}/movement-card`, {
      params: params
        ? {
            ...params,
            company_wide: flag(params.company_wide),
          }
        : undefined,
    }),
};
