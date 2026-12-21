import { useQuery } from "@tanstack/react-query";
import {
  creditorStatementsApi,
  type CreditorStatementParams,
} from "../api/endpoints/creditorStatements";
import { useIsCompanyWide } from "./useAccounting";

export function useCreditorStatements(params: CreditorStatementParams | null) {
  const companyWide = useIsCompanyWide();
  return useQuery({
    queryKey: ["creditorStatements", params, companyWide],
    queryFn: async () => {
      if (!params) throw new Error("Params are required");
      return (await creditorStatementsApi.get({ ...params, company_wide: companyWide || undefined })).data;
    },
    enabled: params !== null,
  });
}
