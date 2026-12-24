"use client";

import { loadConnectAndInitialize } from "@stripe/connect-js/pure";
import type { StripeConnectInstance } from "@stripe/connect-js";
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, ExternalLink } from "lucide-react";

import { createConnectAccountSession, refreshConnectAccountStatus } from "@/actions/Stripe/connect";

export default function ConnectOnboarding({
  businessId,
  publishableKey,
  configured,
}: {
  businessId: string;
  publishableKey: string;
  configured: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [connect, setConnect] = useState<StripeConnectInstance | null>(null);
  const [accountCreated, setAccountCreated] = useState(false);
  const [transfersEnabled, setTransfersEnabled] = useState(false);
  const [starting, setStarting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refreshStatus() {
    setRefreshing(true);
    setError("");
    const result = await refreshConnectAccountStatus(businessId);
    if (result.status === "success") {
      setAccountCreated(result.accountCreated === true);
      setTransfersEnabled(result.transfersEnabled === true);
      setMessage(result.message);
    } else {
      setError(result.message);
    }
    setRefreshing(false);
  }

  useEffect(() => {
    if (!configured) return;
    let active = true;
    async function loadStatus() {
      const result = await refreshConnectAccountStatus(businessId);
      if (!active) return;
      if (result.status === "success") {
        setAccountCreated(result.accountCreated === true);
        setTransfersEnabled(result.transfersEnabled === true);
        setMessage(result.message);
      } else {
        setError(result.message);
      }
    }
    void loadStatus();
    return () => { active = false; };
  }, [businessId, configured]);

  useEffect(() => {
    if (!connect || !containerRef.current) return;
    const container = containerRef.current;
    const banner = connect.create("notification-banner");
    const onboarding = connect.create("account-onboarding");
    const handleLoadError = () => setError("Stripe onboarding could not load. Check the Stripe test setup and try again.");
    banner.setOnLoadError(handleLoadError);
    onboarding.setOnLoadError(handleLoadError);
    onboarding.setOnExit(() => {
      void refreshConnectAccountStatus(businessId).then((result) => {
        if (result.status === "success") {
          setAccountCreated(result.accountCreated === true);
          setTransfersEnabled(result.transfersEnabled === true);
          setMessage(result.message);
        } else {
          setError(result.message);
        }
      });
    });
    container.append(banner, onboarding);
    return () => {
      banner.remove();
      onboarding.remove();
    };
  }, [connect, businessId]);

  async function startOnboarding() {
    if (!configured || !publishableKey) {
      setError("Stripe isn't configured yet. Add the required server and publishable keys, then reload this page.");
      return;
    }

    setStarting(true);
    setError("");
    setMessage("");
    try {
      const instance = loadConnectAndInitialize({
        publishableKey,
        fetchClientSecret: async () => {
          const result = await createConnectAccountSession(businessId);
          if (result.status !== "success" || !result.clientSecret) {
            setError(result.message || "Unable to create a Stripe onboarding session.");
            throw new Error("Unable to create a Stripe onboarding session.");
          }
          setAccountCreated(result.accountCreated === true);
          return result.clientSecret;
        },
        appearance: { overlays: "drawer", variables: { colorPrimary: "#047857", borderRadius: "6px" } },
      });
      setConnect(instance);
    } catch {
      setError((current) => current || "Unable to start Stripe onboarding. Please try again.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <section aria-labelledby="connect-heading" className="space-y-6 border-t border-zinc-200 pt-7 dark:border-zinc-800">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="connect-heading" className="text-lg font-semibold">Stripe Connect</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">Connect a U.S. Stripe account to receive booking payouts. Stripe securely collects business and bank details.</p>
        </div>
        <span className={`inline-flex min-h-9 items-center gap-1.5 rounded-sm px-2.5 text-xs font-semibold ${transfersEnabled ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : accountCreated ? "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200" : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>
          {transfersEnabled && <BadgeCheck aria-hidden="true" size={14} />}
          {transfersEnabled ? "Transfers enabled" : accountCreated ? "Setup in progress" : "Not connected"}
        </span>
      </div>

      {!connect && <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void startOnboarding()} disabled={starting || !configured} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60">{starting ? "Starting..." : accountCreated ? "Continue Stripe setup" : "Connect Stripe"}<ExternalLink aria-hidden="true" size={15} /></button>
        {accountCreated && <button type="button" onClick={() => void refreshStatus()} disabled={refreshing} className="min-h-11 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900">{refreshing ? "Checking..." : "Refresh status"}</button>}
      </div>}

      {connect && <div ref={containerRef} className="min-h-40 space-y-4" aria-live="polite" />}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      {message && <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">{message}</p>}
      {!configured && <p className="text-sm text-amber-900 dark:text-amber-200">Setup requires server-side Stripe and Supabase service-role credentials plus a Stripe publishable key.</p>}
      {transfersEnabled && <p className="text-sm text-zinc-600 dark:text-zinc-400">Your connected account is ready for marketplace transfers. Payment collection is not enabled yet.</p>}
    </section>
  );
}