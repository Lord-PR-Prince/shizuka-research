import { useEffect, useState } from "react";
import { socialApi } from "../lib/socialApi.js";
import FollowButton from "./FollowButton.jsx";
import BlockButton from "./BlockButton.jsx";

export default function UserSearchModal({
  projectSlug = "shizuka-lovebird",
  token,
  open,
  onClose,
  onStartDm,
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setError("");
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await socialApi.searchUsers(projectSlug, token, trimmed);
        setResults(data.users || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query, open, projectSlug, token]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-16 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-950 p-5 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <p className="font-mono text-[11px] text-pink-400">{projectSlug}</p>
            <h2 className="text-base font-semibold text-white">Find People</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2.5 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="mt-4">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by username or bio..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-pink-500"
          />
        </div>

        <div className="mt-4 max-h-96 space-y-2.5 overflow-y-auto">
          {loading && <p className="text-xs text-slate-400">Searching...</p>}
          {error && <p className="text-xs text-rose-400">{error}</p>}

          {!loading && query.trim() && results.length === 0 && !error && (
            <p className="text-sm text-slate-500">No matching users found.</p>
          )}

          {results.map((user) => (
            <div
              key={user._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold text-white">
                    @{user.username}
                  </p>
                  {user.isPrivate && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-300">
                      Private
                    </span>
                  )}
                  {user.followsViewer && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                      Follows you
                    </span>
                  )}
                </div>
                {user.bio && (
                  <p className="mt-0.5 truncate text-xs text-slate-400">{user.bio}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <FollowButton
                  projectSlug={projectSlug}
                  token={token}
                  targetUserId={user._id}
                  initialStatus={user.followStatus || "none"}
                />

                {onStartDm && (
                  <button
                    type="button"
                    onClick={() => {
                      onStartDm(user);
                      onClose();
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:border-pink-500/60"
                  >
                    Message
                  </button>
                )}

                <BlockButton
                  projectSlug={projectSlug}
                  token={token}
                  targetUserId={user._id}
                  initialBlocked={false}
                  onBlockChange={(nowBlocked) => {
                    if (nowBlocked) {
                      setResults((prev) => prev.filter((u) => u._id !== user._id));
                    }
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
