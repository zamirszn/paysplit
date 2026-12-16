export const instant = false;

import Link from "next/link";
import { Check, ShieldCheck } from "lucide-react";

import { requirePageUser } from "@/server/auth/page-session";
import { getDb } from "@/server/db/client";
import { getEligibility } from "@/server/services/eligibility";
import { getKycService } from "@/server/services/kyc";
import { getProfileService } from "@/server/services/profile";
import { PageHeader } from "@/components/app/page-header";
import { StatusPill } from "@/components/app/status-pill";
import {
  IdentityForm,
  LivenessForm,
  ProfileBasicsForm,
} from "@/components/features/onboarding-forms";
import { Button } from "@/components/ui/button";


const STEPS = [
  { key: "profile", label: "Profile Basics" },
  { key: "identity", label: "Identity Verification" },
  { key: "liveness", label: "Biometrics Liveness" },
] as const;

function Stepper({
  profileDone,
  identityDone,
  livenessDone,
}: {
  profileDone: boolean;
  identityDone: boolean;
  livenessDone: boolean;
}) {
  const done = [profileDone, identityDone, livenessDone];
  const currentIndex = done.findIndex((value) => !value);

  return (
    <ol className="space-y-5">
      {STEPS.map((step, index) => {
        const complete = done[index];
        const current = currentIndex === index;
        return (
          <li key={step.key} className="flex flex-col items-center text-center">
            <span
              className={`grid size-8 place-items-center rounded-full border-2 ${
                complete
                  ? "border-[#2271a3] bg-[#2271a3] text-white"
                  : current
                    ? "border-[#2271a3] bg-white text-[#1f6493]"
                    : "border-[#c2c2c2] bg-white text-[#686868]"
              }`}
              aria-hidden
            >
              {complete ? <Check className="size-4" /> : <span className="size-2 rounded-full bg-current" />}
            </span>
            <span
              className={`mt-2 text-sm ${
                current ? "font-semibold text-[#1f6493]" : complete ? "text-foreground" : "text-[#686868]"
              }`}
            >
              {step.label}
            </span>
            <span className="sr-only">
              {complete ? "complete" : current ? "current step" : "not started"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default async function OnboardingPage() {
  const user = await requirePageUser("/onboarding");
  const [profile, eligibility, kyc] = await Promise.all([
    getProfileService().getProfile(user.id),
    getEligibility(getDb(), user.id),
    getKycService().getStatus(user.id),
  ]);

  const profileDone = eligibility.profileComplete;
  const identityDone = kyc.identityStatus === "PASSED";
  const livenessDone = kyc.livenessStatus === "PASSED" || kyc.status === "APPROVED";

  let step: "profile" | "identity" | "liveness" | "review" | "done";
  if (kyc.status === "APPROVED") step = "done";
  else if (kyc.status === "PENDING_REVIEW" || eligibility.nextStep === "AWAIT_REVIEW") step = "review";
  else if (!profileDone) step = "profile";
  else if (!identityDone) step = "identity";
  else step = "liveness";

  return (
    <div>
      <PageHeader title="Complete KYC" description="Three quick steps to unlock salary splitting." />

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <aside className="rounded-2xl bg-[#ebf6fe] p-6">
          <div className="mx-auto mb-6 grid size-24 place-items-center rounded-2xl bg-white/70">
            <ShieldCheck className="size-10 text-[#1f6493]" aria-hidden />
          </div>
          <Stepper profileDone={profileDone} identityDone={identityDone} livenessDone={livenessDone} />
          <p className="mt-8 text-center text-xs text-[#555653]">
            We use your number for verification and messages about your account.
          </p>
        </aside>

        <section className="rounded-2xl border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border px-6 py-3 text-sm">
            <Link href="/dashboard" className="text-muted-foreground hover:text-foreground">
              Previous
            </Link>
            {step !== "done" ? (
              <Link href="/dashboard" className="text-primary hover:underline">
                Skip step
              </Link>
            ) : (
              <StatusPill status="approved" />
            )}
          </div>

          <div className="mx-auto max-w-xl px-6 py-8">
            {step === "profile" ? (
              <>
                <h2 className="text-xl font-semibold">Profile Basics</h2>
                <p className="mb-6 mt-1 text-sm text-muted-foreground">
                  Select your operating region and default currency for salary processing.
                </p>
                <ProfileBasicsForm initialCountry={profile.country} initialPhone={profile.phone} />
              </>
            ) : null}

            {step === "identity" ? (
              <>
                <h2 className="text-xl font-semibold">Identity Verification</h2>
                <p className="mb-4 mt-1 text-sm text-muted-foreground">
                  Choose a Nigerian identity document. We verify it with Dojah.
                </p>
                {kyc.failureReason ? (
                  <p role="alert" className="mb-4 rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
                    Previous attempt: {kyc.failureReason}. You can try again.
                  </p>
                ) : null}
                <IdentityForm initialIdType={kyc.idType} />
              </>
            ) : null}

            {step === "liveness" ? (
              <>
                <h2 className="text-xl font-semibold">Biometrics Liveness</h2>
                <p className="mb-4 mt-1 text-sm text-muted-foreground">
                  Take a selfie so we can match your face to your identity document.
                </p>
                {kyc.failureReason ? (
                  <p role="alert" className="mb-4 rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
                    Previous attempt: {kyc.failureReason}. Attempts used: {kyc.livenessAttempts}.
                  </p>
                ) : null}
                <LivenessForm />
              </>
            ) : null}

            {step === "review" ? (
              <div className="text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-full bg-accent text-primary">
                  <ShieldCheck className="size-6" aria-hidden />
                </span>
                <h2 className="mt-4 text-xl font-semibold">We&apos;re reviewing your identity</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  This is usually quick. You can keep configuring wallets, beneficiaries and
                  draft rules while you wait.
                </p>
                <Button asChild className="mt-5">
                  <Link href="/dashboard">Back to dashboard</Link>
                </Button>
              </div>
            ) : null}

            {step === "done" ? (
              <div className="text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#e9f8ec] text-[#0f7a1c]">
                  <Check className="size-7" aria-hidden />
                </span>
                <h2 className="mt-4 text-xl font-semibold">Identity verified</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  You can now receive salary splits, activate rules and move money.
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  <Button asChild>
                    <Link href="/dashboard">Go to dashboard</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/rules/new">Create a split rule</Link>
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
