const API_BASE = import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

async function request(projectSlug, path, body) {
  const res = await fetch(`${API_BASE}/api/projects/${projectSlug}/auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const authApi = {
  signup: (projectSlug, payload) => request(projectSlug, "/signup", payload),
  verifySignupOtp: (projectSlug, payload) => request(projectSlug, "/signup/verify-otp", payload),
  login: (projectSlug, payload) => request(projectSlug, "/login", payload),
  verifyLoginOtp: (projectSlug, payload) => request(projectSlug, "/login/verify-otp", payload),
  resendOtp: (projectSlug, payload) => request(projectSlug, "/resend-otp", payload),
};