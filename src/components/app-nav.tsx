// 画面上部のメニュー（要件 3.4 の画面遷移：ダッシュボードから各画面へ）
import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { NavLink } from "./nav-link";

const GENERAL_LINKS = [
  { href: "/", label: "ホーム" },
  { href: "/placements", label: "講師配置" },
  { href: "/substitutions", label: "代講掲示板" },
  { href: "/attendance", label: "打刻・勤怠" },
];

const ADMIN_LINKS = [
  { href: "/admin/placements", label: "配置の作成・編集" },
  { href: "/admin/corrections", label: "修正申請の承認" },
];

export function AppNav() {
  return (
    // スマートフォンでは横にスクロールできるようにする
    <nav aria-label="メニュー" className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
      {/*
        「今いる画面」の強調には URL（usePathname）が必要で、URL はアクセスされるまで決まらない。
        そのため Suspense で囲み、待つ間は強調なしの同じリンクを表示する。
      */}
      <Suspense fallback={<PlainLinks links={GENERAL_LINKS} />}>
        {GENERAL_LINKS.map((l) => (
          <NavLink key={l.href} href={l.href}>
            {l.label}
          </NavLink>
        ))}
      </Suspense>
      {/* 職員用のメニューは権限を確認してから出す */}
      <Suspense fallback={null}>
        <AdminLinks />
      </Suspense>
    </nav>
  );
}

async function AdminLinks() {
  const user = await getCurrentUser();
  if (user.role !== "admin") return null;
  return (
    <Suspense fallback={<PlainLinks links={ADMIN_LINKS} />}>
      {ADMIN_LINKS.map((l) => (
        <NavLink key={l.href} href={l.href}>
          {l.label}
        </NavLink>
      ))}
    </Suspense>
  );
}

function PlainLinks({ links }: { links: { href: string; label: string }[] }) {
  return links.map((l) => (
    <Link key={l.href} href={l.href} className="whitespace-nowrap rounded-md px-3 py-1.5 text-sm text-slate-600">
      {l.label}
    </Link>
  ));
}
