import { cn } from "@/lib/ui/cn";

interface FieldProps {
  label: string;
  mono?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Field({ label, mono = false, className, children }: FieldProps) {
  return (
    <div className={cn("grid grid-cols-[130px_1fr] items-baseline gap-3 py-1", className)}>
      <dt className="text-xs font-medium text-zinc-500">{label}</dt>
      <dd className={cn("min-w-0 break-words text-sm text-zinc-900", mono && "font-mono text-[13px]")}>
        {children}
      </dd>
    </div>
  );
}
