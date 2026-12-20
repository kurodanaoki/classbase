-- =====================================================================
-- フェーズ5：勤怠（attendances）・勤怠の内訳（attendance_breakdowns）・修正申請（correction_requests）
--   要件 3.3.5「出勤・退勤は1回の操作で記録」「内訳は後日割り振る」
--             「本人が記録を直接書き換えることはできない（職員の承認を経る）」
--   要件 5.2  「一般権限の利用者は、他の利用者の勤怠記録を参照できない」
--
-- 方針：勤怠テーブルには、利用者による INSERT / UPDATE / DELETE を一切許可しない。
--       書き込みは、決められた操作だけを行う関数（出勤・退勤・交通費・承認）の中でのみ行う。
--       出勤・退勤の時刻はサーバーの now() を使い、端末の時計や入力値は使わない。
-- =====================================================================

-- 時間帯の重なりを禁止する排他制約（EXCLUDE）で、uuid の「=」比較を使うための拡張機能
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------
-- 勤怠：利用者 × 勤務日 で1件
-- ---------------------------------------------------------------------
create table public.attendances (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  work_date     date not null,          -- 勤務日（日本時間）
  clock_in      timestamptz not null,   -- 出勤時刻
  clock_out     timestamptz,            -- 退勤時刻（null ＝ 勤務中）
  transport_fee integer,                -- 交通費（円）。null ＝ 未登録
  created_at    timestamptz not null default now(),

  constraint attendances_one_per_day unique (user_id, work_date),
  constraint attendances_time_order check (clock_out is null or clock_out > clock_in),
  constraint attendances_transport_fee_range check (transport_fee between 0 and 100000)
);

comment on table public.attendances is '勤怠（要件 3.5）。書き込みは関数経由のみ';

alter table public.attendances enable row level security;

-- 閲覧：本人の分だけ。職員は全員分（要件 3.2.2・5.2）
create policy "本人と職員だけが勤怠を閲覧できる"
  on public.attendances for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- INSERT / UPDATE / DELETE のポリシーは作らない ＝ 直接の書き換えはできない
revoke all on table public.attendances from anon;
revoke all on table public.attendances from authenticated;
grant select on table public.attendances to authenticated;

-- ---------------------------------------------------------------------
-- 勤怠の内訳：勤務時間のうち、どの時間帯が事務・授業・休憩か
-- ---------------------------------------------------------------------
create type public.breakdown_kind as enum ('office', 'lesson', 'break'); -- 事務 / 授業 / 休憩

create table public.attendance_breakdowns (
  id            uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendances (id) on delete cascade,
  start_at      timestamptz not null,
  end_at        timestamptz not null,
  kind          public.breakdown_kind not null,
  created_at    timestamptz not null default now(),

  constraint breakdowns_time_order check (end_at > start_at),
  -- 同じ勤怠の中で、時間帯が重なる内訳は登録できない
  constraint breakdowns_no_overlap exclude using gist (
    attendance_id with =,
    tstzrange(start_at, end_at) with &&
  )
);

comment on table public.attendance_breakdowns is '勤怠の内訳（要件 3.5）。本人が後日登録する';

-- 内訳は「出勤〜退勤」の範囲内に限る（他のテーブルを見るので CHECK ではなくトリガー）
create function public.ensure_breakdown_within_attendance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_in  timestamptz;
  v_out timestamptz;
begin
  select clock_in, clock_out into v_in, v_out
  from public.attendances
  where id = new.attendance_id;

  if v_out is null then
    raise exception '退勤を記録してから内訳を登録してください';
  end if;
  -- 画面では分単位で入力するので、出勤時刻の秒は切り捨てて比べる（16:45:30 の出勤なら 16:45 から登録できる）
  if new.start_at < date_trunc('minute', v_in) or new.end_at > v_out then
    raise exception '内訳は出勤〜退勤の時間内で登録してください';
  end if;
  return new;
end;
$$;

create trigger breakdowns_within_attendance
  before insert or update on public.attendance_breakdowns
  for each row execute function public.ensure_breakdown_within_attendance();

alter table public.attendance_breakdowns enable row level security;

-- 閲覧：本人と職員
create policy "本人と職員だけが内訳を閲覧できる"
  on public.attendance_breakdowns for select
  to authenticated
  using (
    exists (
      select 1 from public.attendances a
      where a.id = attendance_id
        and (a.user_id = (select auth.uid()) or (select public.is_admin()))
    )
  );

-- 登録・変更・削除：本人だけ（内訳は出勤・退勤時刻とは別の情報なので、本人が後から整えられる）
create policy "本人は自分の内訳を登録できる"
  on public.attendance_breakdowns for insert
  to authenticated
  with check (
    exists (select 1 from public.attendances a
            where a.id = attendance_id and a.user_id = (select auth.uid()))
  );

create policy "本人は自分の内訳を変更できる"
  on public.attendance_breakdowns for update
  to authenticated
  using (
    exists (select 1 from public.attendances a
            where a.id = attendance_id and a.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.attendances a
            where a.id = attendance_id and a.user_id = (select auth.uid()))
  );

create policy "本人は自分の内訳を削除できる"
  on public.attendance_breakdowns for delete
  to authenticated
  using (
    exists (select 1 from public.attendances a
            where a.id = attendance_id and a.user_id = (select auth.uid()))
  );

revoke all on table public.attendance_breakdowns from anon;
revoke all on table public.attendance_breakdowns from authenticated;
grant select, insert, update, delete on table public.attendance_breakdowns to authenticated;

-- ---------------------------------------------------------------------
-- 修正申請：打刻の誤り・漏れを本人が申請し、職員が承認・却下する
-- ---------------------------------------------------------------------
create type public.correction_status as enum ('pending', 'approved', 'rejected'); -- 申請中 / 承認 / 却下

create table public.correction_requests (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  attendance_id       uuid references public.attendances (id) on delete set null, -- 打刻漏れなら null
  work_date           date not null,          -- 対象の勤務日
  requested_clock_in  timestamptz not null,   -- 正しい出勤時刻
  requested_clock_out timestamptz not null,   -- 正しい退勤時刻
  reason              text not null,          -- 理由
  status              public.correction_status not null default 'pending',
  reviewer_id         uuid references public.profiles (id), -- 承認者
  reviewed_at         timestamptz,
  created_at          timestamptz not null default now(),

  constraint corrections_time_order check (requested_clock_out > requested_clock_in),
  -- 出勤時刻の日付（日本時間）が勤務日と一致すること
  constraint corrections_date_matches check (
    (requested_clock_in at time zone 'Asia/Tokyo')::date = work_date
  ),
  constraint corrections_reason_length check (char_length(reason) between 1 and 500),
  -- 処理済みなら承認者と日時が必ず入っている
  constraint corrections_review_consistency check (
    (status = 'pending'  and reviewer_id is null     and reviewed_at is null) or
    (status <> 'pending' and reviewer_id is not null and reviewed_at is not null)
  )
);

comment on table public.correction_requests is '修正申請（要件 3.5）。承認は review_correction 関数のみ';

create index correction_requests_status_idx on public.correction_requests (status, created_at);

alter table public.correction_requests enable row level security;

create policy "本人と職員だけが修正申請を閲覧できる"
  on public.correction_requests for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- 申請：本人として、申請中の状態でだけ作れる。対象の勤怠を指定する場合は自分の同じ日の勤怠に限る
create policy "本人は修正を申請できる"
  on public.correction_requests for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and reviewer_id is null
    and work_date <= public.jst_today()
    and (
      attendance_id is null
      or exists (
        select 1 from public.attendances a
        where a.id = attendance_id
          and a.user_id = (select auth.uid())
          and a.work_date = correction_requests.work_date
      )
    )
  );

revoke all on table public.correction_requests from anon;
revoke all on table public.correction_requests from authenticated;
grant select, insert on table public.correction_requests to authenticated;

-- =====================================================================
-- 勤怠を書き込む関数（security definer：RLS で禁止した書き込みを、この中でだけ行う）
-- =====================================================================

-- 出勤：今日（日本時間）の勤怠を作る。ボタン1回で完結（要件 3.3.5 第1段階）
create function public.clock_in()
returns public.attendances
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.attendances;
begin
  if v_uid is null then
    raise exception 'ログインが必要です';
  end if;

  insert into public.attendances (user_id, work_date, clock_in)
  values (v_uid, public.jst_today(), now())
  on conflict (user_id, work_date) do nothing
  returning * into v_row;

  if v_row.id is null then
    raise exception '本日はすでに出勤を記録しています。誤りは修正申請をしてください';
  end if;
  return v_row;
end;
$$;

-- 退勤：まだ退勤していない直近の勤怠（24時間以内）に退勤時刻を入れる。上書きはできない
create function public.clock_out()
returns public.attendances
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.attendances;
begin
  if v_uid is null then
    raise exception 'ログインが必要です';
  end if;

  update public.attendances
     set clock_out = now()
   where id = (
     select id from public.attendances
      where user_id = v_uid
        and clock_out is null
        and clock_in > now() - interval '24 hours'
      order by clock_in desc
      limit 1
   )
  returning * into v_row;

  if v_row.id is null then
    raise exception '出勤中の記録がありません。打刻漏れは修正申請をしてください';
  end if;
  return v_row;
end;
$$;

-- 交通費：本人が自分の勤怠に登録・変更する（出勤・退勤時刻には触れない）
create function public.set_transport_fee(p_attendance_id uuid, p_fee integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'ログインが必要です';
  end if;

  update public.attendances
     set transport_fee = p_fee
   where id = p_attendance_id
     and user_id = auth.uid();

  if not found then
    raise exception '対象の勤怠が見つかりません';
  end if;
end;
$$;

-- 承認・却下：職員だけ。承認したときだけ勤怠に反映する（要件 3.3.5「打刻の修正」）
create function public.review_correction(p_request_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  r     public.correction_requests;
begin
  if not public.is_admin() then
    raise exception '修正申請を処理できるのは職員だけです';
  end if;

  -- for update：同じ申請を2人の職員が同時に処理しないよう、行をロックする
  select * into r
  from public.correction_requests
  where id = p_request_id
  for update;

  if r.id is null then
    raise exception '申請が見つかりません';
  end if;
  if r.status <> 'pending' then
    raise exception 'この申請はすでに処理されています';
  end if;
  if r.user_id = v_uid then
    raise exception '自分の申請は、別の職員が処理してください';
  end if;

  if p_approve then
    if r.attendance_id is not null then
      -- 打刻の誤り：既存の勤怠を訂正
      update public.attendances
         set clock_in = r.requested_clock_in,
             clock_out = r.requested_clock_out
       where id = r.attendance_id;
    else
      -- 打刻の漏れ：勤怠を新しく作る（その日の記録がすでにあれば訂正）
      insert into public.attendances (user_id, work_date, clock_in, clock_out)
      values (r.user_id, r.work_date, r.requested_clock_in, r.requested_clock_out)
      on conflict (user_id, work_date) do update
        set clock_in = excluded.clock_in,
            clock_out = excluded.clock_out;
    end if;
  end if;

  update public.correction_requests
     set status = case when p_approve then 'approved'::public.correction_status
                       else 'rejected'::public.correction_status end,
         reviewer_id = v_uid,
         reviewed_at = now()
   where id = p_request_id;
end;
$$;

-- 関数の実行権限：ログイン者のみ
revoke execute on function public.clock_in() from public, anon;
revoke execute on function public.clock_out() from public, anon;
revoke execute on function public.set_transport_fee(uuid, integer) from public, anon;
revoke execute on function public.review_correction(uuid, boolean) from public, anon;
revoke execute on function public.ensure_breakdown_within_attendance() from public, anon, authenticated;
grant execute on function public.clock_in() to authenticated;
grant execute on function public.clock_out() to authenticated;
grant execute on function public.set_transport_fee(uuid, integer) to authenticated;
grant execute on function public.review_correction(uuid, boolean) to authenticated;
