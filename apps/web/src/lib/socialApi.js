const API_BASE =
  import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

async function socialRequest(projectSlug, token, path, options = {}) {
  const res = await fetch(`${API_BASE}/api/projects/${projectSlug}/users${path}`, {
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

export const socialApi = {
  searchUsers: (projectSlug, token, q) =>
    socialRequest(projectSlug, token, `/search?q=${encodeURIComponent(q)}&limit=25`),
  blockUser: (projectSlug, token, targetUserId) =>
    socialRequest(projectSlug, token, `/${targetUserId}/block`, { method: "POST" }),
  unblockUser: (projectSlug, token, targetUserId) =>
    socialRequest(projectSlug, token, `/${targetUserId}/block`, { method: "DELETE" }),
  getBlockedUsers: (projectSlug, token) =>
    socialRequest(projectSlug, token, "/blocks"),
  getFollowers: (projectSlug, token, targetUserId) =>
    socialRequest(projectSlug, token, `/${targetUserId}/followers`),
  getFollowing: (projectSlug, token, targetUserId) =>
    socialRequest(projectSlug, token, `/${targetUserId}/following`),
};
