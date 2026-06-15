import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { type MetricsSnapshot } from "@/types/metrics";

interface VUserChartProps {
  data: MetricsSnapshot[];
}

export function VUserChart({ data }: VUserChartProps) {
  const chartData = data.map((point, index) => ({
    time: index,
    vusers: point.activeVUsers,
  }));

  return (
    <div className="glass-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="section-title">Virtual Users</h3>
        {chartData.length > 0 && (
          <span className="text-sm font-semibold tabular-nums text-foreground">
            {chartData[chartData.length - 1]?.vusers}
          </span>
        )}
      </div>
      <div className="h-36">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 4 }}>
            <XAxis dataKey="time" hide />
            <YAxis
              tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
              width={35}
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
            />
            <Area
              type="stepAfter"
              dataKey="vusers"
              stroke="hsl(var(--primary))"
              fill="hsl(var(--primary))"
              fillOpacity={0.08}
              strokeWidth={1.5}
              isAnimationActive={false}
              name="VUsers"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
