// ログイン後の画面（S-02〜S-09）に共通する枠：上部のヘッダーとメニュー
// フォルダ名の (app) はグループ分け用で、URL には含まれない。
import { Suspense } from "react";
import Link from "next/link";
import { UserMenu } from "@/components/user-menu";
import { AppNav } from "@/components/app-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/" className="text-lg font-bold text-teal-800">
            ClassBase
          </Link>
          {/* 利用者名は Cookie を読むので、読み込みを待つ部分を Suspense で囲む */}
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
        <AppNav />
      </header>
      {children}
    </div>
  );
}
