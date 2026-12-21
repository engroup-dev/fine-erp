import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Settings } from "lucide-react";
import { getBackendVersion } from "../../api/endpoints/system";
import { useServerConfigStore } from "../../stores/serverConfigStore";
import { openServerSettings } from "../../lib/utils/serverSettings";

/**
 * The server's state on the login screen (user note, Dec 20, 2026: «تعذر
 * الاتصال بالخادم» after the devices restart). It checks the public version
 * endpoint every few seconds while the server is down, so the screen shows the
 * moment the server comes back, and offers the server settings.
 */
export const ServerStatus: React.FC = () => {
  const serverUrl = useServerConfigStore((s) => s.serverUrl);
  const [state, setState] = useState<"checking" | "up" | "down">("checking");

  const check = useCallback(async () => {
    try {
      await getBackendVersion();
      setState("up");
    } catch {
      setState("down");
    }
  }, []);

  useEffect(() => {
    setState("checking");
    void check();
  }, [check, serverUrl]);

  useEffect(() => {
    const interval = setInterval(check, state === "down" ? 5000 : 30000);
    return () => clearInterval(interval);
  }, [check, state]);

  const dot =
    state === "up"
      ? "bg-app-status-positive"
      : state === "down"
        ? "bg-app-status-danger animate-pulse"
        : "bg-app-label-tertiary";
  const label =
    state === "up"
      ? "الخادم متصل"
      : state === "down"
        ? "الخادم غير متاح — نعيد المحاولة تلقائيًا"
        : "جارٍ فحص الاتصال بالخادم…";

  return (
    <div className="mt-4 space-y-2 rounded-app-lg border border-app-separator bg-app-bg-primary p-3 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-semibold text-app-label-primary">
          <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
          {label}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void check()}
            title="فحص الآن"
            className="rounded-md p-1 text-app-label-secondary hover:bg-app-fill-f1"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={openServerSettings}
            className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 font-semibold text-app-accent hover:bg-app-fill-f1"
          >
            <Settings className="h-3.5 w-3.5" /> إعدادات الخادم
          </button>
        </span>
      </div>
      <div dir="ltr" className="truncate text-start font-mono text-app-label-tertiary">
        {serverUrl}
      </div>
      {state === "down" && (
        <p className="leading-relaxed text-app-label-secondary">
          تأكد أن جهاز الخادم يعمل ومتصل بالشبكة، وأن عنوان الخادم صحيح. بعد إعادة تشغيل جهاز الخادم قد يحتاج دقيقة
          ليعمل.
        </p>
      )}
    </div>
  );
};
