import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";

const API_BASE = (
  import.meta.env.VITE_API_URL || "https://shizuka-research.onrender.com"
).replace(/\/+$/, "");

function decodeTokenPayload(token) {
  try {
    const part = token?.split(".")[1];
    if (!part) return null;
    const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(normalized));
  } catch {
    return null;
  }
}

async function fetchJson(path, token, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export default function ChatPage({
  projectSlug = "shizuka-lovebird",
  session,
  selectedUser,
  onClearSelectedUser,
}) {
  const token = session?.token || localStorage.getItem(`sr_token_${projectSlug}`) || "";
  const currentUserId = useMemo(() => {
    const payload = decodeTokenPayload(token);
    return session?.user?._id || session?.user?.id || payload?.sub || payload?.id || "";
  }, [session, token]);

  const [threads, setThreads] = useState([]);
  const [activePeer, setActivePeer] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);

  const socketRef = useRef(null);
  const activePeerIdRef = useRef("");
  const bottomRef = useRef(null);

  const activePeerId = activePeer?._id || activePeer?.id || "";
  activePeerIdRef.current = activePeerId;

  // Load DM threads
  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoadingThreads(true);
    setError("");

    fetchJson(`/api/projects/${encodeURIComponent(projectSlug)}/dm/threads`, token)
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data.threads) ? data.threads : [];
        setThreads(list);
        if (!activePeer && list.length > 0) {
          setActivePeer(list[0].peer || list[0].user || list[0]);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load threads");
      })
      .finally(() => {
        if (active) setLoadingThreads(false);
      });

    return () => {
      active = false;
    };
  }, [projectSlug, token]);

  // Switch active peer when selected from UserSearchModal / profile
  useEffect(() => {
    if (!selectedUser) return;
    const peerId = selectedUser._id || selectedUser.id;
    if (!peerId) return;
    setActivePeer(selectedUser);
    setThreads((prev) => {
      const exists = prev.some((t) => (t.peer?._id || t.peer?.id || t._id || t.id) === peerId);
      if (exists) return prev;
      return [{ _id: peerId, peer: selectedUser, lastMessage: "" }, ...prev];
    });
    onClearSelectedUser?.();
  }, [selectedUser, onClearSelectedUser]);

  // Load conversation messages for activePeer
  useEffect(() => {
    if (!token || !activePeerId) {
      setMessages([]);
      return;
    }
    let active = true;
    setLoadingMessages(true);
    setError("");

    fetchJson(
      `/api/projects/${encodeURIComponent(projectSlug)}/dm/${encodeURIComponent(activePeerId)}`,
      token
    )
      .then((data) => {
        if (!active) return;
        setMessages(Array.isArray(data.messages) ? data.messages : []);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load messages");
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });

    return () => {
      active = false;
    };
  }, [projectSlug, token, activePeerId]);

  // Connect Socket.IO for live DMs
  useEffect(() => {
    if (!token) return;

    const socket = io(API_BASE, {
      auth: { token },
      query: { projectSlug },
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    socket.on("connect", () => setStatus("Connected"));
    socket.on("disconnect", () => setStatus("Disconnected"));
    socket.on("dm:error", (payload) => {
      setError(payload?.error || "DM delivery failed");
    });

    socket.on("dm:receive", (msg) => {
      if (!msg || msg.projectSlug !== projectSlug) return;
      const senderId = String(msg.senderId || "");
      const recipientId = String(msg.recipientId || "");
      const peerId = String(activePeerIdRef.current || "");

      if (peerId && (senderId === peerId || recipientId === peerId)) {
        setMessages((prev) => {
          if (msg._id && prev.some((m) => m._id === msg._id)) return prev;
          return [...prev, msg];
        });
      }

      setThreads((prev) => {
        const otherId = senderId === String(currentUserId) ? recipientId : senderId;
        const existingIdx = prev.findIndex(
          (t) => String(t.peer?._id || t.peer?.id || t._id || t.id) === otherId
        );
        const preview = msg.ciphertext ? "[Encrypted message]" : msg.body || "";
        if (existingIdx === -1) {
          return [
            {
              _id: otherId,
              peer: { _id: otherId, username: msg.senderUsername || "user" },
              lastMessage: preview,
            },
            ...prev,
          ];
        }
        const updated = [...prev];
        updated[existingIdx] = { ...updated[existingIdx], lastMessage: preview };
        return updated;
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [projectSlug, token, currentUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function handleSend(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activePeerId || sending) return;

    setSending(true);
    setError("");
    try {
      const payload = {
        recipientId: activePeerId,
        ciphertext: text,
        iv: "client-pending",
        senderPublicKeyJwk: session?.publicKeyJwk || null,
      };

      if (socketRef.current?.connected) {
        socketRef.current.emit("dm:send", { projectSlug, ...payload });
      } else {
        const data = await fetchJson(
          `/api/projects/${encodeURIComponent(projectSlug)}/dm`,
          token,
          { method: "POST", body: JSON.stringify(payload) }
        );
        if (data.message) {
          setMessages((prev) => [...prev, data.message]);
        }
      }

      setDraft("");
    } catch (err) {
      setError(err.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "260px 1fr",
        minHeight: "70vh",
        border: "1px solid #262d3d",
        borderRadius: 12,
        overflow: "hidden",
        background: "#0f131c",
      }}
    >
      {/* Threads sidebar */}
      <aside style={{ borderRight: "1px solid #262d3d", padding: 12, overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <strong>Messages</strong>
          <span style={{ fontSize: 12, opacity: 0.7 }}>{status || "Offline"}</span>
        </div>

        {loadingThreads && <p style={{ fontSize: 13, opacity: 0.7 }}>Loading chats...</p>}
        {!loadingThreads && threads.length === 0 && (
          <p style={{ fontSize: 13, opacity: 0.7 }}>No conversations yet.</p>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {threads.map((thread) => {
            const peer = thread.peer || thread.user || thread;
            const peerId = peer?._id || peer?.id || thread._id;
            const isActive = String(peerId) === String(activePeerId);
            return (
              <button
                key={peerId}
                type="button"
                onClick={() => setActivePeer(peer)}
                style={{
                  textAlign: "left",
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid",
                  borderColor: isActive ? "#6366f1" : "#222938",
                  background: isActive ? "#192033" : "#121722",
                  color: "#f4f4f5",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontWeight: 600 }}>@{peer?.username || "user"}</div>
                <div style={{ fontSize: 12, opacity: 0.7, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {thread.lastMessage || "Encrypted chat"}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active conversation */}
      <section style={{ display: "flex", flexDirection: "column", height: "70vh" }}>
        <header style={{ padding: "12px 16px", borderBottom: "1px solid #262d3d" }}>
          <strong>{activePeer?.username ? `@${activePeer.username}` : "Select a conversation"}</strong>
        </header>

        <div style={{ flex: 1, padding: 16, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
          {error && <div style={{ color: "#f87171", fontSize: 13 }}>{error}</div>}
          {loadingMessages && <div style={{ opacity: 0.7, fontSize: 13 }}>Loading messages...</div>}

          {messages.map((msg, idx) => {
            const mine = String(msg.senderId) === String(currentUserId);
            return (
              <div
                key={msg._id || `${msg.createdAt || "m"}-${idx}`}
                style={{
                  alignSelf: mine ? "flex-end" : "flex-start",
                  maxWidth: "72%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: mine ? "#3730a3" : "#1b2232",
                  color: "#f4f4f5",
                  fontSize: 14,
                  wordBreak: "break-word",
                }}
              >
                <div>{msg.plaintext || msg.ciphertext || msg.body || ""}</div>
                {msg.createdAt && (
                  <div style={{ fontSize: 10, opacity: 0.65, marginTop: 4 }}>
                    {new Date(msg.createdAt).toLocaleTimeString()}
                  </div>
                )}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} style={{ display: "flex", gap: 8, padding: 12, borderTop: "1px solid #262d3d" }}>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={activePeerId ? "Write an encrypted message..." : "Pick a user first"}
            disabled={!activePeerId || sending}
            style={{
              flex: 1,
              padding: "10px 12px",
              borderRadius: 8,
              border: "1px solid #2d364b",
              background: "#0b0d12",
              color: "#f4f4f5",
            }}
          />
          <button
            type="submit"
            disabled={!activePeerId || sending || !draft.trim()}
            style={{
              padding: "10px 16px",
              borderRadius: 8,
              border: "none",
              background: "#4f46e5",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </form>
      </section>
    </div>
  );
}
