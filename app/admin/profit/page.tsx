"use client";

import { useEffect, useMemo, useState } from "react";
import { naira, ui } from "@/lib/format";
import { supabaseBrowser as db } from "@/lib/supabase-browser";

type Line = {
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  created_at: string;
};

type Summary = {
  id: string;
  name: string;
  units: number;
  sales: number;
  cost: number;
  profit: number;
};

const PERIODS = [
  { key: "all", label: "All time", days: null },
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "7", label: "Last 7 days", days: 7 },
] as const;
type PeriodKey = (typeof PERIODS)[number]["key"];

const LIMIT = 5000;

const percent = (n: number) => `${(n * 100).toFixed(1)}%`;

export default function AdminProfit() {
  const [lines, setLines] = useState<Line[]>([]);
  const [period, setPeriod] = useState<PeriodKey>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await db
        .from("sold_lines")
        .select("product_id, product_name, quantity, unit_price, unit_cost, created_at")
        .order("created_at", { ascending: false })
        .limit(LIMIT);
      if (error) setError(error.message);
      setLines((data ?? []) as Line[]);
      setLoading(false);
    })();
  }, []);

  const { rows, totals } = useMemo(() => {
    const days = PERIODS.find((p) => p.key === period)?.days ?? null;
    const since = days ? Date.now() - days * 24 * 60 * 60 * 1000 : 0;

    const byProduct = new Map<string, Summary>();
    for (const l of lines) {
      if (new Date(l.created_at).getTime() < since) continue;
      const sales = l.quantity * Number(l.unit_price);
      const cost = l.quantity * Number(l.unit_cost);
      const row = byProduct.get(l.product_id) ?? {
        id: l.product_id,
        name: l.product_name || "Item",
        units: 0,
        sales: 0,
        cost: 0,
        profit: 0,
      };
      row.units += l.quantity;
      row.sales += sales;
      row.cost += cost;
      row.profit += sales - cost;
      byProduct.set(l.product_id, row);
    }

    const rows = [...byProduct.values()].sort((a, b) => b.profit - a.profit);
    const totals = rows.reduce(
      (t, r) => ({
        units: t.units + r.units,
        sales: t.sales + r.sales,
        cost: t.cost + r.cost,
        profit: t.profit + r.profit,
      }),
      { units: 0, sales: 0, cost: 0, profit: 0 }
    );
    return { rows, totals };
  }, [lines, period]);

  const margin = totals.sales > 0 ? totals.profit / totals.sales : 0;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">Profit</h1>

      {error && <p className={ui.errorBox}>We couldn&apos;t load the sales. {error}</p>}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Time period">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            onClick={() => setPeriod(p.key)}
            aria-pressed={period === p.key}
            className={`rounded-[3px] border px-3 py-1.5 text-sm ${
              period === p.key ? "border-pine bg-pine font-semibold text-white" : "border-line bg-surface hover:border-ink"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted">Working out the profit...</p>
      ) : (
        <>
          <section>
            <h2 className="font-display text-xl font-bold">Overall</h2>
            <p className="mb-2 text-sm text-muted">
              Profit is what customers paid, minus what the items cost you. Only paid, shipped and delivered orders
              count. Cancelled and unpaid orders are left out.
            </p>
            <dl className="max-w-xl border-t-2 border-ink">
              <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
                <dt>Sales</dt>
                <dd className="font-semibold">{naira.format(totals.sales)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
                <dt>Cost of the items sold</dt>
                <dd className="font-semibold">{naira.format(totals.cost)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b-2 border-ink py-2.5">
                <dt className="font-display text-lg font-bold">Profit</dt>
                <dd
                  className={`font-display text-2xl font-extrabold ${totals.profit < 0 ? "text-alert" : "text-pine-deep"}`}
                >
                  {naira.format(totals.profit)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
                <dt>Profit margin</dt>
                <dd className="font-semibold">{totals.sales > 0 ? percent(margin) : "None yet"}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
                <dt>Units sold</dt>
                <dd className="font-semibold">{totals.units}</dd>
              </div>
            </dl>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold">Profit per item</h2>
            <p className="mb-2 text-sm text-muted">Biggest profit first. Cost is each item&apos;s cost price at the time of sale.</p>

            {rows.length === 0 ? (
              <p className="border border-dashed border-[#b9c3b8] bg-surface p-8 text-center text-sm">
                No sales in this period yet. Profit appears here once an order is paid.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="ledger min-w-2xl">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="num">Units sold</th>
                      <th className="num">Sales</th>
                      <th className="num">Cost</th>
                      <th className="num">Profit</th>
                      <th className="num">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td>{r.name}</td>
                        <td className="num">{r.units}</td>
                        <td className="num">{naira.format(r.sales)}</td>
                        <td className="num">{naira.format(r.cost)}</td>
                        <td className={`num font-semibold ${r.profit < 0 ? "text-alert" : ""}`}>
                          {naira.format(r.profit)}
                        </td>
                        <td className="num">{r.sales > 0 ? percent(r.profit / r.sales) : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {lines.length >= LIMIT && (
              <p className="mt-3 text-sm text-muted">
                This page reads the latest {LIMIT.toLocaleString()} sale lines, so older sales may be missing.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
