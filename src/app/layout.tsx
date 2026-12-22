// すべての画面に共通する一番外側の枠
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClassBase",
  description: "オンライン理社講座の講師配置・Zoom 起動・代講・勤怠をまとめる業務アプリ（ポートフォリオ用の再実装）",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja">
      <body className="min-h-dvh bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
