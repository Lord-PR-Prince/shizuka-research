import { useState } from "react";
import { lovebirdApi } from "../lib/lovebirdApi.js";

export default function FollowButton({
  projectSlug,
  token,
  targetUserId,
  initialStatus = "none", // "none" | "pending" | "accepted"
  onStatusChange,
}) {
  const [status, setStatus] = useState(initialStatus);
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    try {
      if (status === "accepted" || status === "pending") {
        await lovebirdApi.unfollowUser(projectSlug, token, targetUserId);
        setStatus("none");
        onStatusChange?.("none");
      } else {
        const res = await lovebirdApi.followUser(projectSlug, token, targetUserId);
        const nextStatus = res.follow?.status || "accepted";
        setStatus(nextStatus);
        onStatusChange?.(nextStatus);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  }

  const label =
    loading
      ? "Updating..."
      : status === "accepted"
      ? "Following"
      : status === "pending"
      ? "Requested"
      : "Follow";

  const style =
    status === "accepted"
      ? "border border-slate-600 bg-slate-800 text-white hover:bg-rose-950/60 hover:border-rose-700"
      : status === "pending"
      ? "border border-amber-500/50 bg-amber-950/40 text-amber-300"
      : "bg-pink-600 text-white hover:bg-pink-500";

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handleClick}
      className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${style}`}
    >
      {label}
    </button>
  );
}