// 個人番号 ⇔ 内部用メールアドレスの変換。
//
// Supabase Auth は「メールアドレス＋パスワード」でログインする仕組みなので、
// 個人番号から機械的にメールアドレスを作ってログインに使う（docs/design.md 4章）。
// このアドレスにメールが送られることはない。利用者が目にするのは個人番号だけ。
//
// 画面（Next.js）とシードスクリプトの両方から使うため、サーバー専用の処理は入れない。

// 内部用ドメイン。".example" は例示用に予約されていて、実在しないことが保証されている。
const INTERNAL_EMAIL_DOMAIN = "users.classbase.example";

// 個人番号の形式：半角数字 4〜10 桁（DB の制約 profiles_user_number_format と同じ）
const USER_NUMBER_PATTERN = /^[0-9]{4,10}$/;

/** 個人番号として正しい形式かどうか */
export function isValidUserNumber(value: string): boolean {
  return USER_NUMBER_PATTERN.test(value);
}

/** 個人番号 → ログイン用の内部メールアドレス（例：1001 → 1001@users.classbase.example） */
export function toInternalEmail(userNumber: string): string {
  return `${userNumber}@${INTERNAL_EMAIL_DOMAIN}`;
}

/** 内部メールアドレスかどうか（シードで古いデモアカウントを消すときに使う） */
export function isInternalEmail(email: string): boolean {
  return email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`);
}
