import { Skeleton } from "@/components/ui/skeleton";

export function DestinationsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading destinations">
      <div className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-48" />
      </div>
      <div className="rounded-2xl border border-border bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-11 w-48 rounded-xl" />
          <Skeleton className="h-11 w-36 rounded-lg" />
        </div>
        <div className="mt-4 flex gap-4 overflow-hidden md:grid md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <Skeleton
              key={index}
              className="h-64 min-w-[85%] shrink-0 rounded-2xl md:min-w-0"
            />
          ))}
        </div>
      </div>
      <div className="rounded-2xl border border-border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-11 w-full rounded-lg sm:w-72" />
        </div>
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function WalletDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading wallet">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
      <Skeleton className="h-28 rounded-2xl" />
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}

export function WalletFormSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-[678px] overflow-hidden rounded-2xl border border-border bg-white"
      aria-busy="true"
      aria-label="Loading wallet form"
    >
      <div className="space-y-2 border-b border-border bg-gradient-to-b from-[#e9eef2] to-white px-6 py-6">
        <Skeleton className="mx-auto h-7 w-44" />
        <Skeleton className="mx-auto h-4 w-72" />
      </div>
      <div className="space-y-5 px-6 py-6">
        <Skeleton className="h-12 w-full rounded-lg" />
        <div className="grid gap-5 sm:grid-cols-2">
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
        <Skeleton className="h-24 w-full rounded-lg" />
        <div className="flex gap-3">
          <Skeleton className="h-14 flex-1 rounded-lg" />
          <Skeleton className="h-14 flex-1 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
