"use client";
// S-01 ログインフォーム（ブラウザで動く部品）。
// useActionState で「送信中かどうか」と「サーバーから返ったエラー」を受け取る。

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

const initialState: LoginState = { error: null };

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(login, initialState);

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <label htmlFor="userNumber" className="block text-sm font-medium text-slate-700">
          個人番号
        </label>
        {/* inputMode="numeric"：スマートフォンで数字キーボードを出す */}
        <input
          id="userNumber"
          name="userNumber"
          type="text"
          inputMode="numeric"
          autoComplete="username"
          required
          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-3 text-lg focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-slate-700">
          パスワード
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-3 text-lg focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
        />
      </div>

      {/* エラーメッセージ。role="alert" で読み上げソフトにも伝わる */}
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-lg bg-teal-700 py-3 text-lg font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
      >
        {isPending ? "ログイン中…" : "ログイン"}
      </button>
    </form>
  );
}
