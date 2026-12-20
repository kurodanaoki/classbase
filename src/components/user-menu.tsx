// ヘッダー右側：ログイン中の利用者名とログアウトボタン
import { getCurrentUser, CATEGORY_LABELS } from "@/lib/auth";
import { logout } from "@/app/(app)/actions";

export async function UserMenu() {
  const user = await getCurrentUser();

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-slate-600">
        {user.name}
        <span className="ml-1 text-xs text-slate-400">（{CATEGORY_LABELS[user.category]}）</span>
      </span>
      {/* フォームの送信先を Server Action にすると、JavaScript なしでも動く */}
      <form action={logout}>
        <button
          type="submit"
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
        >
          ログアウト
        </button>
      </form>
    </div>
  );
}
