-- =====================================================================
-- フェーズ1：利用者（profiles）
--   要件 3.5「利用者：番号、氏名、区分、権限」
--   要件 3.2.2「アルバイトには管理者権限を付与しない」
-- =====================================================================

-- 区分：講師 / オンラインサポート / 職員
create type public.user_category as enum ('teacher', 'online_support', 'staff');

-- 権限：一般 / 管理者
create type public.user_role as enum ('general', 'admin');

-- 利用者テーブル
--   ログイン情報（パスワードなど）は Supabase Auth の auth.users が持つ。
--   ここには業務で使う情報だけを置き、id で auth.users と1対1に結び付ける。
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  user_number text not null unique,              -- 個人番号（ログインに使う）
  name        text not null,                     -- 氏名
  category    public.user_category not null,     -- 区分
  role        public.user_role not null default 'general', -- 権限
  created_at  timestamptz not null default now(),

  -- 個人番号は半角数字のみ（内部用メールアドレスの作成に使うため）
  constraint profiles_user_number_format check (user_number ~ '^[0-9]{4,10}$'),

  -- 管理者になれるのは職員だけ。講師・オンラインサポートに admin を入れようとすると DB が拒否する
  constraint profiles_admin_only_staff check (role = 'general' or category = 'staff')
);

comment on table public.profiles is '利用者（要件 3.5）。auth.users と1対1';

-- ---------------------------------------------------------------------
-- 行レベルセキュリティ（RLS）
--   有効にすると「許可するポリシーが無い操作はすべて拒否」になる。
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;

-- 閲覧：ログインしている人は全員の氏名などを見られる（講師配置に担当者名を出すため）
create policy "ログイン者は利用者一覧を閲覧できる"
  on public.profiles for select
  to authenticated
  using (true);

-- 追加・変更・削除のポリシーは作らない ＝ 画面からは誰も変更できない。
-- アカウントの作成は service_role キーを使う管理スクリプト（scripts/seed.ts）だけが行う。

-- テーブルの操作権限も明示しておく（RLS と二重の守り）
revoke all on table public.profiles from anon;          -- 未ログインは一切触れない
revoke all on table public.profiles from authenticated;
grant select on table public.profiles to authenticated; -- ログイン者は読むだけ

-- ---------------------------------------------------------------------
-- is_admin()：ログイン中の人が管理者（職員）かどうか
--   今後の RLS ポリシーで「職員なら許可」と書くために使う。
--   security definer：関数の作成者の権限で実行する。
--     → profiles の RLS を通さずに自分の権限を確認できる（ポリシーの循環を防ぐ）。
--   set search_path = ''：別スキーマの同名テーブルにすり替えられる攻撃を防ぐ（Supabase 推奨）。
-- ---------------------------------------------------------------------
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

-- 関数は既定で誰でも実行できるので、ログイン者だけに絞る
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
