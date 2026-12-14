"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { createAuthClient } from "better-auth/react";
import { Loader2, ShieldAlert } from "lucide-react";

import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const authClient = createAuthClient();

export function AdminLoginForm() {
  const router = useRouter();
  const ids = { email: useId(), password: useId() };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <div className="text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-[#171918] text-white">
          <ShieldAlert className="size-5" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">Admin sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          PaySplit administration. Customer accounts cannot use this area.
        </p>
      </div>

      <form
        className="mt-6 space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError(null);
          try {
            const result = await authClient.signIn.email({ email, password, rememberMe: false });
            if (result.error) {
              setError(result.error.message ?? "Could not sign you in.");
              return;
            }
            const me = await apiFetch<{ profile: { role: string } }>("/api/me");
            if (me.profile.role !== "admin") {
              await authClient.signOut();
              setError("This account does not have administrator access.");
              return;
            }
            router.push("/admin");
            router.refresh();
          } catch {
            setError("Could not reach the server. Please try again.");
          } finally {
            setPending(false);
          }
        }}
      >
        <div>
          <Label htmlFor={ids.email} className="mb-1.5 block">Admin email</Label>
          <Input
            id={ids.email}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor={ids.password} className="mb-1.5 block">Password</Label>
          <Input
            id={ids.password}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <Button type="submit" className="w-full" size="lg" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Sign in to admin
        </Button>
      </form>

      <p className="mt-5 text-center text-xs text-muted-foreground">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Customer sign in
        </Link>{" "}
        ·{" "}
        <Link href="/forgot-password" className="hover:underline">
          Forgot password
        </Link>
      </p>
    </div>
  );
}
