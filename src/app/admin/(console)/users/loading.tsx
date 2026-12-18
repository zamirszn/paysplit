import { Skeleton } from "@/components/ui/skeleton";

export default function AdminUsersLoading() {
  return (
    <div aria-busy="true" className="space-y-7">
      <span className="sr-only">Loading employees</span>
      <div>
        <Skeleton className="h-4 w-40 rounded-md" />
        <Skeleton className="mt-2 h-8 w-28 rounded-md" />
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-[168px] rounded-2xl" />
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-white">
        <div className="flex items-center justify-between gap-3 px-4 py-4">
          <Skeleton className="h-5 w-36 rounded-md" />
          <div className="flex gap-2">
            <Skeleton className="h-11 w-44 rounded-lg" />
            <Skeleton className="h-11 w-56 rounded-lg" />
          </div>
        </div>
        <div className="border-t border-border px-4 py-3">
          <Skeleton className="h-4 w-full rounded-md" />
        </div>
        {Array.from({ length: 7 }, (_, row) => (
          <div
            key={row}
            className="flex items-center justify-between gap-4 border-t border-border px-4 py-4"
          >
            <div className="space-y-2">
              <Skeleton className="h-4 w-32 rounded-md" />
              <Skeleton className="h-3 w-40 rounded-md" />
            </div>
            <Skeleton className="h-4 w-24 rounded-md" />
            <Skeleton className="h-4 w-28 rounded-md" />
            <Skeleton className="h-9 w-24 rounded-lg" />
            <Skeleton className="size-9 rounded-lg" />
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <Skeleton className="h-4 w-48 rounded-md" />
          <Skeleton className="h-9 w-52 rounded-full" />
        </div>
      </div>
    </div>
  );
}
