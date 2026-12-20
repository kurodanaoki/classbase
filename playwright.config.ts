// Playwright（ブラウザを自動操作する E2E テスト）の設定。
// 講師の主な端末はスマートフォンなので、スマートフォンの画面サイズで実行する（要件 4.1・5.3）。
import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  // 同じデモデータを使うので1つずつ実行する
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
    },
  ],
  // Next.js 公式の推奨どおり、本番ビルドに対してテストする
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: baseURL,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
  },
});
