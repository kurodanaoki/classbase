// データベースのエラーを、利用者に見せる日本語のメッセージに変える。

/** Server Action が画面に返す結果。null は「まだ何もしていない」 */
export type ActionResult = { ok: boolean; message: string } | null;

type DbError = { code?: string; message: string };

export function toUserMessage(error: DbError): string {
  switch (error.code) {
    // 関数の中で raise exception した日本語のメッセージは、そのまま見せる
    case "P0001":
      return error.message;
    // RLS や権限で拒否された
    case "42501":
      return "この操作を行う権限がありません。";
    // 一意制約（同じものが既にある）
    case "23505":
      return "同じ内容がすでに登録されています。";
    // 排他制約（時間帯の重なり）。どの表のルールに当たったかは、制約の名前で見分ける
    case "23P01":
      return error.message.includes("placements_teacher_no_overlap")
        ? "この講師は、同じ時間帯に別の授業を担当しています。"
        : "時間帯が他の内訳と重なっています。";
    // CHECK 制約
    case "23514":
      return "入力内容が条件を満たしていません。時刻や金額を確認してください。";
    default:
      return "処理に失敗しました。時間をおいてもう一度お試しください。";
  }
}

export function fail(message: string): ActionResult {
  return { ok: false, message };
}

export function succeed(message: string): ActionResult {
  return { ok: true, message };
}
