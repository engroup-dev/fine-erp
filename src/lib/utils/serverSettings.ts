import type { AxiosError } from "axios";

/**
 * The server settings dialog lives in App (Ctrl+Shift+S). User note (Dec 20,
 * 2026): after a restart people need it without knowing the shortcut, so the
 * login screen and the connection banner open it through this event.
 */
export const OPEN_SERVER_SETTINGS_EVENT = "fine:open-server-settings";

export const openServerSettings = () => window.dispatchEvent(new Event(OPEN_SERVER_SETTINGS_EVENT));

/** No answer at all, or the proxy in front of the server answering for it. */
export const isServerUnreachable = (error: unknown): boolean => {
  const err = error as AxiosError | undefined;
  if (!err || typeof err !== "object") return false;
  if (!err.response) return true;
  return err.response.status >= 502;
};
