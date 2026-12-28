import React from "react";
import { useQuery } from "@tanstack/react-query";
import { DatabaseZap } from "lucide-react";
import { getBackendVersion } from "../../api/endpoints/system";
import { useLockStore } from "../../stores/lockStore";
import { useServerConfigStore } from "../../stores/serverConfigStore";

/**
 * User notes (Dec 26, 2026): vouchers, purchase orders and restock requests
 * failed with "Server Error" because the server's program was newer than its
 * database. Says so, and what to run, until the update is finished.
 */
export const DatabaseUpdateBanner: React.FC = () => {
  const locked = useLockStore((s) => s.locked);
  const serverUrl = useServerConfigStore((s) => s.serverUrl);
  const { data } = useQuery({
    queryKey: ["databaseUpdateRequired", serverUrl],
    queryFn: async () => Boolean((await getBackendVersion()).database_update_required),
    enabled: !locked,
    refetchInterval: 60_000,
    retry: false,
  });

  if (!data) return null;

  return (
    <div dir="rtl" role="alert" className="flex items-center gap-3 bg-red-700 px-4 py-2.5 text-white shadow-md">
      <DatabaseZap className="h-5 w-5 shrink-0" />
      <div>
        <span className="text-sm font-semibold">تحديث الخادم لم يكتمل — قاعدة البيانات أقدم من البرنامج</span>
        <span className="block text-xs opacity-90">
          قد تفشل بعض العمليات مثل السندات وأوامر الشراء والتموين الداخلي. شغّل{" "}
          <code dir="ltr" className="rounded bg-red-800 px-1 py-0.5">update_backend.bat</code> على جهاز الخادم وانتظر حتى
          ينتهي دون أخطاء.
        </span>
      </div>
    </div>
  );
};
