# ClassBase

塾のオンライン講座で、講師が授業以外に使う時間（Zoom への入室、講師配置の確認、代講の調整、勤怠の記録）を減らすための Web アプリです。
就職活動のポートフォリオとして、自作の要件定義書をもとにゼロから再実装しています。

> 作成中（フェーズ1：動く最小構成）。完成版の README はフェーズ6で書きます。
> 設計は [docs/design.md](docs/design.md) を参照してください。データはすべて架空です。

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

# 3. 表示された接続情報を確認する
npx supabase status
```

`.env.example` をコピーして `.env.local` を作り、`supabase status` に表示された値を入れます。

| `.env.local` の項目 | `supabase status` の表示 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL（`http://127.0.0.1:54321`） |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key（`sb_publishable_…`） |
| `SUPABASE_SECRET_KEY` | Secret key（`sb_secret_…`） |

```bash
# 4. テーブルを作り直し、デモ用アカウントを登録する
npm run db:reset
npm run seed

# 5. アプリを起動して http://localhost:3000 を開く
npm run dev
```

### デモ用アカウント（架空）

パスワードはすべて `classbase-demo` です。

| 個人番号 | 区分 | 権限 |
|---|---|---|
| 9001, 9002 | 職員 | 管理者 |
| 1001〜1008 | 講師 | 一般 |
| 2001, 2002 | オンラインサポート | 一般 |

## よく使うコマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバーを起動 |
| `npm run db:start` / `db:stop` | ローカルの Supabase を起動／停止 |
| `npm run db:reset` | DB を空にして `supabase/migrations` を最初から適用 |
| `npm run seed` | デモ用データを作り直す |
| `npm run db:types` | DB の型定義（`src/lib/database.types.ts`）を再生成 |
| `npm run typecheck` / `lint` / `build` | 型チェック／Lint／本番ビルド |
