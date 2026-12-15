import { cn } from "@/lib/ui/cn";

type LabelProps = React.LabelHTMLAttributes<HTMLLabelElement>;

export function Label({ className, ...rest }: LabelProps) {
  return <label {...rest} className={cn("text-xs font-medium text-zinc-600", className)} />;
}
