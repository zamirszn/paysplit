import { Skeleton } from "@/components/ui/skeleton";

export default function TransactionsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading transactions">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-40" />
        </div>
        <Skeleton className="hidden h-11 w-52 rounded-md lg:block" />
      </div>
      <div className="rounded-2xl border border-border bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Skeleton className="h-5 w-56" />
          <div className="flex gap-2">
            <Skeleton className="h-11 w-full rounded-lg sm:w-56" />
            <Skeleton className="h-11 w-28 rounded-lg" />
          </div>
        </div>
        <div className="mt-5 space-y-3">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="hidden grid-cols-[1.2fr_1.6fr_0.8fr_1.2fr_0.7fr_0.8fr] items-center gap-4 lg:grid">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-6 w-20 rounded-md" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="ml-auto h-4 w-20" />
            </div>
          ))}
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-xl lg:hidden" />
          ))}
        </div>
      </div>
    </div>
  );
}
