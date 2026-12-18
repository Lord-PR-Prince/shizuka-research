import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Message from "../models/Message.js";
import User from "../models/User.js";
import Project from "../models/Project.js";
import { isBlockedEitherWay } from "../services/social.service.js";

function dmRoom(projectSlug, userId) {
  return `project:${projectSlug}:user:${userId}`;
}

function publicRoom(projectSlug) {
  return `project:${projectSlug}:public`;
}

export function registerChatSocket(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const projectSlug = String(socket.handshake.auth?.projectSlug || "")
      .toLowerCase()
      .trim();

    if (!token || !projectSlug) {
      return next(new Error("Missing auth token or projectSlug"));
    }

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      if (payload.projectSlug !== projectSlug) {
        return next(new Error("Token project scope mismatch"));
      }
      socket.user = {
        id: String(payload.sub),
        projectSlug,
        username: payload.username,
      };
      return next();
    } catch {
      return next(new Error("Invalid or expired socket token"));
    }
  });

  io.on("connection", async (socket) => {
    const { id: userId, projectSlug, username } = socket.user;

    const project = await Project.findOne({ slug: projectSlug, isActive: true }).lean();
    if (!project) {
      socket.disconnect(true);
      return;
    }

    socket.join(dmRoom(projectSlug, userId));
    socket.join(publicRoom(projectSlug));

    // Send recent public channel history
    socket.on("public:history", async (_, ack) => {
      try {
        const docs = await Message.find({ projectSlug, channelType: "public" })
          .populate("senderId", "username")
          .sort({ createdAt: -1 })
          .limit(40)
          .lean();
        ack?.({ ok: true, messages: docs.reverse() });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    // Send public channel message
    socket.on("public:send", async (payload, ack) => {
      try {
        const text = String(payload?.plaintext || "").trim();
        if (!text || text.length > 2000) {
          return ack?.({ ok: false, error: "Message must be 1-2000 chars" });
        }

        const msg = await Message.create({
          projectSlug,
          channelType: "public",
          senderId: userId,
          plaintext: text,
        });

        const out = {
          _id: msg._id,
          projectSlug,
          channelType: "public",
          senderId: { _id: userId, username },
          plaintext: text,
          createdAt: msg.createdAt,
        };

        io.to(publicRoom(projectSlug)).emit("public:message", out);
        ack?.({ ok: true, message: out });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    // Fetch DM history with a peer (checks mutual block)
    socket.on("dm:history", async (payload, ack) => {
      try {
        const peerId = String(payload?.peerId || "");
        if (!mongoose.isValidObjectId(peerId)) {
          return ack?.({ ok: false, error: "Invalid peerId" });
        }
        if (await isBlockedEitherWay(projectSlug, userId, peerId)) {
          return ack?.({ ok: false, error: "Messaging unavailable due to block" });
        }

        const docs = await Message.find({
          projectSlug,
          channelType: "dm",
          $or: [
            { senderId: userId, recipientId: peerId },
            { senderId: peerId, recipientId: userId },
          ],
        })
          .sort({ createdAt: -1 })
          .limit(60)
          .lean();

        ack?.({ ok: true, messages: docs.reverse() });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    // Relay encrypted DM (server never sees plaintext)
    socket.on("dm:send", async (payload, ack) => {
      try {
        const recipientId = String(payload?.recipientId || "");
        const ciphertext = String(payload?.ciphertext || "");
        const iv = String(payload?.iv || "");
        const senderPublicKeyJwk = payload?.senderPublicKeyJwk;

        if (!mongoose.isValidObjectId(recipientId)) {
          return ack?.({ ok: false, error: "Invalid recipientId" });
        }
        if (!ciphertext || !iv || !senderPublicKeyJwk?.x || !senderPublicKeyJwk?.y) {
          return ack?.({ ok: false, error: "Missing E2EE payload fields" });
        }
        if (await isBlockedEitherWay(projectSlug, userId, recipientId)) {
          return ack?.({ ok: false, error: "Cannot message blocked user" });
        }

        const recipientExists = await User.exists({ _id: recipientId, projectSlug });
        if (!recipientExists) {
          return ack?.({ ok: false, error: "Recipient not found in project" });
        }

        const msg = await Message.create({
          projectSlug,
          channelType: "dm",
          senderId: userId,
          recipientId,
          ciphertext,
          iv,
          senderPublicKeyJwk,
        });

        const out = {
          _id: msg._id,
          projectSlug,
          channelType: "dm",
          senderId: userId,
          senderUsername: username,
          recipientId,
          ciphertext,
          iv,
          senderPublicKeyJwk,
          createdAt: msg.createdAt,
        };

        io.to(dmRoom(projectSlug, recipientId)).emit("dm:message", out);
        if (recipientId !== userId) {
          io.to(dmRoom(projectSlug, userId)).emit("dm:message", out);
        }
        ack?.({ ok: true, message: out });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });
  });
}