import { Skeleton } from "@/components/ui/skeleton";

export default function AdminOverviewLoading() {
  return (
    <div aria-busy="true" className="space-y-7">
      <span className="sr-only">Loading admin overview</span>
      <div>
        <Skeleton className="h-10 w-80 max-w-full rounded-lg" />
        <Skeleton className="mt-3 h-4 w-56 rounded-md" />
      </div>

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-[168px] rounded-2xl" />
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-white p-4 sm:p-5">
        <div className="grid gap-4 xl:grid-cols-2">
          {Array.from({ length: 2 }, (_, panel) => (
            <div key={panel} className="overflow-hidden rounded-xl border border-border">
              <div className="flex items-center justify-between gap-3 px-4 py-4">
                <Skeleton className="h-5 w-40 rounded-md" />
                <Skeleton className="h-11 w-44 rounded-lg" />
              </div>
              <div className="border-t border-border px-4 py-3">
                <Skeleton className="h-4 w-full rounded-md" />
              </div>
              {Array.from({ length: 5 }, (_, row) => (
                <div
                  key={row}
                  className="flex items-center justify-between gap-4 border-t border-border px-4 py-4"
                >
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-36 rounded-md" />
                    <Skeleton className="h-3 w-44 rounded-md" />
                  </div>
                  <Skeleton className="h-4 w-20 rounded-md" />
                  <Skeleton className="h-6 w-16 rounded-full" />
                </div>
              ))}
              <div className="border-t border-border px-4 py-3">
                <Skeleton className="h-4 w-48 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
