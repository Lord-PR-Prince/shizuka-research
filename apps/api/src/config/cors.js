import cors from "cors";

export function parseAllowedOrigins() {
  const raw =
    process.env.ALLOWED_ORIGINS ||
    "https://shizuka-research.in,https://www.shizuka-research.in";

  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function isOriginAllowed(origin) {
  if (!origin) return true; // Health checks / server-to-server requests
  const normalized = origin.trim().replace(/\/+$/, "");
  const exactAllowlist = parseAllowedOrigins();

  if (exactAllowlist.includes(normalized)) {
    return true;
  }

  if (process.env.ALLOW_PROJECT_SUBDOMAINS === "true") {
    return /^https:\/\/[a-z0-9-]+\.shizuka-research\.in$/i.test(normalized);
  }

  return false;
}

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Project-Slug"],
});

export const socketCorsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Socket CORS blocked for origin: ${origin}`));
  },
  credentials: true,
};