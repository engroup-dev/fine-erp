import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getSuppliers,
  getUnitSuppliers,
  createSupplier,
  updateSupplier,
  mergeSupplier,
  postSupplierOpeningBalance,
  getPurchaseOrders,
  getPurchaseOrder,
  createPurchaseOrder,
  updatePurchaseOrder,
  transitionPurchaseOrder,
  approvePurchaseOrder,
  receivePurchaseOrder,
  payLocalPurchaseOrder,
  getPaymentRequests,
  executePaymentRequest,
  getBankHolds,
  getLandedCostLines,
  createLandedCostLine,
  approveLandedCostLine,
  markLandedCostLinePaid,
  getTreasuryOptions,
} from "../api/endpoints/procurement";
import {
  CreateSupplierPayload,
  UpdateSupplierPayload,
  CreatePurchaseOrderPayload,
  UpdatePurchaseOrderPayload,
  TransitionPurchaseOrderPayload,
  ReceiveOrderPayload,
  PurchaseOrderKind,
  ExecutePaymentPayload,
  CreateLandedCostLinePayload,
  GetPaymentRequestsParams,
  CashAccountKind,
} from "../types/procurement";

export function useSuppliers(operatingUnitId?: string) {
  return useQuery({
    queryKey: ["suppliers", operatingUnitId],
    queryFn: () => getSuppliers(operatingUnitId),
  });
}

/**
 * Suppliers of the unit a form is working for — a purchase order picks its own
 * unit, so the pinned-unit list from useSuppliers() would be the wrong one.
 */
export function useUnitSuppliers(unitId?: string) {
  return useQuery({
    queryKey: ["suppliers", "unit", unitId],
    queryFn: () => getUnitSuppliers(unitId as string),
    enabled: Boolean(unitId),
  });
}

export function useCreateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSupplierPayload) => createSupplier(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      qc.invalidateQueries({ queryKey: ["entities"] });
    },
  });
}

export function useUpdateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateSupplierPayload }) =>
      updateSupplier(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      qc.invalidateQueries({ queryKey: ["entities"] });
    },
  });
}

/** W5-07: merge a duplicate supplier into another; its orders, cheques and account move to the target. */
export function usePostSupplierOpeningBalance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, amount, entryDate }: { id: string; amount: number; entryDate?: string }) =>
      postSupplierOpeningBalance(id, amount, entryDate),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      qc.invalidateQueries({ queryKey: ["partnerBalances"] });
      qc.invalidateQueries({ queryKey: ["partnerStatement"] });
      qc.invalidateQueries({ queryKey: ["journalEntries"] });
      qc.invalidateQueries({ queryKey: ["accounts"] });
    },
  });
}

export function useMergeSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, targetId }: { id: string; targetId: string }) => mergeSupplier(id, targetId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      qc.invalidateQueries({ queryKey: ["entities"] });
      qc.invalidateQueries({ queryKey: ["importOrders"] });
      qc.invalidateQueries({ queryKey: ["importOrder"] });
      qc.invalidateQueries({ queryKey: ["cheques"] });
      qc.invalidateQueries({ queryKey: ["cheque"] });
      qc.invalidateQueries({ queryKey: ["partnerBalances"] });
      qc.invalidateQueries({ queryKey: ["partnerStatement"] });
      // Payment requests embed their order's supplier; the source's account and settlements can move too.
      qc.invalidateQueries({ queryKey: ["paymentRequests"] });
      qc.invalidateQueries({ queryKey: ["payableOutstanding"] });
      qc.invalidateQueries({ queryKey: ["payableSettlements"] });
      qc.invalidateQueries({ queryKey: ["auditLog"] });
    },
  });
}

export function usePurchaseOrders(params?: {
  operating_unit_id?: string;
  status?: string;
  kind?: PurchaseOrderKind;
  per_page?: number;
}) {
  return useQuery({
    queryKey: ["importOrders", params],
    queryFn: () => getPurchaseOrders(params),
  });
}

export function useApprovePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => approvePurchaseOrder(id),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ["importOrders"] });
      qc.invalidateQueries({ queryKey: ["importOrder", id] });
    },
  });
}

export function useReceivePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ReceiveOrderPayload }) =>
      receivePurchaseOrder(id, payload),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["importOrders"] });
      qc.invalidateQueries({ queryKey: ["importOrder", vars.id] });
      qc.invalidateQueries({ queryKey: ["inventoryValuation"] });
      qc.invalidateQueries({ queryKey: ["stockLots"] });
    },
  });
}

export function usePayLocalPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { payment_source_account_id: string } }) =>
      payLocalPurchaseOrder(id, payload),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["importOrders"] });
      qc.invalidateQueries({ queryKey: ["importOrder", vars.id] });
      qc.invalidateQueries({ queryKey: ["cashAccounts"] });
    },
  });
}

export function usePurchaseOrder(id?: string) {
  return useQuery({
    queryKey: ["importOrder", id],
    queryFn: () => getPurchaseOrder(id as string),
    enabled: Boolean(id),
  });
}

export function useCreatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePurchaseOrderPayload) => createPurchaseOrder(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["importOrders"] });
    },
  });
}

export function useUpdatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdatePurchaseOrderPayload;
    }) => updatePurchaseOrder(id, payload),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["importOrders"] });
      qc.invalidateQueries({ queryKey: ["importOrder", variables.id] });
    },
  });
}

export function useTransitionPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: TransitionPurchaseOrderPayload;
    }) => transitionPurchaseOrder(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["importOrders"] });
      qc.invalidateQueries({ queryKey: ["importOrder"] });
      qc.invalidateQueries({ queryKey: ["inventoryValuation"] });
      qc.invalidateQueries({ queryKey: ["stockLots"] });
    },
  });
}

export function usePaymentRequests(params?: GetPaymentRequestsParams) {
  return useQuery({
    queryKey: ["paymentRequests", params],
    queryFn: () => getPaymentRequests(params),
  });
}

export function useExecutePaymentRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: ExecutePaymentPayload;
    }) => executePaymentRequest(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["paymentRequests"] });
      qc.invalidateQueries({ queryKey: ["importOrders"] });
      qc.invalidateQueries({ queryKey: ["cashAccounts"] });
    },
  });
}

export function useBankHolds() {
  return useQuery({
    queryKey: ["bankHolds"],
    queryFn: () => getBankHolds(),
  });
}

export function useLandedCostLines(orderId?: string) {
  return useQuery({
    queryKey: ["landedCostLines", orderId],
    queryFn: () => getLandedCostLines(orderId as string),
    enabled: Boolean(orderId),
  });
}

export function useCreateLandedCostLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      payload,
    }: {
      orderId: string;
      payload: CreateLandedCostLinePayload;
    }) => createLandedCostLine(orderId, payload),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["landedCostLines", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["importOrder", vars.orderId] });
    },
  });
}

export function useApproveLandedCostLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      lineId,
      note,
    }: {
      orderId: string;
      lineId: string;
      note?: string;
    }) => approveLandedCostLine(orderId, lineId, note),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["landedCostLines", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["importOrder", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["myAllocationApprovals"] });
    },
  });
}

export function useMarkLandedCostLinePaid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      lineId,
      note,
    }: {
      orderId: string;
      lineId: string;
      note?: string;
    }) => markLandedCostLinePaid(orderId, lineId, note),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["landedCostLines", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["importOrder", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["myAllocationApprovals"] });
    },
  });
}

/** Linked treasuries for the cash pickers (payroll, settlements, overhead, assets, intake). */
export function useTreasuryOptions(kind?: CashAccountKind) {
  return useQuery({
    queryKey: ["treasuryOptions", kind ?? "all"],
    queryFn: () => getTreasuryOptions(kind),
    staleTime: 60_000,
  });
}
