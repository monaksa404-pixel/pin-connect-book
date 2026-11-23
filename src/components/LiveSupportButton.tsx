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
      aria-label="Live Support"
      className="fixed bottom-24 right-3 z-40 grid h-12 w-12 place-items-center rounded-full bg-[#ff4d94] text-white shadow-lg md:bottom-8 md:right-6"
    >
      <Headphones className="h-5 w-5" />
      <span className={`absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-[#ff4d94] ${online ? "bg-emerald-300" : "bg-white/60"}`} />
    </Link>
  );
}
