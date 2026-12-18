export const instant = false;

import Link from "next/link";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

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
import {
  KycIllustration,
  KycMobileProgress,
  KycStepper,
} from "@/components/features/kyc-stepper";
import { Button } from "@/components/ui/button";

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

  let step: "profile" | "identity" | "liveness" | "review" | "rejected" | "done";
  if (kyc.status === "APPROVED") step = "done";
  else if (kyc.status === "PENDING_REVIEW" || eligibility.nextStep === "AWAIT_REVIEW") step = "review";
  else if (eligibility.nextStep === "CONTACT_SUPPORT") step = "rejected";
  else if (!profileDone) step = "profile";
  else if (!identityDone) step = "identity";
  else step = "liveness";

  const stepState = { profileDone, identityDone, livenessDone };

  return (
    <div>
      <PageHeader
        title="Complete KYC"
        crumbs={[{ label: "Onboarding" }]}
      />

      <div className="grid gap-6 rounded-3xl border border-border bg-white p-3 sm:p-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:p-6">
        <aside className="hidden flex-col items-center rounded-2xl bg-gradient-to-b from-[#e4f3fe] via-[#ebf6fe] to-white px-6 py-10 lg:flex">
          <KycIllustration />
          <KycStepper {...stepState} />
          <p className="mt-10 max-w-[300px] text-center text-sm leading-relaxed text-[#323232]">
            We&apos;ll use this number for verification and messages about your account.
          </p>
        </aside>

        <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface">
          <div className="p-3 pb-0 lg:hidden">
            <KycMobileProgress {...stepState} />
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-2 text-sm sm:px-5">
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 items-center gap-1.5 font-medium text-[#414141] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ChevronLeft className="size-4" aria-hidden /> Previous
            </Link>
            {step !== "done" ? (
              <Link
                href="/dashboard"
                className="inline-flex min-h-11 items-center gap-1 font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Skip step <ChevronRight className="size-4" aria-hidden />
              </Link>
            ) : (
              <StatusPill status="approved" />
            )}
          </div>

          <div className="m-3 mt-0 flex-1 rounded-2xl border border-border bg-white px-5 py-7 sm:px-10 sm:py-10 lg:px-12 lg:py-12">
            <div className="mx-auto w-full max-w-[680px]">
              {step === "profile" ? (
                <>
                  <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-[32px] sm:leading-tight">
                    Profile Basics
                  </h2>
                  <p className="mt-2 text-sm text-[#555653] sm:text-base">
                    Select your operating region and default currency for salary processing.
                  </p>
                  <div className="mt-8">
                    <ProfileBasicsForm initialCountry={profile.country} initialPhone={profile.phone} />
                  </div>
                </>
              ) : null}

              {step === "identity" ? (
                <>
                  <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-[32px] sm:leading-tight">
                    Select Verification Region
                  </h2>
                  <p className="mt-2 text-sm text-[#555653] sm:text-base">
                    Provide government identification credentials corresponding to your country.
                  </p>
                  {kyc.failureReason ? (
                    <p
                      role="alert"
                      className="mt-4 rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive"
                    >
                      Previous attempt: {kyc.failureReason}. You can try again.
                    </p>
                  ) : null}
                  <div className="mt-8">
                    <IdentityForm initialIdType={kyc.idType} />
                  </div>
                </>
              ) : null}

              {step === "liveness" ? (
                <>
                  <h2 className="sr-only text-2xl font-semibold tracking-[-0.02em] sm:not-sr-only sm:text-[32px] sm:leading-tight">
                    Biometric Liveness Verification
                  </h2>
                  <p className="sr-only mt-2 text-sm text-[#555653] sm:not-sr-only sm:text-base">
                    Ensure you are in good lighting. Look directly into the camera frame.
                  </p>
                  {kyc.failureReason ? (
                    <p
                      role="alert"
                      className="mb-4 mt-4 rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive sm:mt-4"
                    >
                      Previous attempt: {kyc.failureReason}. Attempts used: {kyc.livenessAttempts}.
                    </p>
                  ) : null}
                  <div className="sm:mt-8">
                    <LivenessForm />
                  </div>
                </>
              ) : null}

              {step === "review" ? (
                <div className="py-6 text-center">
                  <span className="mx-auto grid size-16 place-items-center rounded-full bg-accent text-primary">
                    <ShieldCheck className="size-7" aria-hidden />
                  </span>
                  <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">
                    We&apos;re reviewing your identity
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#555653]">
                    This is usually quick. You can keep configuring wallets, beneficiaries and
                    draft rules while you wait.
                  </p>
                  <Button asChild className="mt-6 h-12">
                    <Link href="/dashboard">Back to dashboard</Link>
                  </Button>
                </div>
              ) : null}

              {step === "rejected" ? (
                <div className="py-6 text-center">
                  <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#fdecea] text-destructive">
                    <ShieldAlert className="size-7" aria-hidden />
                  </span>
                  <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">
                    Verification not approved
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#555653]">
                    {kyc.failureReason
                      ? `The provider could not verify your identity (${kyc.failureReason}). Contact support so we can help you continue.`
                      : "The provider could not verify your identity. Contact support so we can help you continue."}
                  </p>
                  <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                    <Button asChild className="h-12">
                      <a href="mailto:support@paysplit.ng">Contact support</a>
                    </Button>
                    <Button asChild variant="outline" className="h-12">
                      <Link href="/dashboard">Back to dashboard</Link>
                    </Button>
                  </div>
                </div>
              ) : null}

              {step === "done" ? (
                <div className="py-2 text-center">
                  <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#e9f8ec] text-[#0f7a1c]">
                    <Check className="size-8" strokeWidth={2.5} aria-hidden />
                  </span>
                  <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
                    Identity Approved
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#555653]">
                    Your identity and liveness check have been authenticated by the provider.
                  </p>

                  <ol className="mx-auto mt-7 max-w-md space-y-3 text-left">
                    <li className="rounded-2xl border border-border bg-white p-4">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-[11px] font-medium text-primary">
                        <Check className="size-3" aria-hidden /> Step 1
                      </span>
                      <p className="mt-2 text-sm font-semibold">
                        Profile &amp; Identity Verification
                      </p>
                      <p className="mt-0.5 text-xs text-[#555653]">Biometric liveness</p>
                    </li>
                    <li className="rounded-2xl border border-border bg-white p-4">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-[11px] font-medium text-primary">
                        <Check className="size-3" aria-hidden /> Step 2
                      </span>
                      <p className="mt-2 text-sm font-semibold">Setup Checklist</p>
                      <p className="mt-0.5 text-xs text-[#555653]">Income, wallets &amp; rules</p>
                    </li>
                  </ol>

                  <div className="mt-7 flex flex-col-reverse items-center gap-2 sm:flex-row sm:justify-center">
                    <Link
                      href="/dashboard"
                      className="inline-flex min-h-11 items-center px-4 text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      Skip
                    </Link>
                    <Button asChild className="h-12 w-full sm:w-auto">
                      <Link href="/dashboard">Continue to Setup Checklist</Link>
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
