"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { CameraOff, Loader2, Upload } from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

const COUNTRIES = [
  { code: "NG", label: "Nigeria" },
  { code: "GH", label: "Ghana" },
  { code: "KE", label: "Kenya" },
  { code: "ZA", label: "South Africa" },
  { code: "GB", label: "United Kingdom" },
  { code: "US", label: "United States" },
];

const DIAL_CODES: Record<string, string> = {
  NG: "+234",
  GH: "+233",
  KE: "+254",
  ZA: "+27",
  GB: "+44",
  US: "+1",
};

function splitPhone(phone: string | null, country: string): string {
  if (!phone) return "";
  const dial = DIAL_CODES[country] ?? "";
  if (dial && phone.startsWith(dial)) {
    return phone.slice(dial.length).replace(/^0+/, "");
  }
  return phone.replace(/^0+/, "");
}

function toE164(country: string, input: string): string {
  const dial = DIAL_CODES[country] ?? "";
  const trimmed = input.trim();
  if (trimmed.startsWith("+")) return trimmed.replace(/[\s().-]/g, "");
  const digits = trimmed.replace(/\D/g, "");
  if (country === "NG") {
    const national = digits.replace(/^0+/, "").replace(/^234/, "");
    return `+234${national}`;
  }
  if (dial && digits.startsWith(dial.slice(1))) return `+${digits}`;
  return `${dial}${digits}`;
}

export function ProfileBasicsForm({
  initialCountry,
  initialPhone,
}: {
  initialCountry: string | null;
  initialPhone: string | null;
}) {
  const router = useRouter();
  const ids = { country: useId(), phone: useId(), phoneHint: useId() };
  const initial = initialCountry ?? "NG";
  const [country, setCountry] = useState(initial);
  const [phone, setPhone] = useState(() => splitPhone(initialPhone, initial));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dial = DIAL_CODES[country] ?? "+234";

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        try {
          await apiFetch("/api/me/profile", {
            method: "PUT",
            body: JSON.stringify({ country, phone: toE164(country, phone) }),
          });
          router.refresh();
        } catch (cause) {
          setError(firstFieldError(cause, "phone") ?? errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="order-1 lg:order-2">
        <Label htmlFor={ids.phone} className="mb-1.5 block text-sm font-medium">
          Mobile Phone Number
        </Label>
        <div className="flex h-12 items-center rounded-lg border border-input bg-white focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
          <span className="flex h-full items-center gap-1 border-r border-input px-3 text-sm text-[#414141]">
            <span aria-hidden>{dial}</span>
            <span className="sr-only">Country code {dial}</span>
          </span>
          <input
            id={ids.phone}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="803 456 7890"
            required
            aria-describedby={ids.phoneHint}
            aria-invalid={error ? true : undefined}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <p id={ids.phoneHint} className="mt-1.5 text-xs text-[#555653]">
          We&apos;ll use this number for verification and messages about your account. Enter it
          without the country code; {dial} is added automatically.
        </p>
      </div>

      <div className="order-2 lg:order-1">
        <Label htmlFor={ids.country} className="mb-1.5 block text-sm font-medium">
          <span className="lg:hidden">Residence Country</span>
          <span className="hidden lg:inline">Country</span>
        </Label>
        <Select
          id={ids.country}
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          className="h-12"
        >
          {COUNTRIES.map((option) => (
            <option key={option.code} value={option.code}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="mt-4 h-12 w-full" disabled={pending} size="lg">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Continue
      </Button>
    </form>
  );
}

export function IdentityForm({ initialIdType }: { initialIdType: "NIN" | "BVN" | null }) {
  const router = useRouter();
  const ids = {
    regionMobile: useId(),
    typeMobile: useId(),
    typeRadio: useId(),
    regionRadio: useId(),
    number: useId(),
    numberHint: useId(),
  };
  const [region, setRegion] = useState<"NG">("NG");
  const [idType, setIdType] = useState<"NIN" | "BVN">(initialIdType ?? "BVN");
  const [idNumber, setIdNumber] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        try {
          await apiFetch("/api/kyc/identity", {
            method: "POST",
            body: JSON.stringify({ idType, idNumber }),
          });
          setIdNumber("");
          router.refresh();
        } catch (cause) {
          setError(firstFieldError(cause, "idNumber") ?? errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      {/* Mobile: selects; desktop: radio cards + method pills (Figma parity). */}
      <div className="flex flex-col gap-4 sm:hidden">
        <div>
          <Label htmlFor={ids.regionMobile} className="mb-1.5 block text-sm font-medium">
            Identity Verification Method
          </Label>
          <Select
            id={ids.regionMobile}
            value={region}
            onChange={(event) => setRegion(event.target.value as "NG")}
            className="h-12"
          >
            <option value="NG">Nigerian Identity</option>
            <option value="INTL" disabled>
              International ID (not available yet)
            </option>
          </Select>
        </div>
        <div>
          <Label htmlFor={ids.typeMobile} className="sr-only">
            Identity document type
          </Label>
          <Select
            id={ids.typeMobile}
            value={idType}
            onChange={(event) => setIdType(event.target.value as "NIN" | "BVN")}
            className="h-12"
          >
            <option value="BVN">BVN</option>
            <option value="NIN">NIN</option>
          </Select>
        </div>
        <p className="text-xs text-[#555653]">
          International IDs aren&apos;t supported yet. Verify with your BVN or NIN.
        </p>
      </div>

      <fieldset className="hidden sm:block">
        <legend className="sr-only">Select verification region</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label
            className={cn(
              "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors focus-within:ring-2 focus-within:ring-ring/40",
              region === "NG" ? "border-[#171918]" : "border-border",
            )}
          >
            <span className="flex items-center gap-3">
              <input
                type="radio"
                name={`${ids.regionRadio}-region`}
                value="NG"
                checked={region === "NG"}
                onChange={() => setRegion("NG")}
                className="sr-only"
              />
              <span>
                <span className="block text-sm font-medium text-foreground">Nigeria Identity</span>
                <span className="mt-0.5 block text-xs text-[#555653]">BVN + NIN</span>
              </span>
            </span>
            <span
              aria-hidden
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full border",
                region === "NG" ? "border-[#171918]" : "border-[#c2c2c2]",
              )}
            >
              {region === "NG" ? <span className="size-2.5 rounded-full bg-[#171918]" /> : null}
            </span>
          </label>

          <label
            aria-disabled="true"
            className="flex cursor-not-allowed items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3"
          >
            <span className="flex items-center gap-3">
              <input
                type="radio"
                name={`${ids.regionRadio}-region`}
                value="INTL"
                disabled
                className="sr-only"
              />
              <span>
                <span className="block text-sm font-medium text-foreground">International ID</span>
                <span className="mt-0.5 block text-xs text-[#555653]">
                  Passport / Driver&apos;s License
                </span>
                <span className="mt-1 inline-block text-[11px] text-[#555653]">
                  Not available yet
                </span>
              </span>
            </span>
            <span aria-hidden className="size-5 shrink-0 rounded-full border border-[#c2c2c2]" />
          </label>
        </div>
        <p className="mt-2 text-xs text-[#555653]">
          International IDs aren&apos;t supported yet. Verify with your BVN or NIN.
        </p>
      </fieldset>

      <fieldset className="hidden sm:block">
        <legend className="mb-2 text-sm font-medium text-foreground">
          Select Identity Verification Method{" "}
          <span className="text-destructive" aria-hidden>
            *
          </span>
        </legend>
        <div className="inline-flex rounded-lg bg-[#f5f5f5] p-1">
          {(["BVN", "NIN"] as const).map((type) => (
            <label key={type} className="relative cursor-pointer">
              <input
                type="radio"
                name={ids.typeRadio}
                value={type}
                checked={idType === type}
                onChange={() => setIdType(type)}
                className="peer sr-only"
              />
              <span className="inline-flex h-10 items-center rounded-md px-4 text-sm text-[#414141] peer-checked:bg-white peer-checked:font-medium peer-checked:text-foreground peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
                {type}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <Label htmlFor={ids.number} className="mb-1.5 block text-sm font-medium">
          {idType}
        </Label>
        <Input
          id={ids.number}
          value={idNumber}
          onChange={(event) => setIdNumber(event.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          pattern="\d{11}"
          maxLength={11}
          required
          placeholder="e.g. 22234918239"
          autoComplete="off"
          aria-describedby={ids.numberHint}
          aria-invalid={error ? true : undefined}
          className="h-12"
        />
        <div id={ids.numberHint} className="mt-1.5 space-y-1 text-xs text-[#555653]">
          {idType === "BVN" ? (
            <p>
              Don&apos;t know your BVN?{" "}
              <a href="tel:*565*0#" className="font-medium text-primary hover:underline">
                Dial *565*0#
              </a>
            </p>
          ) : (
            <p>Enter the 11-digit NIN on your National ID card.</p>
          )}
          <p>
            We never store the raw number — only a keyed hash, the last 4 digits and an encrypted
            copy used once to reserve your salary account.
          </p>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="mt-4 h-12 w-full" disabled={pending} size="lg">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        <span className="sm:hidden">Continue</span>
        <span className="hidden sm:inline">Submit for verification</span>
      </Button>
    </form>
  );
}

const MAX_SELFIE_BYTES = 5_500_000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.readAsDataURL(file);
  });
}

export function LivenessForm() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [cameraState, setCameraState] = useState<"starting" | "ready" | "unavailable">("starting");
  const [preview, setPreview] = useState<string | null>(null);
  const [selfieData, setSelfieData] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function start() {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraState("unavailable");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraState("ready");
      } catch {
        if (!cancelled) setCameraState("unavailable");
      }
    }

    void start();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.type && !file.type.startsWith("image/")) {
      setError("Choose an image file (PNG or JPG).");
      return;
    }
    if (file.size > MAX_SELFIE_BYTES) {
      setError("That image is too large. Use one under 6 MB.");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPreview(dataUrl);
      setSelfieData(dataUrl);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  function captureFromVideo(): string | null {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return null;
    const size = Math.min(video.videoWidth, video.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 720;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    context.drawImage(video, sx, sy, size, size, 0, 0, 720, 720);
    return canvas.toDataURL("image/jpeg", 0.9);
  }

  async function submit(dataUrl: string) {
    setPending(true);
    setError(null);
    try {
      const base64 = dataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
      await apiFetch("/api/kyc/liveness", {
        method: "POST",
        body: JSON.stringify({ selfieBase64: base64 }),
      });
      stopCamera();
      setPreview(null);
      setSelfieData(null);
      router.refresh();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setPending(false);
    }
  }

  async function handleTakeShot() {
    if (selfieData) {
      await submit(selfieData);
      return;
    }
    const captured = captureFromVideo();
    if (!captured) {
      setError(
        "The camera is still starting. Try again in a moment, or upload a photo instead.",
      );
      return;
    }
    await submit(captured);
  }

  const cameraReady = cameraState === "ready";
  const canSubmit = Boolean(selfieData) || cameraReady;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void handleTakeShot();
      }}
    >
      <div>
        <div className="relative mx-auto aspect-[3/4] w-full max-w-[320px] overflow-hidden rounded-full border-2 border-dashed border-[#5cb9f7] bg-[#f5f5f5] sm:aspect-[16/10] sm:max-w-none sm:rounded-2xl sm:border-0">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            aria-hidden="true"
            className={cn(
              "absolute inset-0 h-full w-full -scale-x-100 object-cover",
              cameraReady && !preview ? "opacity-100" : "opacity-0",
            )}
          />

          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt="Selected selfie preview"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : null}

          {!preview && cameraState !== "ready" ? (
            <div className="absolute inset-0 grid place-items-center px-6 text-center">
              {cameraState === "starting" ? (
                <div className="flex flex-col items-center gap-2 text-[#555653]">
                  <Loader2 className="size-6 animate-spin" aria-hidden />
                  <p className="text-sm">Starting camera…</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-[#555653]">
                  <CameraOff className="size-7" aria-hidden />
                  <p className="text-sm font-medium text-foreground">Camera unavailable</p>
                  <p className="text-xs">Upload a photo instead to continue.</p>
                </div>
              )}
            </div>
          ) : null}

          {preview || cameraReady ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 hidden place-items-center sm:grid"
            >
              <div className="aspect-[4/5] h-[78%] rounded-full border-4 border-[#11b01e] shadow-[0_0_0_9999px_rgba(255,255,255,0.62)]" />
            </div>
          ) : null}
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {cameraState === "ready"
            ? "Camera ready"
            : cameraState === "unavailable"
              ? "Camera unavailable. You can upload a photo instead."
              : "Starting camera"}
        </p>

        <div className="mt-4 text-center">
          <p className="text-lg font-semibold text-foreground sm:hidden">Checking your Face</p>
          <p className="mt-1 text-xs text-[#555653] sm:hidden">
            Keep your face within the frame and follow the instructions.
          </p>
          <p className="hidden text-sm font-medium text-foreground sm:block">
            Position your face inside the oval
          </p>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Upload a photo instead"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void handleFile(file);
        }}
      />

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-col items-center gap-2">
        <Button
          type="submit"
          className="h-12 w-full"
          size="lg"
          disabled={pending || !canSubmit}
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {pending ? (
            "Verifying…"
          ) : selfieData ? (
            "Submit photo"
          ) : (
            <>
              <span className="sm:hidden">Take Shot</span>
              <span className="hidden sm:inline">Take shot</span>
            </>
          )}
        </Button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Upload className="size-3.5" aria-hidden />
          {selfieData ? "Choose another photo" : "Upload a photo instead"}
        </button>
      </div>

      <p className="text-center text-xs text-[#555653] sm:text-left">
        Your image is sent to the identity provider for a liveness and face-match check and is
        never stored by PaySplit.
      </p>
    </form>
  );
}
