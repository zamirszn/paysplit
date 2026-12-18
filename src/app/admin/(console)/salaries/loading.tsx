import { Skeleton } from "@/components/ui/skeleton";

export default function AdminSalariesLoading() {
  return (
    <div aria-busy="true" className="space-y-5">
      <span className="sr-only">Loading salary transactions</span>
      <div>
        <Skeleton className="h-4 w-64 rounded-md" />
        <Skeleton className="mt-2 h-8 w-64 rounded-md" />
      </div>

      <Skeleton className="h-16 w-full rounded-xl" />

      <div className="overflow-hidden rounded-2xl border border-border bg-white">
        <div className="flex items-end justify-between gap-3 px-4 py-4">
          <div className="space-y-2">
            <Skeleton className="h-5 w-48 rounded-md" />
            <Skeleton className="h-3 w-24 rounded-md" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-11 w-44 rounded-lg" />
            <Skeleton className="h-11 w-32 rounded-lg" />
            <Skeleton className="h-11 w-32 rounded-lg" />
            <Skeleton className="h-11 w-20 rounded-lg" />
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
            <Skeleton className="h-4 w-28 rounded-md" />
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-4 w-24 rounded-md" />
            <Skeleton className="size-9 rounded-lg" />
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <Skeleton className="h-4 w-52 rounded-md" />
          <Skeleton className="h-9 w-52 rounded-full" />
        </div>
      </div>
    </div>
  );
}
