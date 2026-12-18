import { useState } from "react";
import { authApi } from "../lib/authApi.js";
import E2eeKeySetup from "../components/E2eeKeySetup.jsx";
import OtpVerifyForm from "../components/OtpVerifyForm.jsx";

export default function ProjectAuth({ projectSlug = "shizuka-lovebird", onAuthSuccess }) {
  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [step, setStep] = useState("credentials"); // "credentials" | "otp"
  const [keyPair, setKeyPair] = useState(null);

  const [username, setUsername] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [otpEmail, setOtpEmail] = useState("");
  const [otpPurpose, setOtpPurpose] = useState("login");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleCredentialsSubmit(e) {
    e.preventDefault();
    setError("");
    if (!keyPair?.publicKeyJwk) {
      setError("Wait for E2EE key generation to finish.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "signup") {
        await authApi.signup(projectSlug, {
          username: username.trim().toLowerCase(),
          email: email.trim().toLowerCase(),
          password,
          publicKeyJwk: keyPair.publicKeyJwk,
        });
        setOtpEmail(email.trim().toLowerCase());
        setOtpPurpose("signup");
      } else {
        const res = await authApi.login(projectSlug, {
          identifier: identifier.trim().toLowerCase(),
          password,
        });
        setOtpEmail(res.email);
        setOtpPurpose(res.purpose || "login");
      }
      setStep("otp");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleVerified(authPayload) {
    localStorage.setItem(`shizuka_token_${projectSlug}`, authPayload.token);
    localStorage.setItem(`shizuka_user_${projectSlug}`, JSON.stringify(authPayload.user));
    onAuthSuccess?.(authPayload);
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md items-center px-4">
      <div className="w-full space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-pink-400">
              shizuka-research.in
            </p>
            <h1 className="text-xl font-bold text-white">{projectSlug}</h1>
          </div>

          {step === "credentials" && (
            <div className="flex rounded-lg bg-slate-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`rounded-md px-3 py-1.5 ${
                  mode === "login" ? "bg-pink-600 text-white" : "text-slate-400"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
                className={`rounded-md px-3 py-1.5 ${
                  mode === "signup" ? "bg-pink-600 text-white" : "text-slate-400"
                }`}
              >
                Signup
              </button>
            </div>
          )}
        </div>

        <E2eeKeySetup projectSlug={projectSlug} onKeysReady={setKeyPair} />

        {step === "otp" ? (
          <OtpVerifyForm
            projectSlug={projectSlug}
            email={otpEmail}
            purpose={otpPurpose}
            publicKeyJwk={keyPair?.publicKeyJwk}
            onVerified={handleVerified}
            onBack={() => setStep("credentials")}
          />
        ) : (
          <form onSubmit={handleCredentialsSubmit} className="space-y-3.5">
            {mode === "signup" ? (
              <>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username (e.g. aarav_lovebird)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-pink-500"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-pink-500"
                />
              </>
            ) : (
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Email or username"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-pink-500"
              />
            )}

            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8 characters)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-pink-500"
            />

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={loading || !keyPair}
              className="w-full rounded-lg bg-pink-600 py-2.5 text-sm font-medium text-white hover:bg-pink-500 disabled:opacity-50"
            >
              {loading
                ? "Sending OTP..."
                : mode === "signup"
                ? "Sign Up & Send OTP"
                : "Login & Send OTP"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}