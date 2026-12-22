// S-01 ログイン画面
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン | ClassBase" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <h1 className="text-center text-3xl font-bold text-teal-800">ClassBase</h1>
      <p className="mt-2 text-center text-sm font-semibold text-slate-700">オンライン理社講座 講師・スタッフ用</p>
      <p className="mt-1 text-center text-sm text-slate-500">
        個人番号とパスワードでログインしてください
      </p>
      <div className="mt-8">
        <LoginForm />
      </div>
    </main>
  );
}
