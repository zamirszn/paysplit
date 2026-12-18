import { Check, ChevronDown, UserRound } from "lucide-react";

import { cn } from "@/lib/utils";

const STEPS = [
  { key: "profile", label: "Profile Basics" },
  { key: "identity", label: "Identity Verification" },
  { key: "liveness", label: "Biometrics Liveness" },
] as const;

export interface KycStepState {
  profileDone: boolean;
  identityDone: boolean;
  livenessDone: boolean;
}

/** Layered ID-card illustration used in the onboarding side panel. */
export function KycIllustration() {
  return (
    <div className="relative mx-auto mb-8 h-28 w-32" aria-hidden>
      <span className="absolute left-0 top-5 h-20 w-[74px] -rotate-12 rounded-xl border border-[#c2e5fc] bg-white/70" />
      <span className="absolute right-0 top-4 h-20 w-[74px] rotate-6 rounded-xl border border-[#addcfb] bg-white/80" />
      <span className="absolute left-1/2 top-1 grid h-[88px] w-[76px] -translate-x-1/2 place-items-center rounded-xl border border-[#addcfb] bg-white shadow-[0_6px_16px_rgba(15,50,74,0.08)]">
        <span className="flex flex-col items-center gap-1.5">
          <span className="grid size-9 place-items-center rounded-full bg-[#e1e1e1] text-[#5f5f5f]">
            <UserRound className="size-5" />
          </span>
          <span className="h-1.5 w-10 rounded-full bg-[#c2c2c2]" />
          <span className="h-1.5 w-8 rounded-full bg-[#d7d7d7]" />
        </span>
      </span>
    </div>
  );
}

function stepStatus(state: KycStepState, index: number): "done" | "current" | "future" {
  const done = [state.profileDone, state.identityDone, state.livenessDone];
  if (done[index]) return "done";
  const firstOpen = done.findIndex((value) => !value);
  return firstOpen === index ? "current" : "future";
}

/** Desktop vertical 3-step stepper: done = black, current = blue, future = gray. */
export function KycStepper(state: KycStepState) {
  return (
    <ol className="space-y-7" aria-label="Verification progress">
      {STEPS.map((step, index) => {
        const status = stepStatus(state, index);
        return (
          <li key={step.key} className="flex flex-col items-center text-center">
            <span
              aria-current={status === "current" ? "step" : undefined}
              className={cn(
                "grid size-7 place-items-center rounded-full",
                status === "done" && "bg-[#171918] text-white",
                status === "current" && "bg-primary text-white",
                status === "future" && "border border-[#c2c2c2] bg-white text-[#9a9a9a]",
              )}
              aria-hidden
            >
              <Check className="size-4" strokeWidth={2.5} />
            </span>
            <span
              className={cn(
                "mt-2 text-[15px]",
                status === "done" && "text-[#555653]",
                status === "current" && "font-semibold text-primary",
                status === "future" && "text-[#555653]",
              )}
            >
              {step.label}
            </span>
            <span className="sr-only">
              {status === "done" ? "complete" : status === "current" ? "current step" : "not started"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Compact horizontal progress indicator shown at the top of mobile onboarding. */
export function KycMobileProgress(state: KycStepState) {
  const currentIndex = (() => {
    const done = [state.profileDone, state.identityDone, state.livenessDone];
    const firstOpen = done.findIndex((value) => !value);
    return firstOpen === -1 ? STEPS.length - 1 : firstOpen;
  })();

  return (
    <div
      className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-white px-4 py-3"
      role="group"
      aria-label={`Verification step ${currentIndex + 1} of ${STEPS.length}: ${STEPS[currentIndex]?.label}`}
    >
      <ol className="flex items-center gap-2" aria-hidden>
        {STEPS.map((step, index) => {
          const status = stepStatus(state, index);
          return (
            <li key={step.key} className="flex items-center gap-2">
              <span
                className={cn(
                  "grid size-6 place-items-center rounded-full",
                  status === "future"
                    ? "bg-[#c2c2c2] text-white"
                    : "bg-primary text-white",
                )}
              >
                <Check className="size-3.5" strokeWidth={2.5} />
              </span>
              {index < STEPS.length - 1 ? (
                <span
                  className={cn(
                    "h-0.5 w-6 rounded-full",
                    stepStatus(state, index + 1) === "future" ? "bg-[#c2c2c2]" : "bg-primary",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <ChevronDown className="size-4 text-[#555653]" aria-hidden />
    </div>
  );
}
