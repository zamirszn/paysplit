"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { BeneficiaryForm, type BankOption } from "./beneficiary-form";

/**
 * Mobile-only bottom-sheet wrapper for the add-beneficiary form, matching the
 * 390px overlay frame. Desktop keeps the form inline beside the list.
 */
export function BeneficiaryFormSheet({ banks }: { banks: BankOption[] }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const triggerId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      document.getElementById(triggerId)?.focus();
    };
  }, [open, triggerId]);

  return (
    <>
      <Button
        id={triggerId}
        type="button"
        className="h-12 w-full rounded-lg text-sm md:hidden"
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" aria-hidden /> Add Beneficiary
      </Button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl"
          >
            <div className="relative border-b border-border bg-gradient-to-b from-[#e9eef2] via-[#f6f8f9] to-white px-5 py-5 text-center">
              <h2 id={titleId} className="text-lg font-semibold tracking-[-0.01em]">
                Add Beneficiary
              </h2>
              <p className="mt-1 text-xs text-[#555653]">
                We verify the account name with the bank before saving.
              </p>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close add beneficiary form"
                className="absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-full border border-border bg-white text-[#555653] transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="px-5 py-5">
              <BeneficiaryForm banks={banks} onSuccess={() => setOpen(false)} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
