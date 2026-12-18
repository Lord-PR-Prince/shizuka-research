const API_BASE =
  import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

export async function fetchActiveProjects({ q = "", page = 1, limit = 100 } = {}) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  params.set("page", String(page));
  params.set("limit", String(limit));

  const res = await fetch(`${API_BASE}/api/projects?${params.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Failed to load projects (${res.status})`);
  }
  return data;
}

export async function fetchProjectMeta(projectSlug) {
  const res = await fetch(`${API_BASE}/api/projects/${encodeURIComponent(projectSlug)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Project '${projectSlug}' unavailable`);
  }
  return data.project;
}

