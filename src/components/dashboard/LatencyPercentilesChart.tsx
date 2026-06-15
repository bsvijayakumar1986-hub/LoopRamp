import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { type MetricsSnapshot } from "@/types/metrics";

interface LatencyPercentilesChartProps {
  data: MetricsSnapshot[];
}

export function LatencyPercentilesChart({ data }: LatencyPercentilesChartProps) {
  const chartData = data.map((point, index) => ({
    time: index,
    p50: Math.round(point.p50Ms * 10) / 10,
    p90: Math.round(point.p90Ms * 10) / 10,
    p95: Math.round(point.p95Ms * 10) / 10,
    p99: Math.round(point.p99Ms * 10) / 10,
  }));

  return (
    <div className="glass-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="section-title">Latency</h3>
        {chartData.length > 0 && (
          <span className="text-sm font-semibold tabular-nums text-foreground">
            P95: {chartData[chartData.length - 1]?.p95.toFixed(0)}ms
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
              unit="ms"
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "12px",
                fontSize: "11px",
                boxShadow: "0 8px 24px hsl(var(--foreground) / 0.08)",
              }}
              labelStyle={{ display: "none" }}
              cursor={{ stroke: "hsl(var(--muted-foreground) / 0.2)", strokeWidth: 1 }}
            />
            <Legend
              wrapperStyle={{ fontSize: "10px", paddingTop: "8px" }}
              iconType="circle"
              iconSize={6}
            />
            <Line type="monotone" dataKey="p50" stroke="#34d399" strokeWidth={1.5} dot={false} isAnimationActive={false} name="P50" />
            <Line type="monotone" dataKey="p90" stroke="#fbbf24" strokeWidth={1.5} dot={false} isAnimationActive={false} name="P90" />
            <Line type="monotone" dataKey="p95" stroke="#f97316" strokeWidth={2} dot={false} isAnimationActive={false} name="P95" />
            <Line type="monotone" dataKey="p99" stroke="#ef4444" strokeWidth={2} dot={false} isAnimationActive={false} name="P99" />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
