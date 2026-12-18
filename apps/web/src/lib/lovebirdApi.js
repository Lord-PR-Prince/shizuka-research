const API_BASE = import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

async function lovebirdRequest(projectSlug, token, path, options = {}) {
  const res = await fetch(`${API_BASE}/api/projects/${projectSlug}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const lovebirdApi = {
  getFeed: (projectSlug, token, cursor = null) =>
    lovebirdRequest(
      projectSlug,
      token,
      `/posts/feed?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`
    ),
  createPost: (projectSlug, token, payload) =>
    lovebirdRequest(projectSlug, token, "/posts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggleLike: (projectSlug, token, postId) =>
    lovebirdRequest(projectSlug, token, `/posts/${postId}/like`, { method: "POST" }),
  setPrivacy: (projectSlug, token, isPrivate) =>
    lovebirdRequest(projectSlug, token, "/follows/privacy", {
      method: "PATCH",
      body: JSON.stringify({ isPrivate }),
    }),
  followUser: (projectSlug, token, targetUserId) =>
    lovebirdRequest(projectSlug, token, `/follows/${targetUserId}/follow`, { method: "POST" }),
  unfollowUser: (projectSlug, token, targetUserId) =>
    lovebirdRequest(projectSlug, token, `/follows/${targetUserId}/follow`, { method: "DELETE" }),
  getIncomingRequests: (projectSlug, token) =>
    lovebirdRequest(projectSlug, token, "/follows/requests/incoming"),
  approveRequest: (projectSlug, token, requestId) =>
    lovebirdRequest(projectSlug, token, `/follows/requests/${requestId}/approve`, {
      method: "POST",
    }),
  rejectRequest: (projectSlug, token, requestId) =>
    lovebirdRequest(projectSlug, token, `/follows/requests/${requestId}/reject`, {
      method: "POST",
    }),
};