import { useEffect, useState } from "react";
import PrivacyToggle from "../../components/PrivacyToggle.jsx";
import FollowButton from "../../components/FollowButton.jsx";
import BlockButton from "../../components/BlockButton.jsx";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

export default function ProfilePage({
  projectSlug = "shizuka-lovebird",
  session,
  targetUserId = null, // null = own profile
  onOpenConnections,
  onStartDm,
  onProfileUpdated,
}) {
  const isOwnTarget = !targetUserId || String(targetUserId) === String(session.user?.id);

  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState("");
  const [savingBio, setSavingBio] = useState(false);

  async function loadProfile() {
    setLoading(true);
    setError("");
    try {
      const endpoint = isOwnTarget
        ? `${API_BASE}/api/projects/${projectSlug}/profile/me`
        : `${API_BASE}/api/projects/${projectSlug}/profile/${targetUserId}`;

      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to load profile (${res.status})`);
      }

      setProfile(data.profile);
      setPosts(data.posts || []);
      setBioDraft(data.profile?.bio || "");
    } catch (err) {
      setError(err.message);
      setProfile(null);
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfile();
  }, [projectSlug, targetUserId, session.token]);

  async function handleSaveBio(e) {
    e.preventDefault();
    setSavingBio(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectSlug}/profile/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ bio: bioDraft }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to update bio");
      }

      setProfile((prev) => ({ ...prev, bio: data.profile.bio }));
      setEditingBio(false);
      onProfileUpdated?.({ ...session.user, bio: data.profile.bio });
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingBio(false);
    }
  }

  function handlePrivacyChange(nextPrivate) {
    setProfile((prev) => (prev ? { ...prev, isPrivate: nextPrivate } : prev));
    onProfileUpdated?.({ ...session.user, isPrivate: nextPrivate });
  }

  if (loading) {
    return (
      <div className="p-6 text-center text-sm text-slate-400">
        Loading profile...
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-800/60 bg-rose-950/30 p-5 text-center text-sm text-rose-300">
        {error || "Profile unavailable"}
      </div>
    );
  }

  const isOwner = Boolean(profile.isOwner);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-4">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white">@{profile.username}</h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                  profile.isPrivate
                    ? "border border-amber-600/50 bg-amber-950/50 text-amber-300"
                    : "border border-emerald-600/50 bg-emerald-950/50 text-emerald-300"
                }`}
              >
                {profile.isPrivate ? "Private" : "Public"}
              </span>
            </div>

            {!editingBio ? (
              <p className="mt-2 text-sm text-slate-300">
                {profile.bio || "No bio added yet."}
              </p>
            ) : (
              <form onSubmit={handleSaveBio} className="mt-2.5 space-y-2">
                <textarea
                  rows={2}
                  maxLength={300}
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-pink-500"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingBio}
                    className="rounded-lg bg-pink-600 px-3 py-1 text-xs font-medium text-white hover:bg-pink-500 disabled:opacity-50"
                  >
                    {savingBio ? "Saving..." : "Save Bio"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBio(false);
                      setBioDraft(profile.bio || "");
                    }}
                    className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwner ? (
              <>
                <PrivacyToggle
                  projectSlug={projectSlug}
                  token={session.token}
                  isPrivate={Boolean(profile.isPrivate)}
                  onPrivacyChange={handlePrivacyChange}
                />
                {!editingBio && (
                  <button
                    type="button"
                    onClick={() => setEditingBio(true)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
                  >
                    Edit Bio
                  </button>
                )}
              </>
            ) : (
              <>
                <FollowButton
                  projectSlug={projectSlug}
                  token={session.token}
                  targetUserId={profile._id}
                  initialStatus={profile.followStatus || "none"}
                  onStatusChange={() => loadProfile()}
                />
                {onStartDm && (
                  <button
                    type="button"
                    onClick={() => onStartDm(profile)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:border-pink-500/60"
                  >
                    E2EE DM
                  </button>
                )}
                <BlockButton
                  projectSlug={projectSlug}
                  token={session.token}
                  targetUserId={profile._id}
                  initialBlocked={false}
                  onBlockChange={(nowBlocked) => {
                    if (nowBlocked) {
                      setError("You blocked this user.");
                      setProfile(null);
                    }
                  }}
                />
              </>
            )}
          </div>
        </div>

        {/* Stats Row */}
        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-800 pt-4 text-center">
          <div className="rounded-xl bg-slate-950/70 p-2.5">
            <p className="text-base font-bold text-white">{profile.stats?.posts ?? 0}</p>
            <p className="text-[11px] text-slate-400">Posts</p>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenConnections?.("followers", {
                id: profile._id,
                username: profile.username,
              })
            }
            className="rounded-xl bg-slate-950/70 p-2.5 transition hover:border-pink-500/40 border border-transparent"
          >
            <p className="text-base font-bold text-white">
              {profile.stats?.followers ?? 0}
            </p>
            <p className="text-[11px] text-slate-400">Followers</p>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenConnections?.("following", {
                id: profile._id,
                username: profile.username,
              })
            }
            className="rounded-xl bg-slate-950/70 p-2.5 transition hover:border-pink-500/40 border border-transparent"
          >
            <p className="text-base font-bold text-white">
              {profile.stats?.following ?? 0}
            </p>
            <p className="text-[11px] text-slate-400">Following</p>
          </button>
        </div>
      </section>

      {/* Posts Grid or Locked State */}
      {profile.locked ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center">
          <p className="text-sm font-medium text-white">This account is private</p>
          <p className="mt-1 text-xs text-slate-400">
            Follow @{profile.username} and get approved to view their posts.
          </p>
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-8 text-center text-xs text-slate-500">
          No visible posts yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {posts.map((post) => (
            <div
              key={post._id}
              className="group relative aspect-square overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
            >
              {post.mediaUrls?.[0] ? (
                <img
                  src={post.mediaUrls[0]}
                  alt={post.caption || "Post"}
                  className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full items-center justify-center p-3 text-xs text-slate-300">
                  {post.caption}
                </div>
              )}
              <span className="absolute right-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-slate-200">
                {post.visibility}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
