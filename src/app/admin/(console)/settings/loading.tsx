import { Skeleton } from "@/components/ui/skeleton";

export default function AdminSettingsLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <span className="sr-only">Loading admin settings</span>
      <div>
        <Skeleton className="h-4 w-40 rounded-md" />
        <Skeleton className="mt-2 h-8 w-28 rounded-md" />
      </div>

      <div className="rounded-2xl border border-border bg-white p-4 sm:p-5">
        <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
          <Skeleton className="h-[360px] rounded-2xl" />
          <div className="rounded-2xl bg-[#f9f9f9] p-4 sm:p-5">
            <Skeleton className="h-6 w-40 rounded-md" />
            <div className="mt-3 rounded-xl border border-border bg-white p-4 sm:p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-20 rounded-lg" />
                <Skeleton className="h-20 rounded-lg" />
                <Skeleton className="h-20 rounded-lg" />
                <Skeleton className="h-20 rounded-lg" />
              </div>
            </div>
            <Skeleton className="mt-6 h-6 w-24 rounded-md" />
            <div className="mt-3 rounded-xl border border-border bg-white p-4 sm:p-5">
              <Skeleton className="h-20 rounded-lg" />
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-20 rounded-lg" />
                <Skeleton className="h-20 rounded-lg" />
              </div>
              <Skeleton className="mt-4 h-11 w-36 rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
