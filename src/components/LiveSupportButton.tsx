import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Headphones } from "lucide-react";
import { settingsQuery } from "@/lib/data";

export function LiveSupportButton() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { data: settings } = useQuery(settingsQuery);
  if (path.startsWith("/admin") || path.startsWith("/support")) return null;
  const online = settings?.support_online !== false;
  return (
    <Link
      to="/support"
      className="fixed bottom-24 right-3 z-40 flex items-center gap-2 rounded-full bg-[#ff4d94] px-4 py-3 text-sm font-semibold text-white shadow-lg md:bottom-8 md:right-6"
    >
      <Headphones className="h-5 w-5" />
      Live Support
      <span className={`h-2.5 w-2.5 rounded-full ${online ? "bg-emerald-300" : "bg-white/60"}`} />
    </Link>
  );
}
