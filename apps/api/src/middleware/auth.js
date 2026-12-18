import jwt from "jsonwebtoken";

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Missing Bearer token" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.projectSlug !== req.params.projectSlug) {
      return res.status(403).json({ error: "Token project scope mismatch" });
    }
    req.user = {
      id: payload.sub,
      projectSlug: payload.projectSlug,
      username: payload.username,
    };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}