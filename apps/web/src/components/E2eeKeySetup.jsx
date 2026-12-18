import { useEffect, useState } from "react";
import { ensureProjectKeyPair, rotateProjectKeyPair } from "../lib/keystore.js";

export default function E2eeKeySetup({ projectSlug, onKeysReady }) {
  const [status, setStatus] = useState("Generating ECDH P-256 keys...");
  const [fingerprint, setFingerprint] = useState("");
  const [busy, setBusy] = useState(false);

  async function computeFingerprint(jwk) {
    const encoded = new TextEncoder().encode(`${jwk.x}:${jwk.y}`);
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return `${hex.slice(0, 8)}...${hex.slice(-8)}`;
  }

  async function loadKeys(rotate = false) {
    setBusy(true);
    try {
      const pair = rotate
        ? await rotateProjectKeyPair(projectSlug)
        : await ensureProjectKeyPair(projectSlug);
      const fp = await computeFingerprint(pair.publicKeyJwk);
      setFingerprint(fp);
      setStatus("Device E2EE key ready");
      onKeysReady?.(pair);
    } catch (err) {
      setStatus(err.message || "Failed to initialize E2EE keys");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    loadKeys(false);
  }, [projectSlug]);

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/70 p-3 text-xs text-slate-300">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-emerald-400">{status}</span>
        <button
          type="button"
          disabled={busy}
          onClick={() => loadKeys(true)}
          className="rounded border border-slate-600 px-2 py-1 text-slate-200 hover:bg-slate-800 disabled:opacity-50"
        >
          {busy ? "Working..." : "Rotate Key"}
        </button>
      </div>
      {fingerprint && (
        <p className="mt-1 font-mono text-[11px] text-slate-400">
          Public Key Fingerprint: {fingerprint}
        </p>
      )}
    </div>
  );
}