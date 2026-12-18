import { Skeleton } from "@/components/ui/skeleton";

export function RulesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading split rules">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-40" />
        </div>
        <Skeleton className="h-11 w-36 rounded-lg" />
      </div>
      <Skeleton className="h-56 rounded-2xl sm:h-52" />
      <div className="rounded-2xl border border-border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-11 w-full rounded-lg sm:w-72" />
        </div>
        <div className="mt-5 hidden space-y-3 md:block">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
        <div className="mt-5 space-y-3 md:hidden">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function RuleBuilderSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-[678px] overflow-hidden rounded-2xl border border-border bg-white"
      aria-busy="true"
      aria-label="Loading rule builder"
    >
      <div className="space-y-2 border-b border-border bg-gradient-to-b from-[#e9eef2] to-white px-6 py-6">
        <Skeleton className="mx-auto h-7 w-52" />
        <Skeleton className="mx-auto h-4 w-80" />
      </div>
      <div className="space-y-5 px-6 py-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-[68px] w-full rounded-xl" />
          <Skeleton className="h-[68px] w-full rounded-xl" />
        </div>
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-12 w-full rounded-lg" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
    </div>
  );
}
