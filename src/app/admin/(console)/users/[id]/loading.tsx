import { Skeleton } from "@/components/ui/skeleton";

export default function AdminUserDetailLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <span className="sr-only">Loading employee record</span>
      <div>
        <Skeleton className="h-4 w-56 rounded-md" />
        <Skeleton className="mt-2 h-8 w-24 rounded-md" />
      </div>

      <Skeleton className="h-32 w-full rounded-2xl" />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-[168px] rounded-2xl" />
        ))}
      </div>

      <div className="flex gap-1 rounded-xl bg-[#f5f5f5] p-1">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-24 rounded-lg" />
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-white p-4 sm:p-5">
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="mt-5 h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}
