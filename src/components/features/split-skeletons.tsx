import { Skeleton } from "@/components/ui/skeleton";

export function SplitsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading split history">
      <div className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-48" />
      </div>
      <div className="rounded-2xl border border-border bg-white p-5">
        <Skeleton className="h-6 w-48" />
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function SplitDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading split details">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-8 w-56" />
        </div>
        <Skeleton className="h-7 w-24 rounded-full" />
      </div>
      <Skeleton className="h-52 rounded-2xl" />
      <div className="rounded-2xl border border-border bg-white p-5">
        <Skeleton className="h-6 w-36" />
        <div className="mt-5 space-y-3">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
