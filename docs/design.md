# ClassBase 設計書（フェーズ0）

- 状態：**確定（2026-12-20 合意）**。「10. 確認したいこと」は推奨案で合意済み。
- 仕様の出典：ClassBase 要件定義書 v1.0（以下「要件」）。章番号は要件の章番号を指す。
- 方針：要件 3.1 の機能と 3.4 の画面（S-01〜S-09）をすべて作り、書かれていない機能は追加しない（2.5.3）。

---

## 1. 設計の基本方針

| 方針 | 内容 | 根拠 |
|---|---|---|
| 守るのはデータベース | 権限チェックは画面だけでなく、PostgreSQL の Row Level Security（RLS）で必ず行う。画面側のチェックは「使いやすさ」のため、RLS は「安全」のため | 5.2 |
| 勤怠への書き込みは関数経由のみ | 勤怠テーブルには利用者の INSERT / UPDATE を一切許可せず、決められた操作（出勤・退勤・承認）をする関数だけが書き込める | 3.3.5, 5.2 |
| 代講の確定は1つの SQL で | 「募集中なら確定にする」を条件付き UPDATE 1文で行い、同時押しでも1人しか成功しない | 3.3.4 |
| Zoom 情報は別テーブル | 列単位の RLS は無いため、会議情報を講師配置とは別のテーブルに分け、担当者と職員だけが読める RLS を付ける | 3.3.2, 5.2 |
| 「今日」は日本時間 | 日付の判定は `Asia/Tokyo` で行う（Vercel / Supabase のサーバーは UTC で動くため） | 3.3.3 |
| 費用ゼロ | Supabase Free / Vercel Hobby の範囲で動く構成にする。有料機能は使わない | 5.1 |

---

## 2. テーブル設計

要件 3.5「扱う情報」の6つに、Zoom 会議情報を分離した1つを加えた7テーブル。

| 要件の情報 | テーブル名 | 説明 |
|---|---|---|
| 利用者 | `profiles` | Supabase Auth のユーザー（`auth.users`）と1対1。番号・氏名・区分・権限 |
| 講師配置 | `placements` | 日付・時間・授業名・担当講師 |
| 講師配置の Zoom 会議情報 | `placement_meetings` | 参加用 URL。担当者と職員だけが読める |
| 勤怠 | `attendances` | 利用者×勤務日で1件。出勤・退勤時刻、交通費 |
| 勤怠の内訳 | `attendance_breakdowns` | 時間帯と区分（事務／授業／休憩） |
| 代講募集 | `substitution_requests` | 対象の配置、状態（募集中／確定）、確定者 |
| 修正申請 | `correction_requests` | 対象の勤怠、申請内容、状態（申請中／承認／却下）、承認者 |

### 2.1 ER 図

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
        text user_number UK "個人番号（ログインに使う）"
        text name "氏名"
        enum category "teacher / online_support / staff"
        enum role "general / admin"
    }
    placements {
        uuid id PK
        date lesson_date "日付"
        time start_time "開始"
        time end_time "終了"
        text lesson_name "授業名（例：中2 理科）"
        uuid teacher_id FK "担当講師"
    }
    placement_meetings {
        uuid placement_id PK "FK → placements"
        text join_url "Zoom 参加用 URL（ダミー）"
    }
    attendances {
        uuid id PK
        uuid user_id FK
        date work_date "勤務日"
        timestamptz clock_in "出勤時刻"
        timestamptz clock_out "退勤時刻（null=勤務中）"
        int transport_fee "交通費（円, null=未登録）"
    }
    attendance_breakdowns {
        uuid id PK
        uuid attendance_id FK
        timestamptz start_at "時間帯の開始"
        timestamptz end_at "時間帯の終了"
        enum kind "office / lesson / break"
    }
    substitution_requests {
        uuid id PK
        uuid placement_id FK
        uuid requested_by FK "欠勤した講師"
        enum status "open / filled"
        uuid filled_by FK "確定した講師"
        timestamptz filled_at
    }
    correction_requests {
        uuid id PK
        uuid user_id FK "申請者"
        uuid attendance_id FK "対象の勤怠（漏れの場合 null）"
        date work_date "対象の勤務日"
        timestamptz requested_clock_in "訂正後の出勤"
        timestamptz requested_clock_out "訂正後の退勤"
        text reason "理由"
        enum status "pending / approved / rejected"
        uuid reviewer_id FK "承認者"
        timestamptz reviewed_at
    }
```

### 2.2 主な制約（データベースで保証すること）

| 対象 | 制約 | 目的 |
|---|---|---|
| `profiles` | `CHECK (role = 'general' OR category = 'staff')` | アルバイトに管理者権限を付与できない（3.2.2） |
| `placements` | 担当者は区分が講師であること（トリガーで確認） | オンラインサポートは授業を担当しない（1.3） |
| `placements` | `end_time > start_time` | 時間の取り違え防止 |
| `placements` | 同じ講師の授業は時間帯が重ならない（排他制約 `placements_teacher_no_overlap`） | 8コマが同じ時刻に始まるため、1人が2つの授業を担当することを防ぐ |
| `attendances` | `UNIQUE (user_id, work_date)`、`clock_out > clock_in` | 1日1件、時刻の前後関係 |
| `attendance_breakdowns` | 同じ勤怠の中で時間帯が重ならない（`btree_gist` の排他制約） | 内訳の二重登録防止 |
| `substitution_requests` | 同じ配置に「募集中」は1件まで（部分ユニークインデックス） | 二重掲示の防止 |
| `substitution_requests` | `status = 'filled'` なら `filled_by` 必須 | 状態と確定者の整合 |
| `correction_requests` | 承認・却下済みなら `reviewer_id` 必須 | 承認者の記録 |

**テーブル設計で判断したこと**

- **授業マスタを作らない**：授業名と時間を配置に直接持たせる。マスタを作ると、それを管理する画面（3.4 に無い）が必要になるため。
- **Zoom 情報は参加用 URL のみ保持**：起動は URL を開く方式。会議 ID・パスコードを別に持つと、画面に出してしまう余地が増える。

---

## 3. アクセス制御（RLS）の方針

### 3.1 基本ルール

1. 全テーブルで RLS を有効にする。ポリシーが無い操作は**すべて拒否**される（Supabase の既定動作）。
2. 未ログイン（`anon` ロール）にはどのテーブルのポリシーも付けない → 5.2「ログインしていない状態では、いずれの情報も参照できない」。
3. 「職員かどうか」は `is_admin()` 関数で判定する。中身は `profiles.role = 'admin'` の確認。RLS のたびに `profiles` を読むので、`security definer` + `stable` にして、`profiles` 自身の RLS と循環しないようにする。
4. ポリシー内では `auth.uid()` を `(select auth.uid())` と書く（行ごとに再計算されず速い。Supabase 推奨の書き方）。

### 3.2 テーブル×操作ごとの許可

○＝許可、×＝拒否（ポリシー無し）、関数＝専用関数の中でのみ書き込み

| テーブル | 閲覧（SELECT） | 追加 | 変更 | 削除 |
|---|---|---|---|---|
| `profiles` | ログイン者全員（配置表に氏名を出すため） | ×（管理スクリプトのみ） | × | × |
| `placements` | ログイン者全員（3.3.3「全体の配置も閲覧できる」） | 職員 | 職員 ／ 関数（代講確定） | 職員 |
| `placement_meetings` | **その配置の担当者、または職員** | 職員 | 職員 | 職員 |
| `attendances` | **本人、または職員** | 関数（出勤） | 関数（退勤・承認・交通費※） | × |
| `attendance_breakdowns` | 本人、または職員 | 本人※ | 本人※ | 本人※ |
| `substitution_requests` | ログイン者全員 | その配置の担当講師本人 | 関数（代講確定） | × |
| `correction_requests` | 本人、または職員 | 本人（状態は申請中のみ） | 関数（承認・却下＝職員） | × |

※ Q1 の合意により、交通費と内訳は本人が登録・変更できる。保護対象は出勤・退勤時刻（修正申請＋承認でのみ変更）。

### 3.3 専用関数（`security definer`）

RLS では表しにくい「手順のある書き込み」は関数にまとめ、画面からは `supabase.rpc('関数名')` で呼ぶ。関数は全て `set search_path = ''` を付け、`anon` からの実行権限を外す。

| 関数 | 誰が | 内容 |
|---|---|---|
| `clock_in()` | 本人 | 今日（日本時間）の勤怠を作成。出勤時刻はサーバーの `now()`（端末の時計は使わない）。既にあればエラー |
| `clock_out()` | 本人 | 今日の勤怠の `clock_out` が空のときだけ `now()` を入れる。上書き不可 |
| `set_transport_fee(attendance_id, fee)` | 本人 | 交通費の登録・変更（出勤・退勤時刻には触れない） |
| `claim_substitution(request_id)` | 講師 | 代講の確定（下記） |
| `review_correction(request_id, approve)` | 職員 | 承認なら勤怠を作成／更新し、申請を `approved` に。却下なら `rejected` に |

### 3.4 代講の先着1名（同時押し対策）

```sql
-- 「まだ募集中なら、自分で確定する」を1文で行う
update substitution_requests
   set status = 'filled', filled_by = auth.uid(), filled_at = now()
 where id = p_request_id
   and status = 'open'          -- ← この条件が肝
   and requested_by <> auth.uid()
returning placement_id;
```

- PostgreSQL は同じ行への UPDATE を行ロックで順番に処理する。2人目の UPDATE は1人目の確定を待ってから条件を再評価し、`status = 'open'` を満たさないため **0行更新** になる。
- 0行なら「他の講師が先に確定しました」を返す。1行なら同じトランザクション内で `placements.teacher_id` を自分に書き換える。
- 書き換えたときに、同じ時間帯に自分の授業があると排他制約に当たる。関数は「同じ時間帯に、別の授業を担当しています」と断り、確定もまとめて取り消される。募集は「募集中」のまま残るので、手の空いている講師が立候補できる。
- 担当者が変わるので、Zoom 情報の閲覧権限（`placement_meetings` の RLS）も自動的に新しい担当者に移る。
- 掲示板は Supabase Realtime で変更を受け取り、確定した募集を他の講師の画面から即座に消す（再読み込み不要）。

### 3.5 Zoom 会議情報の守り方

- `placement_meetings` は「担当者 or 職員」しか SELECT できない（DB で守る）。
- S-03 講師配置の画面は `placement_meetings` を一切読まない（同じ画面に並べない）。
- S-02 ダッシュボードの「Zoom を起動」ボタンは URL そのものを持たず、`/zoom/[配置ID]` へのリンクにする。このルートがサーバー側でログイン者の権限で URL を取得し、Zoom の URL へリダイレクトする。→ ページの HTML に会議 URL が載らない。

---

## 4. 認証（個人番号＋パスワード）

Supabase Auth はメールアドレス（または電話番号）とパスワードの組でログインする仕組み。そこで**個人番号から機械的に作った内部用メールアドレス**を使う。

```
画面で入力：  個人番号 1001 ＋ パスワード
内部で変換：  1001@users.classbase.example ＋ パスワード → signInWithPassword
```

- 利用者は番号しか目にしない。メールは送信しない（パスワード再発行機能は要件に無いので作らない）。
- `profiles.user_number` に番号を保存し、画面表示や検索はこちらを使う。
- アカウントは職員側が作る（6章「アカウントを作成する」）。作成は `service_role` キーを使う管理スクリプト（シードと同じ仕組み）で行い、**Supabase の「新規登録を許可」は OFF** にする。これで公開キー（anon key）を使って誰かが勝手に登録することを防ぐ。
- ログイン状態の確認は Next.js の `proxy.ts`（Next.js 16 で `middleware.ts` から改名）と `@supabase/ssr` で行い、未ログインなら `/login` へリダイレクトする（3.3.1）。
- 内部用ドメインには実在しない予約ドメイン（`.example`）を使う。Supabase がこの形式を受け付けるかはフェーズ1で実際に確認し、問題があれば別の予約ドメインに変える。

---

## 5. 画面とURL

スマートフォン優先で作る（講師の主な端末）。S-08 / S-09 は PC での利用を想定し、横幅が広い場合に表で表示する。

| 画面ID | 画面名 | URL | 利用者 |
|---|---|---|---|
| S-01 | ログイン | `/login` | 全員 |
| S-02 | ダッシュボード | `/`（ログイン直後の画面） | 全員 |
| S-03 | 講師配置 | `/placements?date=YYYY-MM-DD` | 全員 |
| S-04 | 代講掲示板 | `/substitutions` | 全員 |
| S-05 | 打刻 | `/attendance` | 全員 |
| S-06 | 勤怠内訳の登録 | `/attendance/[id]` | 全員 |
| S-07 | 修正申請 | `/attendance/corrections` | 全員 |
| S-08 | 配置の作成・編集 | `/admin/placements`、`/admin/placements/[id]` | 職員のみ |
| S-09 | 修正申請の承認 | `/admin/corrections` | 職員のみ |
| ― | Zoom 起動（画面なし） | `/zoom/[placementId]` | 担当者・職員 |
| ― | 使えなくなったログイン情報の片付け（画面なし） | `/session-reset` | 利用者の登録が消えた人 |

- S-02 は「今日の自分の担当」＋「Zoom を起動」ボタン＋打刻への導線。ログイン直後に追加操作なしで表示（3.3.3 の受け入れ条件）。
- 欠勤の登録（代講募集の掲示）は S-04 で行う。欠勤は前日以前に分かることが多く、今日の担当しか出ない S-02 では足りないため、S-04 に「自分の今後の担当（14日先まで）」と「欠勤を登録」ボタンを置く（実装時に変更）。
- S-07 は `/attendance/corrections`。申請フォームと自分の申請の状況（申請中／承認／却下）を同じ画面に置く。
- S-08 は一覧（`/admin/placements`）と1件の編集（`/admin/placements/[id]`）に分ける。一覧には Zoom の URL を並べず「設定済み／未設定」だけを示し、URL の確認・変更は1件ずつの編集画面で行う（3.3.2「講師配置と同じ画面に一覧表示しない」）。
- `/admin/*` は画面側でも職員以外を弾くが、本当の守りは RLS。

---

## 6. ディレクトリ構成

```
classbase/
├─ docs/
│  └─ design.md                 … この設計書
├─ supabase/
│  ├─ config.toml               … Supabase CLI の設定
│  └─ migrations/               … テーブル・RLS・関数の SQL（番号順に適用）
├─ scripts/
│  ├─ demo-data.ts              … デモ用の利用者・時間割（架空）
│  └─ seed.ts                   … デモ用アカウントと1週間分の配置を作成
├─ src/
│  ├─ proxy.ts                  … 未ログインなら /login へ
│  ├─ app/
│  │  ├─ login/                 … S-01
│  │  ├─ (app)/                 … ログイン後の画面（共通のヘッダー・メニュー）
│  │  │  ├─ page.tsx            … S-02
│  │  │  ├─ placements/         … S-03
│  │  │  ├─ substitutions/      … S-04
│  │  │  ├─ attendance/         … S-05, S-06, S-07
│  │  │  └─ admin/              … S-08, S-09
│  │  └─ zoom/[placementId]/route.ts … Zoom 起動（リダイレクト）
│  ├─ components/               … 画面で使い回す部品
│  └─ lib/
│     ├─ supabase/              … ブラウザ用・サーバー用のクライアント作成
│     ├─ auth.ts                … 個人番号 ⇔ 内部メールの変換、ログイン者の取得
│     ├─ date.ts                … 日本時間の「今日」など
│     └─ database.types.ts      … Supabase CLI で生成する型
├─ tests/
│  ├─ unit/                     … 小さな関数のテスト（Vitest）
│  ├─ sql/                      … PGlite で RLS・関数を検証（Vitest, Docker 不要）
│  ├─ db/                       … ローカル Supabase で RLS・同時押しを検証（Vitest）
│  └─ e2e/                      … 画面操作のテスト（Playwright, スマホ幅）
├─ .env.example                 … 必要な環境変数の見本（値は空）
└─ README.md
```

---

## 7. テスト方針

要件 5.4「3.3 の受け入れ条件をテスト項目の基礎とする」に従い、受け入れ条件ごとにテストを用意する。

| 受け入れ条件（要件） | テスト | 種類 |
|---|---|---|
| 3.3.1 未ログインではどの画面も使えない | 未ログインで各URL → `/login` へ。`anon` で全テーブルが0件 | E2E ＋ DB |
| 3.3.2 担当授業の Zoom を手入力なしで起動 | 担当者はボタンで Zoom URL へ遷移。**担当外の講師は `placement_meetings` を読めない／`/zoom/[id]` が拒否**。S-03 の HTML に URL が含まれない | E2E ＋ DB |
| 3.3.3 ログイン後、追加操作なしで当日の担当が見える | スマホ幅でログイン → ダッシュボードに当日の担当が表示 | E2E |
| 3.3.4 確定したら他の講師の画面から消える | **2人が同時に `claim_substitution` → 成功は1人だけ**、配置の担当者が勝者に変わる。他の講師の掲示板から消える | DB ＋ E2E |
| 3.3.5 打刻は1回の操作、後から内訳登録、本人は直接変更できない | ボタン1回で出勤記録。内訳を後日登録。**本人が `attendances` を UPDATE/DELETE → 拒否**。修正申請 → 職員承認で反映 | DB ＋ E2E |
| 5.2 他人の勤怠は見えない | 講師Aで講師Bの勤怠を SELECT → 0件。職員は全員分見える | DB |
| 3.2.2 アルバイトに管理者権限なし | `role='admin'` かつ講師区分の行は作れない。講師は配置を作成・編集できない | DB |

テストは4層に分ける。

| 層 | 場所 | 何を確かめるか | 必要なもの |
|---|---|---|---|
| unit | `tests/unit` | 日付（日本時間）・個人番号の変換 | なし |
| sql | `tests/sql` | マイグレーションをそのまま PGlite（Node.js 内の PostgreSQL）に適用し、RLS・制約・関数を利用者ごとに確認 | なし（Docker 不要） |
| db | `tests/db` | 本物の Supabase に各利用者でログインして RLS を確認。代講の**同時押し**（4人同時×5回） | ローカル Supabase（Docker） |
| e2e | `tests/e2e` | スマートフォン画面で受け入れ条件（ログイン直後の担当表示、Zoom、代講の即時非表示、打刻） | ローカル Supabase ＋ Playwright |

- sql 層は Supabase の `auth.uid()` や `anon` / `authenticated` ロールを最小限の代役で再現する。行ロックによる同時実行は PGlite（1接続）では再現できないため、同時押しは db 層で確かめる。
- db 層は、実際に各利用者でログインした Supabase クライアントを使う（RLS を本番と同じ条件で通す）。
- db / e2e 層は Docker 上のローカル Supabase（Supabase CLI の `supabase start`）に対して実行する（Q7）。本番データには触れない。

---

## 8. シードデータ（すべて架空）

- 職員 2名、講師 12名、オンラインサポート 2名（計16名）。氏名・時間割・Zoom 情報はすべて架空。
- 講師配置：**シードを実行した日から1週間分**、1日8コマ（小6〜中3 の4学年×理科・社会）で、すべて 19:00〜20:00。いつ試しても「今日の担当」が表示されるように、日付は実行日基準で作る。1001〜1008 の8名が毎日1コマずつ担当し、1009〜1012 は授業がない（代講に立候補できる講師）。
- Zoom URL はダミー（Q6）：`https://example.com/zoom/j/9000000001` 〜 `…0008`（1日8部屋）。
- 代講募集（明日の 1002 の授業）、勤怠（1001 の過去3日分。内訳は登録済み・途中・未登録）、修正申請（1001 の誤り、1003 の漏れ）の見本。
- デモ用アカウントの番号とパスワードは README に記載（デモ専用のため）。

---

## 9. 作業計画

| フェーズ | 内容 | 主な成果物 |
|---|---|---|
| 1 | Next.js プロジェクト作成、ローカル Supabase 接続、`profiles` テーブルと RLS、ログイン／ログアウト、未ログイン時の誘導、空のダッシュボード、シード（利用者のみ） | 起動手順、S-01、S-02（空） |

テーブルは、それを使うフェーズでマイグレーションとして追加する（1フェーズ＝1つ以上のマイグレーション）。差分が小さくなり、各フェーズで何が増えたかを説明しやすくするため。
| 2 | 講師配置：S-02 本日の担当、S-03 講師配置、S-08 配置の作成・編集、シードに1週間分の配置 | 配置の RLS テスト |
| 3 | Zoom 起動：`placement_meetings`、`/zoom/[id]` リダイレクト | Zoom 情報の RLS テスト |
| 4 | 代講：S-04、欠勤登録、`claim_substitution`、Realtime | 同時押しテスト |
| 5 | 勤怠：S-05 打刻、S-06 内訳、S-07 修正申請、S-09 承認、交通費 | 勤怠の RLS テスト |
| 6 | 仕上げ：E2E テスト、README、Vercel デプロイ | 公開 URL |

各フェーズの終わりで止まり、動作確認の手順を示して確認を待つ（2026-12-20 の指示により、フェーズ2以降は Docker・アカウントが不要な範囲でまとめて実装）。

## 9.1 実装時に決めたこと（要件に書かれていない細部）

| 項目 | 決めたこと | 理由 |
|---|---|---|
| 退勤 | 「退勤していない直近の勤怠（24時間以内）」に記録する | 日付をまたぐ勤務でも退勤できるように |
| 代講の立候補 | 今日以降の授業に限る。同じ時間帯に担当がある講師は立候補できない（2026-12-23 に変更。以前は確認していなかった） | 8コマが同じ時刻に始まるので、確認しないと1人が同時に2つの授業を担当できてしまう |
| 担当者の直接変更 | 職員が S-08 で担当者を変えたら、その授業の募集中の代講は取り下げる（トリガー） | 担当者が変わった後の募集が残ると矛盾するため |
| 修正申請の承認 | 職員は自分の申請を承認できない（別の職員が処理） | 「本人による直接の変更を認めない」を職員にも当てはめる |
| 内訳の時間 | 分単位で入力。出勤時刻の秒は切り捨てて範囲を判定 | 16:45:30 の出勤でも 16:45 から登録できるように |
| ログイン中に登録が消えた場合 | 古いログイン情報（Cookie）を消して `/login` へ送る（`/session-reset`） | 証明書だけが有効なまま残り、`/login` と `/` を行き来し続ける不具合があったため |
| 承認で時刻が変わった場合の内訳 | そのまま残す（自動で消さない） | 利用者の入力を黙って消さないため。範囲外になった内訳は本人が直す |

---

## 10. 確認したこと（合意済み）

要件から一意に決められなかった点。すべて推奨案で合意（2026-12-20）。Q8 の作成者欄の扱いはフェーズ6（README 作成時）に決める。

| # | 論点 | 決定 | 理由 |
|---|---|---|---|
| Q1 | 交通費と内訳を、本人が登録後に変更できるか（5.2「勤怠記録の変更は職員の承認を経る」の範囲） | 保護するのは**出勤・退勤時刻のみ**（修正申請は「打刻の訂正」と定義されているため）。内訳と交通費は本人が登録・変更できる | 3.3.5 の修正申請の対象が「打刻の誤り・漏れ」に限られている |
| Q2 | 欠勤（代講募集）を登録できるのは誰か | **その授業の担当講師本人のみ**。職員が代わりに担当を変えたい場合は S-08 で直接編集する | 2.1.4 の流れで登録者が「講師（欠勤者）」 |
| Q3 | オンラインサポートは代講に立候補できるか／講師配置の担当者になるか | **どちらも不可**。掲示板は閲覧のみ | 1.3「授業は担当しない」 |
| Q4 | 「勤怠の閲覧（職員は全員分）」をどの画面に置くか（3.4 に専用画面が無い） | **S-05 打刻画面の下に当月の勤怠一覧**。職員は利用者を選んで他人の分も閲覧（閲覧のみ） | 画面を増やさずに 3.1 の機能を満たす |
| Q5 | 1日に複数回の出勤・退勤はあるか | **1日1回**（勤怠は利用者×勤務日で1件） | 3.5 の勤怠が「勤務日」単位 |
| Q6 | ダミーの Zoom URL の形式 | `https://example.com/zoom/j/...` のような**予約ドメイン**を使う | `zoom.us/j/適当な番号` は実在の会議に当たる可能性がある |
| Q7 | テスト用データベースの置き場所 | **Docker Desktop を入れて、ローカルの Supabase でテスト**（本番データを汚さない、無料） | 現在この PC に Docker は未導入。入れない場合は Supabase 無料枠の2つ目のプロジェクトをテスト専用にする |
| Q8 | README からリンクする要件定義書をどう置くか | PDF を `docs/` に置く。ただし**作成者欄の氏名**を残すか伏せるかを決めてほしい | 公開リポジトリになるため |

### 補足：無料枠の注意点

- Supabase の無料プロジェクトは、**1週間アクセスが少ないと一時停止**される（再開は管理画面から無料で可能）。面接前にはダッシュボードで稼働を確認する必要がある。これは README にも書く。
