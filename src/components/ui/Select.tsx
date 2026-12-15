import { cn } from "@/lib/ui/cn";

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ className, children, ...rest }: SelectProps) {
  return (
    <div className="relative">
      <select
        {...rest}
        className={cn(
          "h-9 w-full cursor-pointer appearance-none rounded-lg border border-zinc-300 bg-white",
          "pl-3 pr-9 text-sm text-zinc-900 shadow-sm",
          "transition-colors hover:border-zinc-400",
          "focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-200",
          className,
        )}
      >
        {children}
      </select>
      <svg
        className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
