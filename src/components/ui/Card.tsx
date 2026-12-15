import { cn } from "@/lib/ui/cn";

type DivProps = React.HTMLAttributes<HTMLDivElement>;

export function Card({ className, ...rest }: DivProps) {
  return (
    <div {...rest} className={cn("rounded-xl border border-zinc-200 bg-white shadow-sm", className)} />
  );
}

export function CardHeader({ className, ...rest }: DivProps) {
  return (
    <div
      {...rest}
      className={cn("flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-3", className)}
    />
  );
}

export function CardTitle({ className, ...rest }: DivProps) {
  return (
    <div
      {...rest}
      className={cn("text-xs font-semibold uppercase tracking-wider text-zinc-500", className)}
    />
  );
}

export function CardBody({ className, ...rest }: DivProps) {
  return <div {...rest} className={cn("px-5 py-4", className)} />;
}
