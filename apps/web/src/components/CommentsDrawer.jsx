import { useEffect, useState } from "react";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

export default function CommentsDrawer({
  projectSlug = "shizuka-lovebird",
  token,
  viewerId,
  post, // { _id, authorId, caption }
  open,
  onClose,
}) {
  const [comments, setComments] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");

  const postId = post?._id;
  const postOwnerId = String(post?.authorId?._id || post?.authorId || "");

  useEffect(() => {
    if (!open || !postId) return;

    let cancelled = false;
    async function loadComments() {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(
          `${API_BASE}/api/projects/${projectSlug}/posts/${postId}/comments`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Failed to load comments (${res.status})`);
        }
        if (!cancelled) setComments(data.comments || []);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadComments();
    return () => {
      cancelled = true;
    };
  }, [open, postId, projectSlug, token]);

  async function handleAddComment(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !postId) return;

    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(
        `${API_BASE}/api/projects/${projectSlug}/posts/${postId}/comments`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ body: text }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to post comment");
      }

      setComments((prev) => [...prev, data.comment]);
      setDraft("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(commentId) {
    if (!postId) return;
    setDeletingId(commentId);
    setError("");
    try {
      const res = await fetch(
        `${API_BASE}/api/projects/${projectSlug}/posts/${postId}/comments/${commentId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete comment");
      }
      setComments((prev) => prev.filter((c) => c._id !== commentId));
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId("");
    }
  }

  if (!open || !post) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-950 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-pink-400">
              @{post.authorId?.username || "post"}
            </p>
            <h2 className="truncate text-sm font-semibold text-white">
              Comments ({comments.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2.5 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {loading ? (
            <p className="text-xs text-slate-400">Loading comments...</p>
          ) : comments.length === 0 ? (
            <p className="text-sm text-slate-500">No comments yet. Start the thread.</p>
          ) : (
            comments.map((comment) => {
              const commentAuthorId = String(
                comment.authorId?._id || comment.authorId || ""
              );
              const canDelete =
                commentAuthorId === String(viewerId) ||
                postOwnerId === String(viewerId);

              return (
                <div
                  key={comment._id}
                  className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-pink-300">
                      @{comment.authorId?.username || "user"}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        disabled={deletingId === comment._id}
                        onClick={() => handleDelete(comment._id)}
                        className="text-[11px] text-slate-400 hover:text-rose-400 disabled:opacity-50"
                      >
                        {deletingId === comment._id ? "Deleting..." : "Delete"}
                      </button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-200">
                    {comment.body}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {error && <p className="px-4 pb-1 text-xs text-rose-400">{error}</p>}

        <form
          onSubmit={handleAddComment}
          className="flex gap-2 border-t border-slate-800 p-3.5"
        >
          <input
            type="text"
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a comment..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-pink-500"
          />
          <button
            type="submit"
            disabled={submitting || !draft.trim()}
            className="rounded-xl bg-pink-600 px-4 py-2 text-xs font-medium text-white hover:bg-pink-500 disabled:opacity-50"
          >
            {submitting ? "Posting..." : "Post"}
          </button>
        </form>
      </div>
    </div>
  );
}
