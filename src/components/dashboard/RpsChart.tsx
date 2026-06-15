import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { type MetricsSnapshot } from "@/types/metrics";

interface RpsChartProps {
  data: MetricsSnapshot[];
}

export function RpsChart({ data }: RpsChartProps) {
  const chartData = data.map((point, index) => ({
    time: index,
    rps: Math.round(point.rps * 10) / 10,
  }));

  return (
    <div className="glass-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="section-title">Throughput</h3>
        {chartData.length > 0 && (
          <span className="text-sm font-semibold tabular-nums text-foreground">
            {chartData[chartData.length - 1]?.rps.toFixed(0)} req/s
          </span>
        )}
      </div>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 4 }}>
            <XAxis dataKey="time" hide />
            <YAxis
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
              width={40}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "12px",
                fontSize: "12px",
                boxShadow: "0 8px 24px hsl(var(--foreground) / 0.08)",
              }}
              labelStyle={{ display: "none" }}
              cursor={{ stroke: "hsl(var(--primary) / 0.3)", strokeWidth: 1 }}
            />
            <Line
              type="monotone"
              dataKey="rps"
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
              name="RPS"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
