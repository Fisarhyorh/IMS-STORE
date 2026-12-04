// Shows how much stock a product has compared with its reorder level.
// The thin vertical mark is the reorder level: when the bar falls to it,
// it's time to restock, and the bar turns red.
export default function StockGauge({ stock, reorder }: { stock: number; reorder: number }) {
  const scale = Math.max(reorder * 3, 1);
  const fill = Math.min(Math.max(stock, 0) / scale, 1) * 100;
  const mark = Math.min(reorder / scale, 1) * 100;
  const low = stock <= reorder;

  return (
    <div
      className="relative h-2 w-20 bg-line"
      role="img"
      aria-label={`${stock} in stock, reorder at ${reorder}${low ? ", running low" : ""}`}
      title={`${stock} in stock, reorder at ${reorder}`}
    >
      <div className={`h-full ${low ? "bg-alert" : "bg-pine"}`} style={{ width: `${fill}%` }} />
      <span aria-hidden className="absolute -top-0.75 h-3.5 w-px bg-ink" style={{ left: `${mark}%` }} />
    </div>
  );
}
