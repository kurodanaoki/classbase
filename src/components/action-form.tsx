"use client";
// Server Action を呼ぶフォームの共通部品。
// 送信中はボタンを押せなくし（二重送信を防ぐ）、結果のメッセージを下に表示する。

import { useActionState, type ReactNode } from "react";
import type { ActionResult } from "@/lib/errors";
import { ui } from "@/lib/ui";

type Props = {
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>;
  submitLabel: string;
  pendingLabel?: string;
  buttonClassName?: string;
  className?: string;
  /** 指定すると、送信前に確認ダイアログを出す（削除など取り消しにくい操作用） */
  confirmMessage?: string;
  children?: ReactNode;
};

export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "処理中…",
  buttonClassName = ui.btnPrimary,
  className,
  confirmMessage,
  children,
}: Props) {
  const [state, formAction, isPending] = useActionState(action, null);

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) {
          event.preventDefault(); // キャンセルされたら送信しない
        }
      }}
    >
      {children}
      <button type="submit" disabled={isPending} className={buttonClassName}>
        {isPending ? pendingLabel : submitLabel}
      </button>
      {state && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`mt-2 text-sm ${state.ok ? "text-teal-700" : "text-red-700"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
