const STYLES: Record<string, string> = {
  pending: "bg-tag/50 text-ink",
  paid: "bg-pine/15 text-pine-deep",
  confirmed: "bg-pine/15 text-pine-deep",
  shipped: "bg-[#dce6f2] text-[#27415f]",
  delivered: "bg-pine text-white",
  cancelled: "bg-line text-muted",
};

const LABELS: Record<string, string> = {
  pending: "Awaiting payment",
  paid: "Paid",
  confirmed: "Confirmed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export default function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-semibold ${
        STYLES[status] ?? "bg-line text-muted"
      }`}
    >
      {LABELS[status] ?? status}
    </span>
  );
}
