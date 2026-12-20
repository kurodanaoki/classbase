// 修正申請の状態（申請中／承認／却下）の表示
import type { Database } from "@/lib/database.types";
import { ui } from "@/lib/ui";

type Status = Database["public"]["Enums"]["correction_status"];

const STYLES: Record<Status, { label: string; className: string }> = {
  pending: { label: "申請中", className: "bg-amber-100 text-amber-800" },
  approved: { label: "承認", className: "bg-teal-100 text-teal-800" },
  rejected: { label: "却下", className: "bg-slate-200 text-slate-700" },
};

export function CorrectionStatusBadge({ status }: { status: Status }) {
  const s = STYLES[status];
  return <span className={`${ui.badge} ${s.className}`}>{s.label}</span>;
}
