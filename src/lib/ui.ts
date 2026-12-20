// 画面で繰り返し使う Tailwind のクラスをまとめたもの。
// 見た目をそろえ、変更するときに1か所で済むようにする。

export const ui = {
  page: "mx-auto max-w-3xl px-4 py-6 space-y-6",
  pageWide: "mx-auto max-w-5xl px-4 py-6 space-y-6",
  h1: "text-2xl font-bold",
  card: "rounded-xl border border-slate-200 bg-white p-4",
  label: "block text-sm font-medium text-slate-700",
  input:
    "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/30",
  btnPrimary:
    "inline-flex items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-800 disabled:opacity-60",
  btnSecondary:
    "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60",
  btnDanger:
    "inline-flex items-center justify-center rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60",
  muted: "text-sm text-slate-500",
  badge: "inline-block rounded-full px-2 py-0.5 text-xs font-medium",
} as const;
