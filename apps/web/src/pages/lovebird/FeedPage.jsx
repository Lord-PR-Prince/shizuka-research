import { useEffect, useState } from "react";
import { lovebirdApi } from "../../lib/lovebirdApi.js";
import FollowButton from "../../components/FollowButton.jsx";
import PrivacyToggle from "../../components/PrivacyToggle.jsx";
import FollowRequestsDrawer from "../../components/FollowRequestsDrawer.jsx";

export default function FeedPage({ projectSlug = "shizuka-lovebird", session, onLogout }) {
  const [posts, setPosts] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isPrivate, setIsPrivate] = useState(Boolean(session.user?.isPrivate));
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  const [caption, setCaption] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [visibility, setVisibility] = useState("followers");
  const [posting, setPosting] = useState(false);

  async function fetchFeed(cursor = null, append = false) {
    append ? setLoadingMore(true) : setLoading(true);
    try {
      const data = await lovebirdApi.getFeed(projectSlug, session.token, cursor);
      setPosts((prev) => (append ? [...prev, ...(data.posts || [])] : data.posts || []));
      setNextCursor(data.nextCursor || null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  async function fetchPendingCount() {
    try {
      const res = await lovebirdApi.getIncomingRequests(projectSlug, session.token);
      setPendingCount((res.requests || []).length);
    } catch {
      // Ignore badge error on initial load
    }
  }

  useEffect(() => {
    fetchFeed(null, false);
    fetchPendingCount();
  }, [projectSlug]);

  async function handleCreatePost(e) {
    e.preventDefault();
    if (!mediaUrl.trim()) return;
    setPosting(true);
    try {
      await lovebirdApi.createPost(projectSlug, session.token, {
        caption: caption.trim(),
        mediaUrls: [mediaUrl.trim()],
        visibility,
      });
      setCaption("");
      setMediaUrl("");
      await fetchFeed(null, false);
    } catch (err) {
      alert(err.message);
    } finally {
      setPosting(false);
    }
  }

  async function handleLike(postId) {
    try {
      const res = await lovebirdApi.toggleLike(projectSlug, session.token, postId);
      setPosts((prev) =>
        prev.map((p) => {
          if (p._id !== postId) return p;
          const currentLikes = p.likes || [];
          const nextLikes = res.liked
            ? [...currentLikes, session.user.id]
            : currentLikes.filter((id) => String(id) !== String(session.user.id));
          return { ...p, likes: nextLikes };
        })
      );
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="font-mono text-[11px] text-pink-400">shizuka-research.in</p>
            <h1 className="text-lg font-bold text-white">{projectSlug}</h1>
          </div>

          <div className="flex items-center gap-2">
            <PrivacyToggle
              projectSlug={projectSlug}
              token={session.token}
              isPrivate={isPrivate}
              onPrivacyChange={setIsPrivate}
            />

            <button
              type="button"
              onClick={() => setRequestsOpen(true)}
              className="relative rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium hover:border-pink-500/60"
            >
              Requests
              {pendingCount > 0 && (
                <span className="ml-1.5 rounded-full bg-pink-600 px-1.5 py-0.5 text-[10px] text-white">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-slate-800 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
        <form
          onSubmit={handleCreatePost}
          className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
        >
          <p className="text-xs font-medium text-slate-300">
            Posting as @{session.user?.username}
          </p>
          <input
            type="url"
            required
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            placeholder="Media URL (Cloudinary / S3 image link)"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
          />
          <textarea
            rows={2}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Write a caption..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
          />
          <div className="flex items-center justify-between gap-3">
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="followers">Followers Only</option>
              <option value="public">Public</option>
              <option value="private">Only Me</option>
            </select>

            <button
              type="submit"
              disabled={posting}
              className="rounded-lg bg-pink-600 px-4 py-2 text-xs font-medium text-white hover:bg-pink-500 disabled:opacity-50"
            >
              {posting ? "Publishing..." : "Share Post"}
            </button>
          </div>
        </form>

        {loading ? (
          <p className="text-center text-sm text-slate-400">Loading feed...</p>
        ) : posts.length === 0 ? (
          <p className="text-center text-sm text-slate-500">No posts visible yet.</p>
        ) : (
          <div className="space-y-5">
            {posts.map((post) => {
              const authorId = post.authorId?._id || post.authorId;
              const isOwnPost = String(authorId) === String(session.user?.id);
              const liked = (post.likes || []).some(
                (id) => String(id) === String(session.user?.id)
              );

              return (
                <article
                  key={post._id}
                  className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"
                >
                  <div className="flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-white">
                        @{post.authorId?.username || "user"}
                      </p>
                      <p className="text-[11px] uppercase tracking-wide text-slate-400">
                        {post.visibility}
                      </p>
                    </div>

                    {!isOwnPost && (
                      <FollowButton
                        projectSlug={projectSlug}
                        token={session.token}
                        targetUserId={authorId}
                        initialStatus="accepted"
                      />
                    )}
                  </div>

                  {post.mediaUrls?.[0] && (
                    <img
                      src={post.mediaUrls[0]}
                      alt={post.caption || "Post media"}
                      className="max-h-[460px] w-full bg-slate-950 object-cover"
                    />
                  )}

                  <div className="space-y-2 p-4">
                    <button
                      type="button"
                      onClick={() => handleLike(post._id)}
                      className={`text-xs font-medium ${
                        liked ? "text-pink-400" : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {liked ? "Liked" : "Like"} ({post.likes?.length || 0})
                    </button>
                    {post.caption && (
                      <p className="text-sm text-slate-200">{post.caption}</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {nextCursor && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => fetchFeed(nextCursor, true)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              {loadingMore ? "Loading..." : "Load More"}
            </button>
          </div>
        )}
      </main>

      <FollowRequestsDrawer
        projectSlug={projectSlug}
        token={session.token}
        open={requestsOpen}
        onClose={() => setRequestsOpen(false)}
        onCountChange={setPendingCount}
      />
    </div>
  );
}







import PostMediaUploader from "../../components/PostMediaUploader.jsx";

// Inside FeedPage form:


/*import CommentsDrawer from "../../components/CommentsDrawer.jsx";

// State inside FeedPage:
const [activeCommentPost, setActiveCommentPost] = useState(null);

// Inside each post card action bar:
<div className="flex items-center gap-4">
  <button
    type="button"
    onClick={() => handleLike(post._id)}
    className={`text-xs font-medium ${
      liked ? "text-pink-400" : "text-slate-300 hover:text-white"
    }`}
  >
    {liked ? "Liked" : "Like"} ({post.likes?.length || 0})
  </button>

  <button
    type="button"
    onClick={() => setActiveCommentPost(post)}
    className="text-xs font-medium text-slate-300 hover:text-white"
  >
    Comments
  </button>
</div>

// At bottom of FeedPage JSX:
<CommentsDrawer
  projectSlug={projectSlug}
  token={session.token}
  viewerId={session.user?.id}
  post={activeCommentPost}
  open={Boolean(activeCommentPost)}
  onClose={() => setActiveCommentPost(null)}
/>
*/