import { cn } from "@/lib/ui/cn";

export type AlertTone = "error" | "warning" | "info" | "success";

const toneClasses: Record<AlertTone, string> = {
  error: "border-red-200 bg-red-50 text-red-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  info: "border-blue-200 bg-blue-50 text-blue-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

interface AlertProps {
  tone?: AlertTone;
  className?: string;
  onDismiss?: () => void;
  children: React.ReactNode;
}

export function Alert({ tone = "info", className, onDismiss, children }: AlertProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm",
        toneClasses[tone],
        className,
      )}
    >
      <div className="min-w-0 break-words">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded p-0.5 opacity-60 hover:opacity-100"
          aria-label="Dismiss"
        >
          ✕
        </button>
      )}
    </div>
  );
}
