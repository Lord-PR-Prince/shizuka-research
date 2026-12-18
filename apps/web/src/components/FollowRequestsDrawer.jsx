import { useEffect, useState } from "react";
import { lovebirdApi } from "../lib/lovebirdApi.js";

export default function FollowRequestsDrawer({
  projectSlug,
  token,
  open,
  onClose,
  onCountChange,
}) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");

  async function loadRequests() {
    setLoading(true);
    try {
      const res = await lovebirdApi.getIncomingRequests(projectSlug, token);
      const list = res.requests || [];
      setRequests(list);
      onCountChange?.(list.length);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) loadRequests();
  }, [open, projectSlug]);

  async function act(requestId, action) {
    setBusyId(requestId);
    try {
      if (action === "approve") {
        await lovebirdApi.approveRequest(projectSlug, token, requestId);
      } else {
        await lovebirdApi.rejectRequest(projectSlug, token, requestId);
      }
      setRequests((prev) => {
        const next = prev.filter((r) => r._id !== requestId);
        onCountChange?.(next.length);
        return next;
      });
    } catch (err) {
      alert(err.message);
    } finally {
      setBusyId("");
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-sm flex-col border-l border-slate-800 bg-slate-950 p-5 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-base font-semibold">Follow Requests</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            Close
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
          {loading ? (
            <p className="text-sm text-slate-400">Loading requests...</p>
          ) : requests.length === 0 ? (
            <p className="text-sm text-slate-500">No pending follow requests.</p>
          ) : (
            requests.map((req) => (
              <div
                key={req._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">
                    @{req.followerId?.username || "user"}
                  </p>
                  <p className="truncate text-xs text-slate-400">
                    {req.followerId?.bio || "Wants to follow you"}
                  </p>
                </div>

                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === req._id}
                    onClick={() => act(req._id, "approve")}
                    className="rounded-lg bg-pink-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-pink-500 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req._id}
                    onClick={() => act(req._id, "reject")}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}