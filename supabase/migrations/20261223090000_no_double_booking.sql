-- =====================================================================
-- 同じ時間帯に、1人の講師が2つの授業を担当できないようにする
--   オンライン理社講座では、1日の8コマが同じ時刻に始まる（要件 2.5.1「8つの Zoom」）。
--   授業がある講師は、同じ時間帯の別の授業には入れない。
--   代講の立候補でも、職員による配置の作成・編集でも守られるよう、表のルールにする。
-- =====================================================================

-- 排他制約：「講師が同じ」かつ「時間帯が重なる」2つの行を、同時に置けない
--   （uuid を「=」で比べるための btree_gist は、勤怠のマイグレーションで有効にしてある）
--   終了と開始がちょうど同じ時刻（19:00〜20:00 と 20:00〜21:00）は、重なりとみなさない。
alter table public.placements
  add constraint placements_teacher_no_overlap exclude using gist (
    teacher_id with =,
    tsrange(lesson_date + start_time, lesson_date + end_time) with &&
  );

-- ---------------------------------------------------------------------
-- claim_substitution を作り直す。
--   変えたのは「担当者を自分に変更」の部分だけ。上のルールに当たったときに、
--   利用者に分かる言葉で断る。先着1名の確定のしくみは、元のまま。
-- ---------------------------------------------------------------------
create or replace function public.claim_substitution(p_request_id uuid)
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
  begin
    update public.placements
       set teacher_id = v_uid
     where id = v_placement_id
       and lesson_date >= public.jst_today();

    if not found then
      -- 例外を出すと、上の確定もまとめて取り消される（関数全体が1つのトランザクション）
      raise exception '終了した授業には立候補できません';
    end if;
  exception
    -- 同じ時間帯に自分の授業がある。募集は「募集中」に戻り、他の講師が立候補できる
    when exclusion_violation then
      raise exception '同じ時間帯に、別の授業を担当しています';
  end;

  return v_placement_id;
end;
$$;
