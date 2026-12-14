import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function PageHeader({
  title,
  crumbs = [],
  action,
  description,
}: {
  title: string;
  crumbs?: Array<{ label: string; href?: string }>;
  action?: React.ReactNode;
  description?: string;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <nav aria-label="Breadcrumb" className="mb-1 flex items-center gap-1 text-xs">
          <Link href="/dashboard" className="font-medium text-primary hover:underline">
            Dashboard
          </Link>
          {crumbs.map((crumb) => (
            <span key={crumb.label} className="flex items-center gap-1 text-muted-foreground">
              <ChevronRight className="size-3" aria-hidden />
              {crumb.href ? (
                <Link href={crumb.href} className="hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}
