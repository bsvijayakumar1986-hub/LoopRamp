import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import { type MetricsSnapshot } from "@/types/metrics";

interface ErrorRateChartProps {
  data: MetricsSnapshot[];
  threshold?: number;
}

export function ErrorRateChart({ data, threshold = 0.01 }: ErrorRateChartProps) {
  const chartData = data.map((point, index) => ({
    time: index,
    errorRate: Math.round(point.errorRate * 10000) / 100,
  }));

  const thresholdPercent = threshold * 100;
  const currentRate = chartData.length > 0 ? (chartData[chartData.length - 1]?.errorRate ?? 0) : 0;
  const isBreaching = currentRate > thresholdPercent;

  return (
    <div className="glass-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="section-title">Error Rate</h3>
        <span
          className={`status-pill ${
            isBreaching
              ? "bg-destructive/10 text-destructive"
              : "bg-success/10 text-success"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${isBreaching ? "bg-destructive" : "bg-success"}`} />
          {currentRate.toFixed(2)}%
        </span>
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
              unit="%"
              domain={[0, "auto"]}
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
              formatter={(value: number) => [`${value.toFixed(2)}%`, "Error Rate"]}
            />
            <ReferenceLine
              y={thresholdPercent}
              stroke="hsl(var(--destructive))"
              strokeDasharray="4 4"
              strokeWidth={1}
              strokeOpacity={0.5}
            />
            <Area
              type="monotone"
              dataKey="errorRate"
              stroke={isBreaching ? "hsl(var(--destructive))" : "#f97316"}
              fill={isBreaching ? "hsl(var(--destructive))" : "#f97316"}
              fillOpacity={0.06}
              strokeWidth={1.5}
              isAnimationActive={false}
              name="Error Rate"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
