# ClassBase

オンライン理社講座の講師が「授業以外」に使っている時間を減らすための Web アプリです。
この講座では、学年と科目（理科・社会）ごとに分かれた1日約8コマの授業が、同じ時刻に別々の Zoom で始まります。1つの授業を講師1人が担当し、オンラインサポートが進行を手伝います。

Zoom への入室、講師配置の確認、代講の調整、勤怠の記録という4つの作業を、スマートフォンで開ける1つのアプリにまとめます。

就職活動のポートフォリオとして、自分で書いた要件定義書だけを仕様に、ゼロから作り直しました。
登場する人物・時間割・Zoom の会議情報はすべて架空です。

- **公開中のアプリ：https://classbase-teal.vercel.app** （個人番号 `1001`〈講師〉または `9001`〈職員〉、パスワード `classbase-demo`。[デモ用アカウントの一覧](#デモ用アカウント架空)）
- 要件定義書（v1.0、作成者：黒田 直輝）：[docs/requirements.pdf](docs/requirements.pdf)
- 設計書（テーブル設計・RLS・認証方式・決めたこと）：[docs/design.md](docs/design.md)

---

## 解決する課題

アルバイト講師の授業以外の作業が、いくつもの手段に分散していました（要件定義書 1.2・2.5.1）。

| # | 課題 | 以前 | ClassBase では |
|---|---|---|---|
| 1 | Zoom への入室 | 授業ごとに会議 ID とパスコードを手入力 | 担当授業の「Zoom を起動」ボタンを押すだけ |
| 2 | 講師配置の確認 | 大きな表計算ファイルから自分の担当を探す | ログイン直後に「本日の担当」が表示される |
| 3 | 代講の調整 | 職員が候補者に1人ずつ連絡 | 掲示板に募集を出し、先着1名で自動確定 |
| 4 | 勤怠の記録 | 手書きの記録簿を手作業で集計 | ボタン1回で打刻し、内訳は後日入力 |

範囲は上の4つに限り、給与計算と生徒・保護者向けの機能は作っていません（要件定義書 2.5.2・2.5.3）。

## 画面

講師の主な端末はスマートフォン、職員は PC です。スマートフォンを優先して作っています。

| ID | 画面 | URL | 利用者 |
|---|---|---|---|
| S-01 | ログイン | `/login` | 全員 |
| S-02 | ダッシュボード（本日の担当・Zoom 起動） | `/` | 全員 |
| S-03 | 講師配置 | `/placements` | 全員 |
| S-04 | 代講掲示板（欠勤の登録・立候補） | `/substitutions` | 全員 |
| S-05 | 打刻（＋当月の勤怠一覧） | `/attendance` | 全員 |
| S-06 | 勤怠内訳の登録（＋交通費） | `/attendance/[id]` | 全員 |
| S-07 | 修正申請 | `/attendance/corrections` | 全員 |
| S-08 | 配置の作成・編集 | `/admin/placements` | 職員のみ |
| S-09 | 修正申請の承認 | `/admin/corrections` | 職員のみ |

## 技術構成と選定理由

要件定義書 4.2 で定めた構成です。最大の条件は「費用をかけない」（5.1）ことで、想定規模（利用者50名前後、1日あたり数十件のデータ増加）なら Supabase と Vercel の無料枠で運用できます。

| 区分 | 採用 | 理由 |
|---|---|---|
| 言語 | TypeScript | 画面とサーバーを1つの言語で書ける。型があるので値の取り違えを実行前に見つけられる |
| フレームワーク | Next.js 16（App Router） | URL とページの対応、サーバー側の処理を標準で備えている |
| UI | React 19 | 画面を部品に分けて再利用できる |
| スタイル | Tailwind CSS 4 | クラスで書くので、要素を消せばスタイルも消え、使われない記述が残らない |
| データベース | PostgreSQL（Supabase） | 講師・授業・勤怠・代講が互いに関連するデータなので、関連を定義できる関係データベースが合う |
| 認証 | Supabase Auth | データベースと同じ基盤にあり、別途の構築がいらない |
| 公開環境 | Vercel | Next.js と組み合わせて無料で公開できる |

## データベース設計

```mermaid
erDiagram
    profiles ||--o{ placements : "担当する"
    placements ||--|| placement_meetings : "Zoom情報（分離）"
    placements ||--o{ substitution_requests : "代講募集"
    profiles ||--o{ substitution_requests : "募集する／確定する"
    profiles ||--o{ attendances : "記録する"
    attendances ||--o{ attendance_breakdowns : "内訳"
    attendances |o--o{ correction_requests : "修正対象"
    profiles ||--o{ correction_requests : "申請する／承認する"

    profiles {
        uuid id PK "auth.users.id と同じ"
        text user_number UK "個人番号"
        text name "氏名"
        enum category "teacher / online_support / staff"
        enum role "general / admin"
    }
    placements {
        uuid id PK
        date lesson_date
        time start_time
        time end_time
        text lesson_name
        uuid teacher_id FK
    }
    placement_meetings {
        uuid placement_id PK "FK"
        text join_url "Zoom 参加用 URL"
    }
    attendances {
        uuid id PK
        uuid user_id FK
        date work_date
        timestamptz clock_in
        timestamptz clock_out
        int transport_fee
    }
    attendance_breakdowns {
        uuid id PK
        uuid attendance_id FK
        timestamptz start_at
        timestamptz end_at
        enum kind "office / lesson / break"
    }
    substitution_requests {
        uuid id PK
        uuid placement_id FK
        uuid requested_by FK
        enum status "open / filled"
        uuid filled_by FK
    }
    correction_requests {
        uuid id PK
        uuid user_id FK
        uuid attendance_id FK
        date work_date
        timestamptz requested_clock_in
        timestamptz requested_clock_out
        text reason
        enum status "pending / approved / rejected"
        uuid reviewer_id FK
    }
```

テーブル定義は [supabase/migrations](supabase/migrations) にあります。

## 権限の設計

権限は画面だけでなく、**データベースの Row Level Security（RLS）で守っています**。画面のチェックを通り抜けて API を直接呼ばれても、データベースが拒否します。

| 権限 | 対象 | できること |
|---|---|---|
| 一般 | 講師・オンラインサポート | 自分の情報の閲覧・登録、講師配置の閲覧、代講への立候補（講師のみ） |
| 管理者 | 職員 | 上記に加え、講師配置の作成・編集、修正申請の承認、全員の勤怠の閲覧 |

講師・オンラインサポートに管理者権限を付けようとすると、データベースの制約が拒否します（`profiles_admin_only_staff`）。

### 特に注意した3点

**1. Zoom の会議情報は、その授業の担当者と職員しか取得できない**

PostgreSQL の RLS は「行」単位でしか制限できず、「列」だけを隠すことはできません。そこで会議情報を講師配置とは別のテーブル（`placement_meetings`）に分け、「担当者か職員なら読める」という RLS を付けました。
ボタンには URL を埋め込まず、`/zoom/[配置ID]` を経由します。サーバーがログイン中の利用者の権限で URL を取り出してリダイレクトするので、ページの HTML に会議 URL は載りません。講師配置の画面（S-03）は会議情報を一切読みません。

**2. 代講は先着1名で確定する（同時押しでも1人だけ）**

確定は関数 `claim_substitution` の中で、次の1文で行います。

```sql
update substitution_requests
   set status = 'filled', filled_by = auth.uid(), filled_at = now()
 where id = p_request_id
   and status = 'open';   -- 募集中のときだけ
```

PostgreSQL は同じ行への更新を行ロックで1つずつ処理します。後から来た更新は、先の確定を待ってから条件を評価し直すため、`status = 'open'` を満たさず0行の更新になります。確定すると Supabase Realtime で全員の画面に通知され、他の講師の掲示板から募集が消えます。

**3. 勤怠は本人が直接書き換えられない**

勤怠テーブルには、利用者による追加・変更・削除のポリシーを1つも作っていません。出勤・退勤は関数 `clock_in` / `clock_out` だけが記録し、時刻には端末ではなくサーバーの時計を使います。
打刻の修正は、本人が申請（`correction_requests`）し、職員が関数 `review_correction` で承認したときだけ反映されます。職員でも自分の申請は承認できません。

### 個人番号でのログイン

Supabase Auth はメールアドレスとパスワードでログインする仕組みです。そこで個人番号から内部用のアドレス（例：`1001@users.classbase.example`、実在しない予約ドメイン）を機械的に作ってログインに使います。利用者が目にするのは番号だけです。新規登録は無効にしてあり、アカウントは管理スクリプトだけが作ります。

## ローカルで動かす

### 必要なもの

- Node.js 24 以上
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)（ローカルの Supabase をコンテナで動かすため）

### 手順

```bash
# 1. 依存パッケージを入れる
npm install

# 2. ローカルの Supabase を起動する（初回はイメージのダウンロードで数分かかる）
npm run db:start

# 3. 接続情報を表示する
npx supabase status
```

`.env.example` をコピーして `.env.local` を作り、`supabase status` に表示された値を入れます。

| `.env.local` の項目 | `supabase status` の表示 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL（`http://127.0.0.1:54321`） |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key（`sb_publishable_…`） |
| `SUPABASE_SECRET_KEY` | Secret key（`sb_secret_…`）。シードとテストでだけ使う |

```bash
# 4. テーブルを作り、デモデータを入れる（実行した日から1週間分の講師配置ができる）
npm run db:reset
npm run seed

# 5. アプリを起動して http://localhost:3000 を開く
npm run dev
```

### デモ用アカウント（架空）

パスワードはすべて `classbase-demo` です。

| 個人番号 | 氏名（架空） | 区分 | 試せること |
|---|---|---|---|
| 9001 / 9002 | 佐倉 美里 / 高峰 健司 | 職員（管理者） | 配置の作成・編集、修正申請の承認、全員の勤怠 |
| 1001 | 青葉 遥 | 講師 | 本日の担当と Zoom 起動、過去3日分の勤怠と内訳 |
| 1002 | 石森 蓮 | 講師 | 明日の授業で代講を募集中 |
| 1003〜1008 | （架空） | 講師（毎日授業あり） | 打刻。同じ時間帯に授業があるため、代講には立候補できないことの確認 |
| 1009〜1012 | （架空） | 講師（授業なし） | 代講への立候補、打刻 |
| 2001 / 2002 | 田辺 芽依 / 中原 颯 | オンラインサポート | 打刻（代講・Zoom は対象外） |

おすすめの試し方：スマートフォン幅のブラウザで 1009 としてログインし、代講掲示板を開いたまま、別のブラウザで 1010 として同じ募集に「代講可能」を押すと、1009 の画面から募集が消えます。

## テスト

要件定義書 3.3 の受け入れ条件と 5.2 のアクセス制御を、4つの層で確かめています。

| コマンド | 内容 | 必要なもの |
|---|---|---|
| `npm test` | 単体テストと、PGlite（Node.js 内の PostgreSQL）でのマイグレーション・RLS のテスト | なし |
| `npm run test:db` | ローカルの Supabase に各利用者でログインして RLS を確認。代講の同時押し（4人同時×5回） | ローカル Supabase ＋ シード |
| `npm run test:e2e` | スマートフォン画面での操作（初回は `npx playwright install chromium`） | ローカル Supabase ＋ シード |

| 受け入れ条件 | 確かめているテスト |
|---|---|
| 3.3.1 未ログインではどの画面も使えない | `tests/e2e/auth.spec.ts`、`tests/sql`・`tests/db` の未ログインのテスト |
| 3.3.2 担当授業の Zoom を手入力なしで起動できる（担当者と職員以外には渡らない） | `tests/e2e/zoom.spec.ts`、`tests/db/zoom.test.ts` |
| 3.3.3 ログイン後、追加の操作なしに当日の担当が見える | `tests/e2e/auth.spec.ts` |
| 3.3.4 代講が確定したら、他の講師の画面から消える（先着1名） | `tests/db/substitution.test.ts`（同時押し）、`tests/e2e/substitution.spec.ts`（画面から消える） |
| 3.3.5 打刻は1回の操作、内訳は後日、本人は直接変更できない | `tests/db/attendance.test.ts`、`tests/e2e/attendance.spec.ts` |

## Vercel へのデプロイ

無料枠（Supabase Free・Vercel Hobby）で公開する手順です。

1. **Supabase のプロジェクトを作る**：[Supabase](https://supabase.com/dashboard) で新しいプロジェクトを作成（リージョンは Tokyo）。
2. **テーブルを作る**
   ```bash
   npx supabase login
   npx supabase link --project-ref <プロジェクトの Reference ID>
   npx supabase db push --remote
   ```
3. **認証の設定**：ダッシュボードの Authentication の設定で「新規登録を許可（Allow new users to sign up）」を OFF にする。
4. **デモデータを入れる**：`.env.cloud` を作り（Git には含まれない）、本番の URL・Publishable key・Secret key を書いて `npm run seed:cloud`。
5. **Vercel にデプロイ**：GitHub のリポジトリを [Vercel](https://vercel.com/new) に取り込み、環境変数に `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` の2つだけを設定する。**Secret key は Vercel に設定しない**（アプリは使わないため）。

サーバー処理を動かす地域は、[vercel.json](vercel.json) で東京（`hnd1`）に指定しています。初期設定の米国東部のままだと、東京にあるデータベースとの往復で表示が遅くなるためです。

注意点

- Supabase の無料プロジェクトは、**1週間アクセスが少ないと一時停止**します。面接などで見せる前に、ダッシュボードで稼働しているか確認し、止まっていれば再開してください。
- デモの講師配置は「シードを実行した日から1週間分」です。日がたったら `npm run seed:cloud` で作り直してください。
- デモ用アカウントのパスワードは公開しているので、誰でもデータを変更できます。おかしくなったらシードで元に戻せます。

## よく使うコマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバーを起動 |
| `npm run db:start` / `db:stop` | ローカルの Supabase を起動／停止 |
| `npm run db:reset` | DB を空にして `supabase/migrations` を最初から適用 |
| `npm run seed` | デモデータを作り直す |
| `npm run db:types` | DB の型定義（`src/lib/database.types.ts`）を再生成 |
| `npm run typecheck` / `lint` / `build` | 型チェック／Lint／本番ビルド |

## ディレクトリ構成

```
docs/            要件定義書・設計書
supabase/        Supabase の設定とマイグレーション（テーブル・RLS・関数）
scripts/         デモデータのシード
src/proxy.ts     未ログインならログイン画面へ（Next.js 16 の Proxy）
src/app/         画面（S-01〜S-09）と Zoom 起動のルート
src/components/  画面で共通の部品
src/lib/         Supabase クライアント、認証、日付、エラー表示などの共通処理
tests/           unit / sql / db / e2e のテスト
```
