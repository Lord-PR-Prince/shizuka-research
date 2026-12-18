import authRoutes from "./routes/auth.routes.js";
import { projectContext } from "./middleware/projectContext.js";

app.use("/api/projects/:projectSlug/auth", projectContext, authRoutes);
import usersRoutes from "./routes/users.routes.js";
import { projectContext } from "./middleware/projectContext.js";
import { authMiddleware } from "./middleware/auth.js";

app.use(
  "/api/projects/:projectSlug/users",
  projectContext,
  authMiddleware,
  usersRoutes
);
import http from "http";
import { Server } from "socket.io";
import { registerChatSocket } from "./sockets/chat.socket.js";

{
  
};

registerChatSocket(io);

const PORT = process.env.PORT || 10000;
httpServer.listen(PORT, () => console.log(`API + Socket.IO listening on ${PORT}`));

import express from "express";
import http from "http";
import { Server } from "socket.io";
import { corsMiddleware, socketCorsOptions } from "./config/cors.js";
import { registerChatSocket } from "./sockets/chat.socket.js";

const app = express();
app.use(corsMiddleware);
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", domain: "shizuka-research.in" });
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: socketCorsOptions,
  transports: ["websocket", "polling"],
});

registerChatSocket(io);

import usersRoutes from "./routes/users.routes.js";
import { projectContext } from "./middleware/projectContext.js";
import { authMiddleware } from "./middleware/auth.js";

app.use(
  "/api/projects/:projectSlug/users",
  projectContext,
  authMiddleware,
  usersRoutes
);



import uploadsRoutes from "./routes/uploads.routes.js";
import { projectContext } from "./middleware/projectContext.js";
import { authMiddleware } from "./middleware/auth.js";

app.use(
  "/api/projects/:projectSlug/uploads",
  projectContext,
  authMiddleware,
  uploadsRoutes
);



import profileRoutes from "./routes/profile.routes.js";
import { projectContext } from "./middleware/projectContext.js";
import { authMiddleware } from "./middleware/auth.js";

app.use(
  "/api/projects/:projectSlug/profile",
  projectContext,
  authMiddleware,
  profileRoutes
);



import commentsRoutes from "./routes/comments.routes.js";
import { projectContext } from "./middleware/projectContext.js";
import { authMiddleware } from "./middleware/auth.js";

app.use(
  "/api/projects/:projectSlug/posts/:postId/comments",
  projectContext,
  authMiddleware,
  commentsRoutes
);

import projectsRoutes from "./routes/projects.routes.js";
import { projectContext } from "./middleware/projectContext.js";
import { authMiddleware } from "./middleware/auth.js";

// Public hub registry endpoints
app.use("/api/projects", projectsRoutes);

// Project-scoped authenticated routes (shizuka-lovebird + future 99 projects)
app.use("/api/projects/:projectSlug/auth", projectContext, authRoutes);
app.use("/api/projects/:projectSlug/profile", projectContext, authMiddleware, profileRoutes);
app.use("/api/projects/:projectSlug/users", projectContext, authMiddleware, usersRoutes);
app.use("/api/projects/:projectSlug/follows", projectContext, authMiddleware, followsRoutes);
app.use("/api/projects/:projectSlug/posts", projectContext, authMiddleware, postsRoutes);
app.use("/api/projects/:projectSlug/uploads", projectContext, authMiddleware, uploadsRoutes);
