"use client";

import type { FormEvent } from "react";
import { useState, useTransition } from "react";
import { signIn } from "next-auth/react";

import { Button } from "@/components/ui/button";

type SignInFormProps = {
  callbackUrl: string;
  initialError?: string;
};

function getErrorMessage(error: string | undefined) {
  if (!error) {
    return null;
  }

  if (error === "CredentialsSignin") {
    return "The email or password was not accepted.";
  }

  return "Sign in failed. Please try again.";
}

export function SignInForm({ callbackUrl, initialError }: SignInFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(getErrorMessage(initialError));
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await signIn("credentials", {
        email,
        password,
        callbackUrl,
        redirect: false,
      });

      if (!result) {
        setError("Sign in failed. Please try again.");
        return;
      }

      if (result.error) {
        setError(getErrorMessage(result.error) || "Sign in failed. Please try again.");
        return;
      }

      window.location.href = result.url || callbackUrl;
    });
  }

  const fieldClass =
    "h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20";
  const labelClass =
    "block text-[12px] font-semibold uppercase tracking-[0.03em] text-muted-foreground";

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <label className="space-y-1.5">
        <span className={labelClass}>Email</span>
        <input
          autoComplete="email"
          name="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="operator@example.com"
          required
          className={fieldClass}
        />
      </label>

      <label className="space-y-1.5">
        <span className={labelClass}>Password</span>
        <input
          autoComplete="current-password"
          name="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Internal password"
          required
          className={fieldClass}
        />
      </label>

      {error ? (
        <p className="rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <Button className="w-full" type="submit" disabled={isPending}>
        {isPending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
