import { io } from "socket.io-client";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

export function createProjectSocket(projectSlug, token) {
  return io(API_BASE, {
    auth: { token, projectSlug },
    transports: ["websocket", "polling"],
  });
}