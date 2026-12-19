import { useState } from "react";
import { getStoredKeyPair } from "../lib/keystore.js";
import {
  exportEncryptedKeyBackup,
  importEncryptedKeyBackup,
  downloadBackupJson,
} from "../lib/keyBackup.js";

export default function E2eeKeyBackupModal({
  projectSlug = "shizuka-lovebird",
  open,
  onClose,
  onRestored,
}) {
  const [tab, setTab] = useState("export"); // "export" | "import"
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [backupFileObj, setBackupFileObj] = useState(null);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  if (!open) return null;

  async function handleFileChange(e) {
    setError("");
    setStatus("");
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const text = await file.text();
      setBackupFileObj(JSON.parse(text));
    } catch {
      setBackupFileObj(null);
      setError("Could not parse JSON backup file.");
    }
  }

  async function handleExport(e) {
    e.preventDefault();
    setError("");
    setStatus("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const currentPair = getStoredKeyPair(projectSlug);
      const backupObj = await exportEncryptedKeyBackup({
        projectSlug,
        keyPair: currentPair,
        password,
      });
      downloadBackupJson(backupObj, projectSlug);
      setPassword("");
      setConfirmPassword("");
      setStatus("Encrypted PBKDF2 backup downloaded.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleImport(e) {
    e.preventDefault();
    setError("");
    setStatus("");

    if (!backupFileObj) {
      setError("Select a backup JSON file first.");
      return;
    }

    setBusy(true);
    try {
      const restoredPair = await importEncryptedKeyBackup({
        projectSlug,
        backupObj: backupFileObj,
        password,
      });
      setPassword("");
      setStatus("E2EE private key restored to this device.");
      onRestored?.(restoredPair);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-5 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[11px] text-pink-400">{projectSlug}</p>
            <h2 className="text-base font-semibold text-white">
              PBKDF2 E2EE Key Backup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setTab("export");
              setError("");
              setStatus("");
            }}
            className={`rounded-md py-1.5 ${
              tab === "export" ? "bg-pink-600 text-white" : "text-slate-400"
            }`}
          >
            Export Key
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("import");
              setError("");
              setStatus("");
            }}
            className={`rounded-md py-1.5 ${
              tab === "import" ? "bg-pink-600 text-white" : "text-slate-400"
            }`}
          >
            Import Key
          </button>
        </div>

        {tab === "export" ? (
          <form onSubmit={handleExport} className="space-y-3">
            <p className="text-xs text-slate-400">
              Encrypts your local ECDH P-256 private key with PBKDF2-SHA256 (250k
              iterations) + AES-256-GCM before download.
            </p>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Backup password (min 8 chars)"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
            />
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm backup password"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-pink-600 py-2 text-sm font-medium text-white hover:bg-pink-500 disabled:opacity-50"
            >
              {busy ? "Encrypting..." : "Download Encrypted Backup"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleImport} className="space-y-3">
            <label className="block cursor-pointer rounded-lg border border-dashed border-slate-700 bg-slate-900/60 p-3 text-center text-xs text-slate-300 hover:border-pink-500/60">
              <span>{fileName || "Choose backup JSON file"}</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter backup password"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
            />
            <button
              type="submit"
              disabled={busy || !backupFileObj}
              className="w-full rounded-lg bg-pink-600 py-2 text-sm font-medium text-white hover:bg-pink-500 disabled:opacity-50"
            >
              {busy ? "Decrypting..." : "Restore Key to Device"}
            </button>
          </form>
        )}

        {status && <p className="text-xs text-emerald-400">{status}</p>}
        {error && <p className="text-xs text-rose-400">{error}</p>}
      </div>
    </div>
  );
}


import { usePublicKeySync } from "../hooks/usePublicKeySync.js";

// Inside E2eeKeyBackupModal({ projectSlug, token, open, onClose, onRestored, onUserUpdated }):
const { syncPublicKey, syncing } = usePublicKeySync({
  projectSlug,
  token,
  onUserUpdated,
});

async function handleImport(e) {
  e.preventDefault();
  setError("");
  setStatus("");

  if (!backupFileObj) {
    setError("Select a backup JSON file first.");
    return;
  }

  setBusy(true);
  try {
    const restoredPair = await importEncryptedKeyBackup({
      projectSlug,
      backupObj: backupFileObj,
      password,
    });

    if (token) {
      await syncPublicKey(restoredPair.publicKeyJwk);
    }

    setPassword("");
    setStatus("E2EE private key restored and public key synced with server.");
    onRestored?.(restoredPair);
  } catch (err) {
    setError(err.message);
  } finally {
    setBusy(false);
  }
}
