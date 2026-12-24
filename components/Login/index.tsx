"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

import { login, signup } from "@/actions/Login/actions";

type LoginFields = {
  email: string;
  password: string;
};

export default function LoginPage({ returnTo = "/" }: { returnTo?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<LoginFields>({ defaultValues: { email: "", password: "" } });

  const onSubmit = handleSubmit(async (values, event) => {
    clearErrors("root");
    setMessage("");

    const submitter = (event?.nativeEvent as SubmitEvent | undefined)?.submitter;
    const action = submitter instanceof HTMLButtonElement && submitter.value === "signup"
      ? signup
      : login;
    const formData = new FormData();
    formData.set("email", values.email);
    formData.set("password", values.password);

    try {
      const result = await action(formData);

      if (!result.success) {
        setError("root", { message: result.message });
        return;
      }

      resetField("password");

      if (result.authenticated) {
        router.replace(returnTo);
        router.refresh();
        return;
      }

      setMessage(result.message);
    } catch {
      setError("root", { message: "Unable to connect. Please try again." });
    }
  });

  return (
    <main className="flex min-h-svh items-center justify-center bg-zinc-50 px-6 py-12 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <section aria-labelledby="login-heading" className="w-full max-w-sm">
        <p className="mb-8 text-lg font-semibold">Kinora</p>
        <h1 id="login-heading" className="mb-8 text-2xl font-semibold">Your account</h1>

        <form onSubmit={onSubmit} noValidate aria-busy={isSubmitting}>
          <fieldset disabled={isSubmitting} className="space-y-5 disabled:opacity-70">
            <div className="space-y-2">
              <label htmlFor="email" className="block text-sm font-medium">Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "email-error" : undefined}
                className="h-12 w-full rounded-md border border-zinc-300 bg-white px-3 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900"
                {...register("email", {
                  required: "Enter your email address.",
                  setValueAs: (value: string) => value.trim(),
                  maxLength: { value: 254, message: "Email is too long." },
                  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." },
                })}
              />
              {errors.email && <p id="email-error" role="alert" className="text-sm text-red-700 dark:text-red-400">{errors.email.message}</p>}
            </div>

            <div className="space-y-2">
              <label htmlFor="password" className="block text-sm font-medium">Password</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "password-error" : undefined}
                className="h-12 w-full rounded-md border border-zinc-300 bg-white px-3 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900"
                {...register("password", {
                  required: "Enter your password.",
                  maxLength: { value: 1024, message: "Password is too long." },
                })}
              />
              {errors.password && <p id="password-error" role="alert" className="text-sm text-red-700 dark:text-red-400">{errors.password.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button type="submit" name="intent" value="login" className="min-h-12 rounded-md bg-emerald-800 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-wait">Log in</button>
              <button type="submit" name="intent" value="signup" className="min-h-12 rounded-md border border-zinc-300 px-4 py-3 text-sm font-semibold hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-wait dark:border-zinc-700 dark:hover:bg-zinc-900">Sign up</button>
            </div>
          </fieldset>

          {errors.root && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">{errors.root.message}</p>}
          <p role="status" className="mt-4 min-h-5 text-sm text-zinc-600 dark:text-zinc-300">{isSubmitting ? "Please wait..." : message}</p>
        </form>
      </section>
    </main>
  );
}