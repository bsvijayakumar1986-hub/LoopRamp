import { cn } from "@/lib/utils";

interface MetricCardProps {
  label: string;
  value: string;
  status?: "default" | "success" | "warning" | "danger";
  subtitle?: string;
}

/**
 * Apple-style metric display card with large typography and subtle status coloring.
 */
export function MetricCard({ label, value, status = "default", subtitle }: MetricCardProps) {
  return (
    <div className="glass-card p-5 transition-all duration-200 hover:scale-[1.01]">
      <p className="section-title">{label}</p>
      <p
        className={cn(
          "mt-2 metric-value",
          status === "default" && "text-foreground",
          status === "success" && "text-success",
          status === "warning" && "text-warning",
          status === "danger" && "text-destructive",
        )}
      >
        {value}
      </p>
      {subtitle && (
        <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
      )}
    </div>
  );
}
