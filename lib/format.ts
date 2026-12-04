export const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

export const shortId = (id: string) => id.slice(0, 8).toUpperCase();

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

// Shared class strings so buttons, fields and messages look the same everywhere.
export const ui = {
  btn: "inline-flex items-center justify-center gap-2 rounded-[3px] border border-transparent bg-pine px-4 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-pine-deep disabled:cursor-not-allowed disabled:opacity-55",
  btnQuiet:
    "inline-flex items-center justify-center gap-2 rounded-[3px] border border-line bg-surface px-4 py-2.5 text-[15px] font-semibold text-ink transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-55",
  btnDanger:
    "inline-flex items-center justify-center gap-2 rounded-[3px] border border-[#e3b3a9] bg-surface px-4 py-2.5 text-[15px] font-semibold text-alert transition-colors hover:bg-alert-tint disabled:cursor-not-allowed disabled:opacity-55",
  field:
    "w-full rounded-[3px] border border-[#b9c3b8] bg-surface px-3 py-2 outline-none focus:border-pine focus:ring-2 focus:ring-pine/30",
  label: "mb-1 block text-sm font-semibold",
  errorBox: "rounded-[3px] border border-[#e3b3a9] bg-alert-tint px-3 py-2 text-sm text-[#7a2214]",
  okBox: "rounded-[3px] border border-[#a9cdbb] bg-pine-tint px-3 py-2 text-sm text-pine-deep",
  warnBox: "rounded-[3px] border border-[#e0bc2e] bg-tag-tint px-3 py-2 text-sm text-ink",
} as const;
