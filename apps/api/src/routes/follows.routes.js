import express from "express";
import mongoose from "mongoose";
import Follow from "../models/Follow.js";
import User from "../models/User.js";

const router = express.Router({ mergeParams: true });

// Toggle / update account privacy (public <-> private)
router.patch("/privacy", async (req, res) => {
  const { projectSlug } = req.params;
  const userId = req.user.id;
  const { isPrivate } = req.body;

  if (typeof isPrivate !== "boolean") {
    return res.status(400).json({ error: "isPrivate must be boolean" });
  }

  const user = await User.findOneAndUpdate(
    { _id: userId, projectSlug },
    { $set: { isPrivate } },
    { new: true }
  ).select("username isPrivate");

  // Public hone par pending requests ko auto-accept karna ho to:
  if (!isPrivate) {
    await Follow.updateMany(
      { projectSlug, followingId: userId, status: "pending" },
      { $set: { status: "accepted" } }
    );
  }

  res.json({ user });
});

// Send follow request or direct follow
router.post("/:targetUserId/follow", async (req, res) => {
  const { projectSlug, targetUserId } = req.params;
  const followerId = req.user.id;

  if (!mongoose.isValidObjectId(targetUserId)) {
    return res.status(400).json({ error: "Invalid target user" });
  }
  if (String(followerId) === String(targetUserId)) {
    return res.status(400).json({ error: "Cannot follow yourself" });
  }

  const targetUser = await User.findOne({ _id: targetUserId, projectSlug }).select("isPrivate");
  if (!targetUser) {
    return res.status(404).json({ error: "User not found in this project" });
  }

  const existing = await Follow.findOne({ projectSlug, followerId, followingId: targetUserId });
  if (existing) {
    return res.json({ follow: existing });
  }

  const status = targetUser.isPrivate ? "pending" : "accepted";
  const follow = await Follow.create({
    projectSlug,
    followerId,
    followingId: targetUserId,
    status,
  });

  res.status(201).json({ follow });
});

// Unfollow or cancel pending request
router.delete("/:targetUserId/follow", async (req, res) => {
  const { projectSlug, targetUserId } = req.params;
  const followerId = req.user.id;

  await Follow.findOneAndDelete({
    projectSlug,
    followerId,
    followingId: targetUserId,
  });

  res.json({ unfollowed: true });
});

// Incoming pending follow requests (for current user)
router.get("/requests/incoming", async (req, res) => {
  const { projectSlug } = req.params;
  const requests = await Follow.find({
    projectSlug,
    followingId: req.user.id,
    status: "pending",
  })
    .populate("followerId", "username bio isPrivate")
    .sort({ createdAt: -1 });

  res.json({ requests });
});

// Approve incoming request
router.post("/requests/:requestId/approve", async (req, res) => {
  const { projectSlug, requestId } = req.params;

  const updated = await Follow.findOneAndUpdate(
    { _id: requestId, projectSlug, followingId: req.user.id, status: "pending" },
    { $set: { status: "accepted" } },
    { new: true }
  );

  if (!updated) {
    return res.status(404).json({ error: "Pending request not found" });
  }

  res.json({ follow: updated });
});

// Reject incoming request
router.post("/requests/:requestId/reject", async (req, res) => {
  const { projectSlug, requestId } = req.params;

  const deleted = await Follow.findOneAndDelete({
    _id: requestId,
    projectSlug,
    followingId: req.user.id,
    status: "pending",
  });

  if (!deleted) {
    return res.status(404).json({ error: "Pending request not found" });
  }

  res.json({ rejected: true });
});

export default router;