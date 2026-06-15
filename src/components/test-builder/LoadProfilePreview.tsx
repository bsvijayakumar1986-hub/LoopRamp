import { AreaChart, Area, ResponsiveContainer, YAxis } from "recharts";
import { type LoadProfile } from "@/types/testPlan";

interface LoadProfilePreviewProps {
  profile: LoadProfile;
}

/**
 * Visual sparkline preview of the load profile.
 * Shows the VUser curve over time based on the configured stages.
 */
export function LoadProfilePreview({ profile }: LoadProfilePreviewProps) {
  const chartData = generateProfileCurve(profile);

  if (chartData.length === 0) {
    return null;
  }

  const maxVUsers = Math.max(...chartData.map((d) => d.vusers));

  return (
    <div className="mt-3 rounded-md bg-background p-2">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-muted-foreground">Load Profile Preview</span>
        <span className="text-xs text-muted-foreground">Peak: {maxVUsers} VUsers</span>
      </div>
      <div className="h-16">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
            <YAxis hide domain={[0, "dataMax"]} />
            <Area
              type="linear"
              dataKey="vusers"
              stroke="hsl(var(--primary))"
              fill="hsl(var(--primary))"
              fillOpacity={0.2}
              strokeWidth={1.5}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * Generate data points for the load profile curve.
 * Interpolates between stages to create a smooth visualization.
 */
function generateProfileCurve(profile: LoadProfile): Array<{ time: number; vusers: number }> {
  const points: Array<{ time: number; vusers: number }> = [];
  let currentTime = 0;
  let currentVUsers = 0;

  // Start at 0
  points.push({ time: 0, vusers: 0 });

  for (const stage of profile.stages) {
    const durationSec = parseDurationToSeconds(stage.duration);
    if (durationSec <= 0) continue;

    const targetVUsers = stage.target;

    // For ramp profiles, add intermediate points
    if (profile.type === "ramp_up" || profile.type === "custom") {
      // Linear interpolation — add a point at start and end of stage
      points.push({ time: currentTime, vusers: currentVUsers });
      currentTime += durationSec;
      currentVUsers = targetVUsers;
      points.push({ time: currentTime, vusers: currentVUsers });
    } else if (profile.type === "step_up") {
      // Step function — instant jump
      points.push({ time: currentTime, vusers: currentVUsers });
      currentVUsers = targetVUsers;
      points.push({ time: currentTime + 1, vusers: currentVUsers });
      currentTime += durationSec;
      points.push({ time: currentTime, vusers: currentVUsers });
    } else if (profile.type === "spike") {
      // Spike — sharp up then down
      points.push({ time: currentTime, vusers: currentVUsers });
      const midTime = currentTime + durationSec / 2;
      points.push({ time: midTime, vusers: targetVUsers });
      currentTime += durationSec;
      currentVUsers = targetVUsers;
      points.push({ time: currentTime, vusers: currentVUsers });
    } else {
      // Constant
      points.push({ time: currentTime, vusers: targetVUsers });
      currentTime += durationSec;
      currentVUsers = targetVUsers;
      points.push({ time: currentTime, vusers: currentVUsers });
    }
  }

  return points;
}

function parseDurationToSeconds(duration: string): number {
  const match = duration.match(/^(\d+)(ms|s|m|h)$/);
  if (!match) return 0;

  const value = parseInt(match[1] ?? "0", 10);
  const unit = match[2];

  switch (unit) {
    case "ms": return value / 1000;
    case "s": return value;
    case "m": return value * 60;
    case "h": return value * 3600;
    default: return 0;
  }
}
