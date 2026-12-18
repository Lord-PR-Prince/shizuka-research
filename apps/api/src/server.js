import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import http from "http";
import mongoose from "mongoose";
import { Server } from "socket.io";

import { corsMiddleware, socketCorsOptions } from "./config/cors.js";
import { projectContext } from "./middleware/projectContext.js";
import { authMiddleware } from "./middleware/auth.js";

import projectsRoutes from "./routes/projects.routes.js";
import authRoutes from "./routes/auth.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import usersRoutes from "./routes/users.routes.js";
import followsRoutes from "./routes/follows.routes.js";
import commentsRoutes from "./routes/comments.routes.js";
import { registerChatSocket } from "./sockets/chat.socket.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set("trust proxy", 1);

app.use(corsMiddleware);
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    domain: "shizuka-research.in",
    dbConnected: mongoose.connection.readyState === 1,
  });
});

// Public hub registry (100 projects directory)
app.use("/api/projects", projectsRoutes);

// Project-scoped routes
app.use("/api/projects/:projectSlug/auth", projectContext, authRoutes);
app.use("/api/projects/:projectSlug/profile", projectContext, authMiddleware, profileRoutes);
app.use("/api/projects/:projectSlug/users", projectContext, authMiddleware, usersRoutes);
app.use("/api/projects/:projectSlug/follows", projectContext, authMiddleware, followsRoutes);
app.use(
  "/api/projects/:projectSlug/posts/:postId/comments",
  projectContext,
  authMiddleware,
  commentsRoutes
);

// Load posts.routes.js only if non-empty (avoids 0-byte crash on Render)
const postsRoutePath = path.join(__dirname, "routes/posts.routes.js");
if (fs.existsSync(postsRoutePath) && fs.statSync(postsRoutePath).size > 0) {
  const { default: postsRoutes } = await import("./routes/posts.routes.js");
  app.use("/api/projects/:projectSlug/posts", projectContext, authMiddleware, postsRoutes);
} else {
  console.warn("Skipping posts.routes.js because file is missing or 0 bytes.");
}

// Load uploads route (handles upload.routes.js or uploads.routes.js if present)
for (const fileName of ["upload.routes.js", "uploads.routes.js"]) {
  const uploadPath = path.join(__dirname, "routes", fileName);
  if (fs.existsSync(uploadPath) && fs.statSync(uploadPath).size > 0) {
    const { default: uploadsRoutes } = await import(`./routes/${fileName}`);
    app.use("/api/projects/:projectSlug/uploads", projectContext, authMiddleware, uploadsRoutes);
    break;
  }
}

// Global error handler
app.use((err, _req, res, _next) => {
  console.error("Server error:", err.message || err);
  const status = err.statusCode || 500;
  res.status(status).json({ error: err.message || "Internal server error" });
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: socketCorsOptions,
  transports: ["websocket", "polling"],
});

registerChatSocket(io);

async function start() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is required in environment variables");
  }

  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  console.log("MongoDB connected");

  const port = Number(process.env.PORT) || 10000;
  httpServer.listen(port, () => {
    console.log(`shizuka-research-api running on port ${port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
