import { cn } from "@/lib/ui/cn";

interface DisclosureProps {
  summary: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Disclosure({ summary, defaultOpen = false, className, children }: DisclosureProps) {
  return (
    <details open={defaultOpen} className={cn("group", className)}>
      <summary className="flex cursor-pointer select-none list-none items-center gap-2 text-sm font-medium text-zinc-700 hover:text-zinc-900 [&::-webkit-details-marker]:hidden">
        <span className="inline-block text-[10px] text-zinc-400 transition-transform group-open:rotate-90">▶</span>
        <span className="min-w-0">{summary}</span>
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}
