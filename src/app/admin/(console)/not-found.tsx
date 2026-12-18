import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function AdminConsoleNotFound() {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center text-center">
      <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Page not found</h1>
      <p className="mt-2 text-sm text-[#555653]">
        That admin record does not exist or may have been removed.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button asChild className="h-11 rounded-lg px-4">
          <Link href="/admin/users">Back to users</Link>
        </Button>
        <Button asChild variant="outline" className="h-11 rounded-lg px-4">
          <Link href="/admin">Overview</Link>
        </Button>
      </div>
    </div>
  );
}
