-- =====================================================================
-- フェーズ2：講師配置（placements）
--   要件 3.5「講師配置：日付、授業、担当者」
--   要件 3.3.3「講師は自分の担当だけでなく、全体の配置も閲覧できる」
--   Zoom の会議情報は別テーブル（フェーズ3）に分ける。
-- =====================================================================

-- 日本時間の「今日」。サーバーは UTC で動くので、日付の判定は必ずこの関数を使う。
create function public.jst_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Tokyo')::date;
$$;

create table public.placements (
  id          uuid primary key default gen_random_uuid(),
  lesson_date date not null,                   -- 日付
  start_time  time not null,                   -- 開始時刻
  end_time    time not null,                   -- 終了時刻
  lesson_name text not null,                   -- 授業名（例：中2 理科）
  teacher_id  uuid not null references public.profiles (id), -- 担当講師
  created_at  timestamptz not null default now(),

  constraint placements_time_order check (end_time > start_time),
  constraint placements_lesson_name_length check (char_length(lesson_name) between 1 and 50)
);

comment on table public.placements is '講師配置（要件 3.5）。Zoom 情報は placement_meetings に分離';

-- よく使う検索（日付ごとの一覧、自分の担当）を速くする索引
create index placements_date_idx on public.placements (lesson_date, start_time);
create index placements_teacher_date_idx on public.placements (teacher_id, lesson_date);

-- ---------------------------------------------------------------------
-- 担当者は「講師」区分であることを確認するトリガー
--   CHECK 制約は他のテーブル（profiles）を参照できないため、トリガーで確認する。
--   オンラインサポートは授業を担当しない（要件 1.3）。
-- ---------------------------------------------------------------------
create function public.ensure_placement_teacher()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = new.teacher_id and category = 'teacher'
  ) then
    raise exception '担当者には講師を指定してください';
  end if;
  return new;
end;
$$;

create trigger placements_teacher_check
  before insert or update of teacher_id on public.placements
  for each row execute function public.ensure_placement_teacher();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.placements enable row level security;

-- 閲覧：ログインしている人は全員（全体の配置を見られる）
create policy "ログイン者は講師配置を閲覧できる"
  on public.placements for select
  to authenticated
  using (true);

-- 作成・変更・削除：職員（管理者）だけ（要件 3.2.2）
create policy "職員は講師配置を作成できる"
  on public.placements for insert
  to authenticated
  with check ((select public.is_admin()));

create policy "職員は講師配置を変更できる"
  on public.placements for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "職員は講師配置を削除できる"
  on public.placements for delete
  to authenticated
  using ((select public.is_admin()));

revoke all on table public.placements from anon;
revoke all on table public.placements from authenticated;
grant select, insert, update, delete on table public.placements to authenticated;

revoke execute on function public.jst_today() from public, anon;
grant execute on function public.jst_today() to authenticated;
revoke execute on function public.ensure_placement_teacher() from public, anon, authenticated;
