"use client";

/* PAGE: /login — sign in with email, phone number or the `admin` username. */

import React, { useState, Suspense } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, Phone, User as UserIcon, ArrowRight, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { parseIdentifier } from "@/lib/identity";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { AuthShell, Divider, Field, GoogleButton, Notice, inputClass, useGoogleEnabled } from "./AuthShell";

function loginError(raw?: string | null) {
  const msg = raw || "Wrong email/phone or password.";
  if (/prisma|DATABASE_URL|invocation|Environment variable/i.test(msg)) return "Could not sign in right now. Please try again.";
  if (msg === "CredentialsSignin") return "Wrong email/phone or password.";
  return msg;
}

/** Only allow same-site callback paths (no open redirect). */
function safeCallback(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/dashboard";
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const { toast } = useToast();
  const googleEnabled = useGoogleEnabled();

  const [identifier, setIdentifier] = useState(params.get("email") || "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    params.get("pending")
      ? "Your account is waiting for admin approval. We'll email you when it's approved."
      : params.get("rejected")
        ? "Your signup was not approved."
        : params.get("expired")
          ? "Your session is no longer valid. Please sign in again. If your account can't be found, sign up again."
        : params.get("error") === "OAuthCallback" || params.get("error") === "invalid_client"
          ? "Google sign-in isn't set up yet. Use your email or phone number."
          : ""
  );
  const notice = params.get("reset") === "1" ? "Password updated. Sign in with your new password." : params.get("registered") ? "Request sent! You can sign in once the admin approves your account." : "";

  const kind = parseIdentifier(identifier)?.kind;
  const Icon = kind === "phone" ? Phone : kind === "username" ? UserIcon : Mail;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!parseIdentifier(identifier)) {
      setError("Enter a valid email address or phone number.");
      return;
    }
    setBusy(true);
    try {
      const result = await signIn("credentials", { email: identifier.trim(), password, redirect: false });
      if (result?.ok && !result.error) {
        toast({ type: "success", title: "Welcome back!", description: "Opening your study cabin…" });
        router.push(callbackUrl);
        router.refresh();
        return;
      }
      setError(loginError(result?.error));
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const forgotHref = identifier.trim()
    ? `/login/forgot-password?email=${encodeURIComponent(identifier.trim())}`
    : "/login/forgot-password";

  return (
    <>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email or phone number" icon={Icon} hint="Phone numbers without a country code are treated as Nepal (+977).">
          <input
            type="text"
            inputMode={kind === "phone" ? "tel" : "email"}
            autoComplete="username"
            autoFocus
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com or 98XXXXXXXX"
            className={inputClass}
          />
        </Field>

        <Field
          label="Password"
                    aside={
            <Link href={forgotHref} className="font-semibold text-[#D97706] hover:underline">
              Forgot password?
            </Link>
          }
        >
          <PasswordInput value={password} onChange={setPassword} autoComplete="current-password" required inputClassName={inputClass} />
        </Field>

        {notice && !error ? <Notice tone="success">{notice}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}

        <button
          type="submit"
          disabled={busy || !identifier.trim() || !password}
          className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1C2A26] text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#2D4A43] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {busy ? "Signing in…" : "Sign in"}
          {!busy ? <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" /> : null}
        </button>
      </form>

      {googleEnabled ? (
        <>
          <Divider />
          <GoogleButton label="Continue with Google" onClick={() => signIn("google", { callbackUrl })} />
        </>
      ) : null}
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in with your email or phone number."
      footer={
        <>
          New to Hearth?{" "}
          <Link href="/login/signup" className="font-semibold text-[#D97706] hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <Suspense fallback={<p className="text-center text-sm text-[#8A9B95]">Loading…</p>}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
