import { useEffect, useMemo, useRef, useState } from "react";
import { createProjectSocket } from "../../lib/socket.js";
import { searchProjectUsers } from "../../lib/usersApi.js";
import { getStoredKeyPair } from "../../lib/keystore.js";
import { encryptForPeer, decryptFromPeer } from "../../lib/e2ee.js";

export default function ChatPage({ projectSlug = "shizuka-lovebird", session }) {
  const [mode, setMode] = useState("public"); // "public" | "dm"
  const [searchQuery, setSearchQuery] = useState("");
  const [peers, setPeers] = useState([]);
  const [activePeer, setActivePeer] = useState(null);

  const [publicMessages, setPublicMessages] = useState([]);
  const [dmMessages, setDmMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);

  const socketRef = useRef(null);
  const peerKeyCacheRef = useRef(new Map());
  const myKeys = useMemo(() => getStoredKeyPair(projectSlug), [projectSlug]);

  async function hydrateDm(rawMsg) {
    if (!myKeys?.privateKeyJwk) {
      return { ...rawMsg, text: "[Missing local E2EE private key]" };
    }
    const senderId = String(rawMsg.senderId?._id || rawMsg.senderId);
    const isMine = senderId === String(session.user.id);
    const peerId = isMine ? String(rawMsg.recipientId) : senderId;

    let peerPub = isMine
      ? peerKeyCacheRef.current.get(peerId) || activePeer?.publicKeyJwk
      : rawMsg.senderPublicKeyJwk;

    if (!peerPub) {
      return { ...rawMsg, text: "[Waiting for peer public key]" };
    }

    try {
      const text = await decryptFromPeer(
        myKeys.privateKeyJwk,
        peerPub,
        rawMsg.iv,
        rawMsg.ciphertext
      );
      return { ...rawMsg, text };
    } catch {
      return { ...rawMsg, text: "[Unable to decrypt message]" };
    }
  }

  useEffect(() => {
    const socket = createProjectSocket(projectSlug, session.token);
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("public:history", null, (res) => {
        if (res?.ok) setPublicMessages(res.messages || []);
      });
    });

    socket.on("disconnect", () => setConnected(false));

    socket.on("public:message", (msg) => {
      setPublicMessages((prev) => [...prev, msg]);
    });

    socket.on("dm:message", async (msg) => {
      const decrypted = await hydrateDm(msg);
      setDmMessages((prev) => {
        if (prev.some((m) => m._id === decrypted._id)) return prev;
        return [...prev, decrypted];
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [projectSlug, session.token]);

  useEffect(() => {
    if (mode !== "dm" || !activePeer || !socketRef.current) return;
    peerKeyCacheRef.current.set(String(activePeer._id), activePeer.publicKeyJwk);
    setError("");

    socketRef.current.emit("dm:history", { peerId: activePeer._id }, async (res) => {
      if (!res?.ok) {
        setError(res?.error || "Failed to load DM history");
        setDmMessages([]);
        return;
      }
      const list = await Promise.all((res.messages || []).map(hydrateDm));
      setDmMessages(list);
    });
  }, [mode, activePeer]);

  async function handleSearch(e) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      const results = await searchProjectUsers(projectSlug, session.token, searchQuery.trim());
      setPeers(results);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !socketRef.current) return;
    setError("");

    if (mode === "public") {
      socketRef.current.emit("public:send", { plaintext: text }, (res) => {
        if (!res?.ok) setError(res?.error || "Send failed");
        else setDraft("");
      });
      return;
    }

    if (!activePeer?.publicKeyJwk || !myKeys?.privateKeyJwk) {
      setError("Select a user with an active E2EE public key first.");
      return;
    }

    try {
      const encrypted = await encryptForPeer(
        myKeys.privateKeyJwk,
        activePeer.publicKeyJwk,
        text
      );
      socketRef.current.emit(
        "dm:send",
        {
          recipientId: activePeer._id,
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          senderPublicKeyJwk: myKeys.publicKeyJwk,
        },
        (res) => {
          if (!res?.ok) setError(res?.error || "DM relay failed");
          else setDraft("");
        }
      );
    } catch (err) {
      setError(err.message || "Encryption error");
    }
  }

  const visibleMessages =
    mode === "public"
      ? publicMessages
      : dmMessages.filter((m) => {
          if (!activePeer) return false;
          const s = String(m.senderId?._id || m.senderId);
          const r = String(m.recipientId);
          const me = String(session.user.id);
          const peer = String(activePeer._id);
          return (s === me && r === peer) || (s === peer && r === me);
        });

  return (
    <div className="mx-auto grid max-w-4xl gap-4 p-4 md:grid-cols-[260px_1fr]">
      <aside className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">{projectSlug} Chat</h2>
          <span
            className={`text-[11px] ${connected ? "text-emerald-400" : "text-slate-500"}`}
          >
            {connected ? "Live" : "Offline"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode("public")}
            className={`rounded-md py-1.5 ${
              mode === "public" ? "bg-pink-600 text-white" : "text-slate-400"
            }`}
          >
            Public
          </button>
          <button
            type="button"
            onClick={() => setMode("dm")}
            className={`rounded-md py-1.5 ${
              mode === "dm" ? "bg-pink-600 text-white" : "text-slate-400"
            }`}
          >
            E2EE DM
          </button>
        </div>

        {mode === "dm" && (
          <div className="space-y-2">
            <form onSubmit={handleSearch} className="flex gap-1.5">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-800 px-2.5 text-xs text-white hover:bg-slate-700"
              >
                Go
              </button>
            </form>

            <div className="max-h-72 space-y-1 overflow-y-auto">
              {peers.map((peer) => (
                <button
                  key={peer._id}
                  type="button"
                  onClick={() => setActivePeer(peer)}
                  className={`w-full rounded-lg px-2.5 py-2 text-left text-xs ${
                    activePeer?._id === peer._id
                      ? "bg-pink-600/20 text-pink-300 border border-pink-500/40"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  @{peer.username}
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      <section className="flex h-[540px] flex-col rounded-2xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium text-white">
          {mode === "public"
            ? `#${projectSlug} Public Room`
            : activePeer
            ? `E2EE DM with @${activePeer.username}`
            : "Pick a user to start an encrypted DM"}
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {visibleMessages.map((msg) => {
            const senderId = String(msg.senderId?._id || msg.senderId);
            const mine = senderId === String(session.user.id);
            const label =
              mode === "public"
                ? `@${msg.senderId?.username || "user"}`
                : mine
                ? "You"
                : `@${activePeer?.username || msg.senderUsername || "peer"}`;

            return (
              <div
                key={msg._id}
                className={`max-w-[78%] rounded-xl px-3.5 py-2 text-sm ${
                  mine
                    ? "ml-auto bg-pink-600 text-white"
                    : "bg-slate-800 text-slate-100"
                }`}
              >
                <p className="text-[10px] opacity-75">{label}</p>
                <p>{mode === "public" ? msg.plaintext : msg.text}</p>
              </div>
            );
          })}
        </div>

        {error && <p className="px-4 pb-1 text-xs text-rose-400">{error}</p>}

        <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-800 p-3">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              mode === "public"
                ? "Send public message..."
                : "Write encrypted private message..."
            }
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
          />
          <button
            type="submit"
            disabled={mode === "dm" && !activePeer}
            className="rounded-lg bg-pink-600 px-4 py-2 text-sm font-medium text-white hover:bg-pink-500 disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </section>
    </div>
  );
}

export default function ChatPage({
  projectSlug = "shizuka-lovebird",
  session,
  initialMode = "public",
  initialPeer = null,
}) {
  const [mode, setMode] = useState(initialMode);
  const [activePeer, setActivePeer] = useState(initialPeer);
  // ...baaki state aur handlers same rahenge
}