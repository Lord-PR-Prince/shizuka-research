const API_BASE =
  import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

export async function searchProjectUsers(projectSlug, token, query) {
  const res = await fetch(
    `${API_BASE}/api/projects/${projectSlug}/users/search?q=${encodeURIComponent(query)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Search failed");
  return data.users || [];
}