import { useCallback, useState } from "react";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

export function usePublicKeySync({ projectSlug, token, onUserUpdated }) {
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const syncPublicKey = useCallback(
    async (publicKeyJwk) => {
      if (!token) {
        throw new Error("Missing auth token for public key sync.");
      }
      if (!publicKeyJwk?.x || !publicKeyJwk?.y) {
        throw new Error("Invalid publicKeyJwk payload.");
      }

      // Strip any private 'd' property before sending over network
      const { d: _discardPrivate, ...publicOnlyJwk } = publicKeyJwk;

      setSyncing(true);
      setSyncError("");
      try {
        const res = await fetch(
          `${API_BASE}/api/projects/${projectSlug}/users/public-key`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ publicKeyJwk: publicOnlyJwk }),
          }
        );

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Sync failed (${res.status})`);
        }

        // Keep cached session user in sync with server
        const userStorageKey = `shizuka_user_${projectSlug}`;
        const existingRaw = localStorage.getItem(userStorageKey);
        if (existingRaw && data.user) {
          try {
            const parsed = JSON.parse(existingRaw);
            const merged = { ...parsed, publicKeyJwk: data.user.publicKeyJwk };
            localStorage.setItem(userStorageKey, JSON.stringify(merged));
            onUserUpdated?.(merged);
          } catch {
            // Ignore malformed local cache
          }
        }

        setLastSyncedAt(new Date().toISOString());
        return data.user;
      } catch (err) {
        setSyncError(err.message);
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [projectSlug, token, onUserUpdated]
  );

  return {
    syncPublicKey,
    syncing,
    syncError,
    lastSyncedAt,
  };
}
