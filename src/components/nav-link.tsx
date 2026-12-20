"use client";
// メニューの1項目。今いる画面のリンクを強調表示する（URL を知るためブラウザ側で動かす）。

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  // "/" はホームだけ、それ以外は配下のページも含めて「今いる」とみなす
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${
        active ? "bg-teal-50 font-semibold text-teal-800" : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      {children}
    </Link>
  );
}
