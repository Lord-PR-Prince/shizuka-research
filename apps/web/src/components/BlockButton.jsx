import { useState } from "react";
import { socialApi } from "../lib/socialApi.js";

export default function BlockButton({
  projectSlug,
  token,
  targetUserId,
  initialBlocked = false,
  onBlockChange,
}) {
  const [blocked, setBlocked] = useState(initialBlocked);
  const [loading, setLoading] = useState(false);

  async function handleToggle() {
    setLoading(true);
    try {
      if (blocked) {
        await socialApi.unblockUser(projectSlug, token, targetUserId);
        setBlocked(false);
        onBlockChange?.(false);
      } else {
        await socialApi.blockUser(projectSlug, token, targetUserId);
        setBlocked(true);
        onBlockChange?.(true);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handleToggle}
      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
        blocked
          ? "border border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700"
          : "border border-rose-800/70 bg-rose-950/50 text-rose-300 hover:bg-rose-900/70"
      }`}
    >
      {loading ? "Updating..." : blocked ? "Unblock" : "Block"}
    </button>
  );
}

