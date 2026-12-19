import { useEffect, useState } from "react";
import { socialApi } from "../lib/socialApi.js";
import FollowButton from "./FollowButton.jsx";
import BlockButton from "./BlockButton.jsx";

export default function ConnectionsDrawer({
  projectSlug = "shizuka-lovebird",
  token,
  viewerId,
  targetUserId,
  targetUsername,
  initialTab = "followers", // "followers" | "following" | "blocked"
  open,
  onClose,
}) {
  const isOwnProfile = String(viewerId) === String(targetUserId);
  const [tab, setTab] = useState(initialTab);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!open || !targetUserId) return;

    let cancelled = false;
    async function load() {
      setLoading(true);
      setLocked(false);
      setError("");
      try {
        if (tab === "followers") {
          const res = await socialApi.getFollowers(projectSlug, token, targetUserId);
          if (!cancelled) setItems(res.followers || []);
        } else if (tab === "following") {
          const res = await socialApi.getFollowing(projectSlug, token, targetUserId);
          if (!cancelled) setItems(res.following || []);
        } else if (tab === "blocked" && isOwnProfile) {
          const res = await socialApi.getBlockedUsers(projectSlug, token);
          const list = (res.blocks || []).map((b) => b.blockedId).filter(Boolean);
          if (!cancelled) setItems(list);
        }
      } catch (err) {
        if (cancelled) return;
        if (err.message.toLowerCase().includes("private")) {
          setLocked(true);
        } else {
          setError(err.message);
        }
        setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [open, tab, targetUserId, projectSlug, token, isOwnProfile]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-950 p-5 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <p className="font-mono text-[11px] text-pink-400">@{targetUsername}</p>
            <h2 className="text-base font-semibold text-white">Connections</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2.5 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="mt-3 flex gap-1 rounded-lg bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("followers")}
            className={`flex-1 rounded-md py-1.5 ${
              tab === "followers" ? "bg-pink-600 text-white" : "text-slate-400"
            }`}
          >
            Followers
          </button>
          <button
            type="button"
            onClick={() => setTab("following")}
            className={`flex-1 rounded-md py-1.5 ${
              tab === "following" ? "bg-pink-600 text-white" : "text-slate-400"
            }`}
          >
            Following
          </button>
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setTab("blocked")}
              className={`flex-1 rounded-md py-1.5 ${
                tab === "blocked" ? "bg-pink-600 text-white" : "text-slate-400"
              }`}
            >
              Blocked
            </button>
          )}
        </div>

        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto">
          {loading ? (
            <p className="text-sm text-slate-400">Loading {tab}...</p>
          ) : locked ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-center text-xs text-slate-400">
              This account is private. Follow approval is required to view {tab}.
            </div>
          ) : error ? (
            <p className="text-xs text-rose-400">{error}</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-500">No users in {tab}.</p>
          ) : (
            items.map((person) => {
              const isSelf = String(person._id) === String(viewerId);
              return (
                <div
                  key={person._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      @{person.username}
                    </p>
                    {person.bio && (
                      <p className="truncate text-xs text-slate-400">{person.bio}</p>
                    )}
                  </div>

                  {!isSelf && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {tab === "blocked" ? (
                        <BlockButton
                          projectSlug={projectSlug}
                          token={token}
                          targetUserId={person._id}
                          initialBlocked={true}
                          onBlockChange={(stillBlocked) => {
                            if (!stillBlocked) {
                              setItems((prev) =>
                                prev.filter((u) => u._id !== person._id)
                              );
                            }
                          }}
                        />
                      ) : (
                        <>
                          <FollowButton
                            projectSlug={projectSlug}
                            token={token}
                            targetUserId={person._id}
                            initialStatus={tab === "following" ? "accepted" : "none"}
                          />
                          <BlockButton
                            projectSlug={projectSlug}
                            token={token}
                            targetUserId={person._id}
                            initialBlocked={false}
                            onBlockChange={(nowBlocked) => {
                              if (nowBlocked) {
                                setItems((prev) =>
                                  prev.filter((u) => u._id !== person._id)
                                );
                              }
                            }}
                          />
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}


<button
  type="button"
  onClick={() => onSelectUser?.(person)}
  className="truncate text-left text-sm font-medium text-white hover:text-pink-400"
>
  @{person.username}
</button>
