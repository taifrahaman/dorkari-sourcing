import { cn } from "@/lib/ui/cn";

interface ProgressBarProps {
  value: number;
  max: number;
  tone?: "primary" | "success" | "danger";
  className?: string;
}

const toneClasses = {
  primary: "bg-zinc-900",
  success: "bg-emerald-500",
  danger: "bg-red-500",
};

export function ProgressBar({ value, max, tone = "primary", className }: ProgressBarProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-zinc-200", className)}>
      <div
        className={cn("h-full rounded-full transition-all duration-300", toneClasses[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
