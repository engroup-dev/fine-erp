import apiClient from "../client";

export interface SystemVersionResponse {
  id?: string;
  desktop_version: string;
  backend_version: string;
  platform?: string | null;
  recorded_at?: string;
}

export const recordSystemVersion = async (
  desktopVersion: string,
  platform?: string
): Promise<SystemVersionResponse> => {
  const response = await apiClient.post<SystemVersionResponse>("/system/version", {
    desktop_version: desktopVersion,
    platform: platform || (typeof navigator !== "undefined" ? navigator.platform : undefined),
  });
  return response.data;
};

export interface BackendVersion {
  backend_version: string;
  /** The server runs newer code than its database: update_backend.bat did not finish (absent on older servers). */
  database_update_required?: boolean;
}

export const getBackendVersion = async (): Promise<BackendVersion> => {
  const response = await apiClient.get<BackendVersion>("/system/version");
  return response.data;
};
