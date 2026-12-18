import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Follow from "../models/Follow.js";
import Block from "../models/Block.js";
import {
  escapeRegex,
  getExcludedUserIds,
  isBlockedEitherWay,
} from "../services/social.service.js";

const router = express.Router({ mergeParams: true });

// Search users in project (excludes self + mutual blocks)
router.get("/search", async (req, res) => {
  const { projectSlug } = req.params;
  const viewerId = req.user.id;
  const q = String(req.query.q || "").trim().toLowerCase();
  const limit = Math.min(Number(req.query.limit) || 20, 50);

  if (!q) {
    return res.json({ users: [] });
  }

  const excludedIds = await getExcludedUserIds(projectSlug, viewerId);
  const regex = new RegExp(escapeRegex(q), "i");

  const users = await User.find({
    projectSlug,
    emailVerified: true,
    _id: { $nin: excludedIds },
    $or: [{ username: regex }, { bio: regex }],
  })
    .select("username bio isPrivate publicKeyJwk")
    .limit(limit)
    .lean();

  const targetIds = users.map((u) => u._id);

  // Attach outgoing & incoming follow state for FollowButton UI
  const [outgoing, incoming] = await Promise.all([
    Follow.find({
      projectSlug,
      followerId: viewerId,
      followingId: { $in: targetIds },
    }).lean(),
    Follow.find({
      projectSlug,
      followerId: { $in: targetIds },
      followingId: viewerId,
      status: "accepted",
    }).lean(),
  ]);

  const outgoingMap = new Map(outgoing.map((f) => [String(f.followingId), f.status]));
  const incomingSet = new Set(incoming.map((f) => String(f.followerId)));

  const results = users.map((u) => ({
    ...u,
    followStatus: outgoingMap.get(String(u._id)) || "none",
    followsViewer: incomingSet.has(String(u._id)),
  }));

  res.json({ users: results });
});

// List users blocked by current user
router.get("/blocks", async (req, res) => {
  const { projectSlug } = req.params;
  const blocks = await Block.find({ projectSlug, blockerId: req.user.id })
    .populate("blockedId", "username bio isPrivate")
    .sort({ createdAt: -1 })
    .lean();

  res.json({ blocks });
});

// Block a user + sever existing follows in both directions
router.post("/:targetUserId/block", async (req, res) => {
  const { projectSlug, targetUserId } = req.params;
  const blockerId = req.user.id;

  if (!mongoose.isValidObjectId(targetUserId)) {
    return res.status(400).json({ error: "Invalid targetUserId" });
  }
  if (String(blockerId) === String(targetUserId)) {
    return res.status(400).json({ error: "Cannot block yourself" });
  }

  const target = await User.findOne({ _id: targetUserId, projectSlug }).select("_id");
  if (!target) {
    return res.status(404).json({ error: "User not found in this project" });
  }

  const block = await Block.findOneAndUpdate(
    { projectSlug, blockerId, blockedId: targetUserId },
    { $setOnInsert: { projectSlug, blockerId, blockedId: targetUserId } },
    { upsert: true, new: true }
  );

  await Follow.deleteMany({
    projectSlug,
    $or: [
      { followerId: blockerId, followingId: targetUserId },
      { followerId: targetUserId, followingId: blockerId },
    ],
  });

  res.status(201).json({ blocked: true, block });
});

// Unblock a user
router.delete("/:targetUserId/block", async (req, res) => {
  const { projectSlug, targetUserId } = req.params;

  if (!mongoose.isValidObjectId(targetUserId)) {
    return res.status(400).json({ error: "Invalid targetUserId" });
  }

  await Block.findOneAndDelete({
    projectSlug,
    blockerId: req.user.id,
    blockedId: targetUserId,
  });

  res.json({ blocked: false });
});

// Followers list (respects account privacy + bidirectional blocks)
router.get("/:targetUserId/followers", async (req, res) => {
  const { projectSlug, targetUserId } = req.params;
  const viewerId = req.user.id;

  if (!mongoose.isValidObjectId(targetUserId)) {
    return res.status(400).json({ error: "Invalid targetUserId" });
  }

  const target = await User.findOne({ _id: targetUserId, projectSlug }).select("isPrivate");
  if (!target) return res.status(404).json({ error: "User not found" });

  if (String(viewerId) !== String(targetUserId)) {
    if (await isBlockedEitherWay(projectSlug, viewerId, targetUserId)) {
      return res.status(403).json({ error: "Unavailable" });
    }
    if (target.isPrivate) {
      const canSee = await Follow.exists({
        projectSlug,
        followerId: viewerId,
        followingId: targetUserId,
        status: "accepted",
      });
      if (!canSee) {
        return res.status(403).json({ error: "Followers list is private", locked: true });
      }
    }
  }

  const excludedIds = await getExcludedUserIds(projectSlug, viewerId);
  const rows = await Follow.find({
    projectSlug,
    followingId: targetUserId,
    status: "accepted",
    followerId: { $nin: excludedIds.filter((id) => id !== String(viewerId)) },
  })
    .populate("followerId", "username bio isPrivate publicKeyJwk")
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    followers: rows.map((r) => r.followerId).filter(Boolean),
  });
});

// Following list (respects account privacy + bidirectional blocks)
router.get("/:targetUserId/following", async (req, res) => {
  const { projectSlug, targetUserId } = req.params;
  const viewerId = req.user.id;

  if (!mongoose.isValidObjectId(targetUserId)) {
    return res.status(400).json({ error: "Invalid targetUserId" });
  }

  const target = await User.findOne({ _id: targetUserId, projectSlug }).select("isPrivate");
  if (!target) return res.status(404).json({ error: "User not found" });

  if (String(viewerId) !== String(targetUserId)) {
    if (await isBlockedEitherWay(projectSlug, viewerId, targetUserId)) {
      return res.status(403).json({ error: "Unavailable" });
    }
    if (target.isPrivate) {
      const canSee = await Follow.exists({
        projectSlug,
        followerId: viewerId,
        followingId: targetUserId,
        status: "accepted",
      });
      if (!canSee) {
        return res.status(403).json({ error: "Following list is private", locked: true });
      }
    }
  }

  const excludedIds = await getExcludedUserIds(projectSlug, viewerId);
  const rows = await Follow.find({
    projectSlug,
    followerId: targetUserId,
    status: "accepted",
    followingId: { $nin: excludedIds.filter((id) => id !== String(viewerId)) },
  })
    .populate("followingId", "username bio isPrivate publicKeyJwk")
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    following: rows.map((r) => r.followingId).filter(Boolean),
  });
});

export default router;

// Validate public-only ECDH P-256 JWK (never accept private 'd' field)
function sanitizePublicKeyJwk(jwk) {
  if (
    !jwk ||
    typeof jwk !== "object" ||
    jwk.kty !== "EC" ||
    jwk.crv !== "P-256" ||
    typeof jwk.x !== "string" ||
    typeof jwk.y !== "string" ||
    "d" in jwk
  ) {
    return null;
  }

  return {
    kty: "EC",
    crv: "P-256",
    x: jwk.x,
    y: jwk.y,
    ext: true,
    key_ops: Array.isArray(jwk.key_ops) ? jwk.key_ops : [],
  };
}

// Sync authenticated user's E2EE public key after backup import or key rotation
router.patch("/public-key", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const sanitized = sanitizePublicKeyJwk(req.body?.publicKeyJwk);

    if (!sanitized) {
      return res.status(400).json({
        error: "Invalid ECDH P-256 publicKeyJwk (or private field detected)",
      });
    }

    const updated = await User.findOneAndUpdate(
      { _id: req.user.id, projectSlug },
      { $set: { publicKeyJwk: sanitized } },
      { new: true }
    ).select("_id projectSlug username email isPrivate publicKeyJwk updatedAt");

    if (!updated) {
      return res.status(404).json({ error: "User not found in this project" });
    }

    return res.json({
      synced: true,
      user: updated,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to sync public key" });
  }
});
