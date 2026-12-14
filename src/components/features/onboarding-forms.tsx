"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Camera, Loader2, Upload } from "lucide-react";

import { apiFetch, errorMessage, firstFieldError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export function ProfileBasicsForm({
  initialCountry,
  initialPhone,
}: {
  initialCountry: string | null;
  initialPhone: string | null;
}) {
  const router = useRouter();
  const ids = { country: useId(), phone: useId() };
  const [country, setCountry] = useState(initialCountry ?? "NG");
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        try {
          await apiFetch("/api/me/profile", {
            method: "PUT",
            body: JSON.stringify({ country, phone }),
          });
          router.refresh();
        } catch (cause) {
          setError(firstFieldError(cause, "phone") ?? errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div>
        <Label htmlFor={ids.country} className="mb-1.5 block">Country</Label>
        <Select id={ids.country} value={country} onChange={(event) => setCountry(event.target.value)}>
          <option value="NG">Nigeria</option>
          <option value="GH">Ghana</option>
          <option value="KE">Kenya</option>
          <option value="ZA">South Africa</option>
          <option value="GB">United Kingdom</option>
          <option value="US">United States</option>
        </Select>
        <p className="mt-1 text-xs text-muted-foreground">
          Select your operating region and default currency for salary processing.
        </p>
      </div>
      <div>
        <Label htmlFor={ids.phone} className="mb-1.5 block">Mobile phone number</Label>
        <Input
          id={ids.phone}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="+2348034567890"
          required
        />
        <p className="mt-1 text-xs text-muted-foreground">
          We use this number for verification and messages about your account.
        </p>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="w-full" disabled={pending} size="lg">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Continue
      </Button>
    </form>
  );
}

export function IdentityForm({ initialIdType }: { initialIdType: "NIN" | "BVN" | null }) {
  const router = useRouter();
  const ids = { type: useId(), number: useId() };
  const [idType, setIdType] = useState<"NIN" | "BVN">(initialIdType ?? "BVN");
  const [idNumber, setIdNumber] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-5"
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
      <div>
        <Label htmlFor={ids.type} className="mb-1.5 block">Identity type</Label>
        <Select id={ids.type} value={idType} onChange={(event) => setIdType(event.target.value as "NIN" | "BVN")}>
          <option value="BVN">Bank Verification Number (BVN)</option>
          <option value="NIN">National Identity Number (NIN)</option>
        </Select>
      </div>
      <div>
        <Label htmlFor={ids.number} className="mb-1.5 block">
          {idType} number
        </Label>
        <Input
          id={ids.number}
          value={idNumber}
          onChange={(event) => setIdNumber(event.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          pattern="\d{11}"
          maxLength={11}
          required
          placeholder="11 digits"
          autoComplete="off"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          We never store the raw number — only a keyed hash, the last 4 digits and an
          encrypted copy used once to reserve your salary account.
        </p>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="w-full" disabled={pending} size="lg">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Verify identity
      </Button>
    </form>
  );
}

export function LivenessForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [base64, setBase64] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!base64) {
          setError("Add a clear selfie before continuing.");
          return;
        }
        setPending(true);
        setError(null);
        try {
          await apiFetch("/api/kyc/liveness", {
            method: "POST",
            body: JSON.stringify({ selfieBase64: base64 }),
          });
          setBase64(null);
          setPreview(null);
          router.refresh();
        } catch (cause) {
          setError(errorMessage(cause));
        } finally {
          setPending(false);
        }
      }}
    >
      <div className="rounded-xl border border-dashed border-gray-300 bg-surface p-6 text-center">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Selfie preview" className="mx-auto size-40 rounded-full object-cover" />
        ) : (
          <>
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-accent text-primary">
              <Camera className="size-6" aria-hidden />
            </span>
            <p className="mt-3 text-sm font-medium">Position your face inside the oval</p>
            <p className="text-xs text-muted-foreground">
              Use a well-lit photo against a plain background.
            </p>
          </>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="user"
          className="sr-only"
          aria-label="Take or upload a selfie"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setError(null);
            if (file.size > 6_000_000) {
              setError("That image is too large. Use one under 6 MB.");
              return;
            }
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(new Error("Could not read that image."));
              reader.readAsDataURL(file);
            });
            setPreview(dataUrl);
            setBase64(dataUrl.replace(/^data:image\/[a-zA-Z+]+;base64,/, ""));
          }}
        />

        <Button
          type="button"
          variant="outline"
          className="mt-4"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="size-4" aria-hidden />
          {preview ? "Retake photo" : "Take / upload photo"}
        </Button>
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

      <Button type="submit" className="w-full" size="lg" disabled={pending || !base64}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Submit for verification
      </Button>
      <p className="text-xs text-muted-foreground">
        Your image is sent to the identity provider for a liveness and face-match check and is
        never stored by PaySplit.
      </p>
    </form>
  );
}
