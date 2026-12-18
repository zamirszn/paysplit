import { Search } from "lucide-react";

import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Compact GET search form used in table toolbars. Pressing Enter or the
 * search icon submits; hidden fields preserve active filters.
 */
export function AdminSearchForm({
  action,
  id,
  name = "q",
  defaultValue,
  placeholder = "Search",
  label,
  hidden,
  className,
  inputClassName,
}: {
  action: string;
  id: string;
  name?: string;
  defaultValue?: string;
  placeholder?: string;
  label: string;
  hidden?: Record<string, string | undefined>;
  className?: string;
  inputClassName?: string;
}) {
  return (
    <form
      action={action}
      method="get"
      role="search"
      className={cn("relative", className)}
    >
      {Object.entries(hidden ?? {}).map(([key, value]) =>
        value ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <button
        type="submit"
        aria-label={label}
        className="absolute left-0 top-0 z-10 grid h-11 w-11 place-items-center rounded-lg text-[#5f5f5f] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Search className="size-4" aria-hidden />
      </button>
      <Input
        id={id}
        name={name}
        type="search"
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        className={cn("h-11 rounded-lg border-border bg-white pl-11 text-sm", inputClassName)}
      />
    </form>
  );
}
