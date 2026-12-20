-- =====================================================================
-- フェーズ3：Zoom の会議情報（placement_meetings）
--   要件 3.3.2「会議情報は、その授業の担当者と職員以外には表示しない」
--   要件 5.2  「Zoom の会議情報は、その授業の担当者と職員のみが参照できる」
--
-- なぜ別テーブルにするのか：
--   PostgreSQL の RLS は「行」単位でしか制限できず、「列」だけを隠すことはできない。
--   講師配置（全員が見られる）と同じテーブルに URL を置くと、全員に見えてしまう。
--   そこで URL だけを別テーブルに分け、こちらに「担当者と職員だけ」の RLS を付ける。
-- =====================================================================

create table public.placement_meetings (
  -- 講師配置と1対1。配置を消したら会議情報も消える
  placement_id uuid primary key references public.placements (id) on delete cascade,
  -- Zoom の参加用 URL。ボタンからこの URL を開くことで、ID・パスコードの手入力を不要にする
  join_url     text not null,
  created_at   timestamptz not null default now(),

  constraint placement_meetings_https check (join_url ~ '^https://')
);

comment on table public.placement_meetings is 'Zoom 会議情報（要件 3.3.2）。担当者と職員だけが閲覧できる';

alter table public.placement_meetings enable row level security;

-- 閲覧：職員、または「その配置の現在の担当者」だけ。
--   代講が確定して担当者が変われば、自動的に新しい担当者だけが見られるようになる。
create policy "担当者と職員だけが会議情報を閲覧できる"
  on public.placement_meetings for select
  to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.placements p
      where p.id = placement_id
        and p.teacher_id = (select auth.uid())
    )
  );

-- 作成・変更・削除：職員だけ
create policy "職員は会議情報を作成できる"
  on public.placement_meetings for insert
  to authenticated
  with check ((select public.is_admin()));

create policy "職員は会議情報を変更できる"
  on public.placement_meetings for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "職員は会議情報を削除できる"
  on public.placement_meetings for delete
  to authenticated
  using ((select public.is_admin()));

revoke all on table public.placement_meetings from anon;
revoke all on table public.placement_meetings from authenticated;
grant select, insert, update, delete on table public.placement_meetings to authenticated;
