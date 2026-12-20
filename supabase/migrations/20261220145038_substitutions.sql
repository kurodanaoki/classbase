-- =====================================================================
-- フェーズ4：代講募集（substitution_requests）
--   要件 3.3.4「選択した時点で講師配置に反映（先着順）」
--             「1名が確定した時点で、他の利用者の画面には表示されなくなる」
-- =====================================================================

create type public.substitution_status as enum ('open', 'filled'); -- 募集中 / 確定

create table public.substitution_requests (
  id           uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements (id) on delete cascade, -- 対象の授業
  requested_by uuid not null default auth.uid() references public.profiles (id), -- 欠勤した講師
  status       public.substitution_status not null default 'open',
  filled_by    uuid references public.profiles (id), -- 確定した講師
  filled_at    timestamptz,
  created_at   timestamptz not null default now(),

  -- 状態と確定者の組み合わせが矛盾しないようにする
  constraint substitution_status_consistency check (
    (status = 'open'   and filled_by is null     and filled_at is null) or
    (status = 'filled' and filled_by is not null and filled_at is not null)
  )
);

comment on table public.substitution_requests is '代講募集（要件 3.5）';

-- 同じ授業に「募集中」の募集は1件まで（部分ユニーク索引：status = 'open' の行だけが対象）
create unique index substitution_one_open_per_placement
  on public.substitution_requests (placement_id)
  where status = 'open';

alter table public.substitution_requests enable row level security;

-- 閲覧：ログイン者全員。画面では「募集中」だけを表示する。
--   （確定した行も見えるようにしておくと、Realtime で「確定した」という変更通知が全員に届く）
create policy "ログイン者は代講募集を閲覧できる"
  on public.substitution_requests for select
  to authenticated
  using (true);

-- 掲示（欠勤の登録）：その授業の担当講師本人が、今日以降の授業についてだけ行える
create policy "担当講師は自分の授業の代講を募集できる"
  on public.substitution_requests for insert
  to authenticated
  with check (
    requested_by = (select auth.uid())
    and status = 'open'
    and exists (
      select 1 from public.placements p
      where p.id = placement_id
        and p.teacher_id = (select auth.uid())
        and p.lesson_date >= public.jst_today()
    )
  );

-- 変更・削除のポリシーは作らない。確定は下の関数 claim_substitution だけが行う。
revoke all on table public.substitution_requests from anon;
revoke all on table public.substitution_requests from authenticated;
grant select, insert on table public.substitution_requests to authenticated;

-- ---------------------------------------------------------------------
-- claim_substitution：代講への立候補（＝先着1名で確定）
--
-- 同時押しへの対策：
--   「status が open なら filled にする」を1つの UPDATE 文で行う。
--   PostgreSQL は同じ行への UPDATE を行ロックで1つずつ処理し、
--   後から来た UPDATE は先の確定を待ってから WHERE 条件を評価し直す。
--   そのとき status はもう 'filled' なので条件に合わず、0行の更新になる。
--   → 何人が同時に押しても、確定できるのは1人だけ。
-- ---------------------------------------------------------------------
create function public.claim_substitution(p_request_id uuid)
returns uuid  -- 担当になった講師配置の id
language plpgsql
security definer  -- RLS では許可していない UPDATE を、この関数の中でだけ行う
set search_path = ''
as $$
declare
  v_uid          uuid := auth.uid();
  v_placement_id uuid;
begin
  if v_uid is null then
    raise exception 'ログインが必要です';
  end if;

  -- 立候補できるのは講師だけ（オンラインサポート・職員は不可）
  if not exists (
    select 1 from public.profiles where id = v_uid and category = 'teacher'
  ) then
    raise exception '代講に立候補できるのは講師だけです';
  end if;

  -- ここが「先着1名」の要。募集中のときだけ自分で確定する
  update public.substitution_requests r
     set status = 'filled', filled_by = v_uid, filled_at = now()
   where r.id = p_request_id
     and r.status = 'open'
     and r.requested_by <> v_uid  -- 自分の欠勤には立候補できない
  returning r.placement_id into v_placement_id;

  if v_placement_id is null then
    raise exception 'この代講募集はすでに確定しています';
  end if;

  -- 講師配置の担当者を自分に変更（今日以降の授業のみ）
  update public.placements
     set teacher_id = v_uid
   where id = v_placement_id
     and lesson_date >= public.jst_today();

  if not found then
    -- 例外を出すと、上の確定もまとめて取り消される（関数全体が1つのトランザクション）
    raise exception '終了した授業には立候補できません';
  end if;

  return v_placement_id;
end;
$$;

revoke execute on function public.claim_substitution(uuid) from public, anon;
grant execute on function public.claim_substitution(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 職員が S-08 で担当者を直接変更したら、その授業の「募集中」の代講は不要になるので取り下げる。
--   （claim_substitution では先に募集を確定させてから担当者を変えるので、ここでは消えない）
-- ---------------------------------------------------------------------
create function public.close_open_substitutions_on_reassign()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.substitution_requests
   where placement_id = new.id
     and status = 'open';
  return new;
end;
$$;

create trigger placements_reassign_closes_substitutions
  after update of teacher_id on public.placements
  for each row
  when (old.teacher_id is distinct from new.teacher_id)
  execute function public.close_open_substitutions_on_reassign();

revoke execute on function public.close_open_substitutions_on_reassign() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Realtime：代講募集の変更をブラウザへ即時に通知する
--   確定した募集を、他の講師の画面から再読み込みなしで消すため（要件 3.3.4 の受け入れ条件）
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.substitution_requests;
