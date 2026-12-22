-- 管理用ロール service_role に、テーブルを操作する権限を明示的に与える。
--
-- service_role は、シード（scripts/seed.ts）とテストが Secret key で接続したときのロール。
-- Supabase には「新しいテーブルの権限を API 用のロールへ自動で与える」設定があるが、
-- 本番のプロジェクトでは推奨どおりオフにしている。自動の設定に頼ると環境によって
-- 動いたり動かなかったりするので、必要な権限をここに書いておく。
--
-- service_role は RLS を通らない。そのため Secret key はアプリでは使わず、Git にも含めない。
grant select, insert, update, delete on table
  public.profiles,
  public.placements,
  public.placement_meetings,
  public.substitution_requests,
  public.attendances,
  public.attendance_breakdowns,
  public.correction_requests
to service_role;
