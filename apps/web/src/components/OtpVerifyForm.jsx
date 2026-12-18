import { useEffect, useState } from "react";
import { authApi } from "../lib/authApi.js";

export default function OtpVerifyForm({
  projectSlug,
  email,
  purpose, // "signup" | "login"
  publicKeyJwk,
  onVerified,
  onBack,
}) {
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(45);
  const [error, setError] = useState("");
  const [info, setInfo] = useState(`6-digit OTP sent to ${email}`);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleVerify(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data =
        purpose === "signup"
          ? await authApi.verifySignupOtp(projectSlug, { email, code: code.trim() })
          : await authApi.verifyLoginOtp(projectSlug, {
              email,
              code: code.trim(),
              publicKeyJwk,
            });
      onVerified(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setError("");
    setInfo("");
    setResending(true);
    try {
      await authApi.resendOtp(projectSlug, { email, purpose });
      setCooldown(45);
      setInfo("Fresh OTP sent via Resend.");
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  }

  return (
    <form onSubmit={handleVerify} className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-white">Verify OTP</h2>
        <p className="text-sm text-slate-400">
          Enter the code sent to <span className="text-slate-200">{email}</span> for{" "}
          <span className="font-mono text-pink-400">{projectSlug}</span>.
        </p>
      </div>

      <input
        type="text"
        inputMode="numeric"
        maxLength={6}
        required
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        placeholder="6-digit OTP"
        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-white outline-none focus:border-pink-500"
      />

      {info && <p className="text-xs text-emerald-400">{info}</p>}
      {error && <p className="text-xs text-rose-400">{error}</p>}

      <button
        type="submit"
        disabled={submitting || code.length !== 6}
        className="w-full rounded-lg bg-pink-600 py-2.5 font-medium text-white hover:bg-pink-500 disabled:opacity-50"
      >
        {submitting ? "Verifying..." : "Verify & Enter"}
      </button>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <button type="button" onClick={onBack} className="hover:text-white">
          Change details
        </button>
        <button
          type="button"
          disabled={cooldown > 0 || resending}
          onClick={handleResend}
          className="text-pink-400 hover:underline disabled:text-slate-500 disabled:no-underline"
        >
          {resending
            ? "Resending..."
            : cooldown > 0
            ? `Resend in ${cooldown}s`
            : "Resend OTP"}
        </button>
      </div>
    </form>
  );
}