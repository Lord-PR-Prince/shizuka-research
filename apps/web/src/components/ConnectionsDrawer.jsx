import { useEffect, useState } from "react";

const API_BASE = (
  import.meta.env.VITE_API_URL || "https://shizuka-research.onrender.com"
).replace(/\/+$/, "");

export default function ConnectionsDrawer({
  projectSlug = "shizuka-lovebird",
  token,
  userId,
  mode = "followers", // "followers" | "following"
  open,
  onClose,
  onSelectUser,
}) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !userId) return;
    let active = true;
    setLoading(true);
    setError("");

    const endpoint = mode === "following" ? "following" : "followers";
    fetch(
      `${API_BASE}/api/projects/${encodeURIComponent(projectSlug)}/users/${encodeURIComponent(userId)}/${endpoint}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    )
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Failed to load ${endpoint}`);
        return data;
      })
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data[endpoint])
          ? data[endpoint]
          : Array.isArray(data.users)
            ? data.users
            : [];
        setUsers(list);
      })
      .catch((err) => {
        if (active) setError(err.message || `Failed to load ${endpoint}`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, userId, mode, projectSlug, token]);

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.7)",
        display: "flex",
        justifyContent: "flex-end",
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 380,
          height: "100%",
          background: "#131722",
          borderLeft: "1px solid #262d3d",
          padding: 18,
          color: "#f4f4f5",
          display: "flex",
          flexDirection: "column",
          gap: 12,
          overflowY: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, textTransform: "capitalize" }}>{mode}</h3>
          <button type="button" onClick={onClose} style={{ cursor: "pointer" }}>
            Close
          </button>
        </div>

        {loading && <p style={{ margin: 0, opacity: 0.75 }}>Loading...</p>}
        {error && <p style={{ margin: 0, color: "#f87171" }}>{error}</p>}
        {!loading && !error && users.length === 0 && (
          <p style={{ margin: 0, opacity: 0.7 }}>No {mode} yet.</p>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {users.map((entry) => {
            const peer = entry?.user || entry?.follower || entry?.following || entry || {};
            const id = peer._id || peer.id || entry?._id;
            const handle = peer.username || peer.name || "user";
            return (
              <button
                key={id || handle}
                type="button"
                onClick={() => {
                  onSelectUser?.(peer);
                  onClose?.();
                }}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid #262d3d",
                  background: "#0f131c",
                  color: "#f4f4f5",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <span>@{handle}</span>
                {peer.isPrivate && <span style={{ fontSize: 12, opacity: 0.7 }}>Private</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

