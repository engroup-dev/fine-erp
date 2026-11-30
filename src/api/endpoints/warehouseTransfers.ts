import apiClient from "../client";
import type { InventoryItem } from "./inventory";

export type WarehouseTransferStatus = "draft" | "completed" | "cancelled";

export interface WarehouseTransferLine {
  id: string;
  warehouse_transfer_id: string;
  inventory_item_id: string;
  /** Always in the item's stock unit — what actually moves. */
  quantity: number;
  /** The unit the line was entered in (stock unit or container unit); absent on lines saved before units existed. */
  uom?: string | null;
  /** The amount as entered, in `uom`. */
  uom_quantity?: number | null;
  inventory_item?: InventoryItem;
}

/**
 * The units a quantity of this item may be entered in, each with how many
 * stock units one is worth — mirrors InventoryItem::quantityUnits() on the
 * server: the stock unit, plus the container unit when its capacity is known.
 */
export function transferUnitsFor(
  item?: Pick<InventoryItem, "unit_of_measure" | "primary_uom" | "container_capacity"> | null,
): { unit: string; factor: number }[] {
  if (!item) return [];
  const units = [{ unit: item.unit_of_measure, factor: 1 }];
  const capacity = Number(item.container_capacity);
  if (item.primary_uom && item.primary_uom !== item.unit_of_measure && capacity > 0) {
    units.push({ unit: item.primary_uom, factor: capacity });
  }
  return units;
}

export interface WarehouseTransfer {
  id: string;
  operating_unit_id: string;
  transfer_number: string;
  from_warehouse_id: string;
  to_warehouse_id: string;
  status: WarehouseTransferStatus;
  reason?: string | null;
  completed_at?: string | null;
  record_version: number;
  lines: WarehouseTransferLine[];
  from_warehouse?: { id: string; name: string };
  to_warehouse?: { id: string; name: string };
  created_at: string;
}

export interface WarehouseTransferLineInput {
  inventory_item_id: string;
  /** In `uom`; the server converts it to the item's stock unit. */
  quantity: number;
  /** Omitted means the item's stock unit. */
  uom?: string;
}

export interface WarehouseTransferPayload {
  transfer_number: string;
  from_warehouse_id: string;
  to_warehouse_id: string;
  reason?: string | null;
  lines: WarehouseTransferLineInput[];
}

export const warehouseTransfersApi = {
  list: (params?: { status?: string; search?: string; page?: number; per_page?: number }) =>
    apiClient.get<{ data: WarehouseTransfer[]; current_page: number; last_page: number; total: number }>(
      "/warehouse-transfers",
      { params },
    ),

  get: (id: string) => apiClient.get<WarehouseTransfer>(`/warehouse-transfers/${id}`),

  create: (data: WarehouseTransferPayload) =>
    apiClient.post<WarehouseTransfer>("/warehouse-transfers", data),

  update: (id: string, data: Omit<WarehouseTransferPayload, "transfer_number">) =>
    apiClient.put<WarehouseTransfer>(`/warehouse-transfers/${id}`, data),

  complete: (id: string) => apiClient.post<WarehouseTransfer>(`/warehouse-transfers/${id}/complete`),

  cancel: (id: string) => apiClient.post<WarehouseTransfer>(`/warehouse-transfers/${id}/cancel`),
};
