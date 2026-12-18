import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Follow from "../models/Follow.js";
import Post from "../models/Post.js";
import { canViewProfileAndPosts } from "../services/privacy.service.js";
import { isBlockedEitherWay } from "../services/social.service.js";

const router = express.Router({ mergeParams: true });

// Get current authenticated user's profile + stats in this project
router.get("/me", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const userId = req.user.id;

    const user = await User.findOne({ _id: userId, projectSlug })
      .select("_id projectSlug username email bio isPrivate publicKeyJwk createdAt")
      .lean();

    if (!user) {
      return res.status(404).json({ error: "Profile not found in this project" });
    }

    const [followersCount, followingCount, pendingRequestsCount, postsCount, posts] =
      await Promise.all([
        Follow.countDocuments({ projectSlug, followingId: userId, status: "accepted" }),
        Follow.countDocuments({ projectSlug, followerId: userId, status: "accepted" }),
        Follow.countDocuments({ projectSlug, followingId: userId, status: "pending" }),
        Post.countDocuments({ projectSlug, authorId: userId }),
        Post.find({ projectSlug, authorId: userId })
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
      ]);

    return res.json({
      profile: {
        ...user,
        isOwner: true,
        followStatus: "self",
        stats: {
          posts: postsCount,
          followers: followersCount,
          following: followingCount,
          pendingRequests: pendingRequestsCount,
        },
      },
      posts,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load profile" });
  }
});

// Update current user's bio & privacy in this project
router.patch("/me", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const userId = req.user.id;
    const updates = {};

    if (typeof req.body.bio === "string") {
      updates.bio = req.body.bio.trim().slice(0, 300);
    }
    if (typeof req.body.isPrivate === "boolean") {
      updates.isPrivate = req.body.isPrivate;
    }

    const user = await User.findOneAndUpdate(
      { _id: userId, projectSlug },
      { $set: updates },
      { new: true }
    )
      .select("_id projectSlug username email bio isPrivate publicKeyJwk")
      .lean();

    if (!user) {
      return res.status(404).json({ error: "User not found in this project" });
    }

    if (updates.isPrivate === false) {
      await Follow.updateMany(
        { projectSlug, followingId: userId, status: "pending" },
        { $set: { status: "accepted" } }
      );
    }

    return res.json({ profile: user });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to update profile" });
  }
});

// View another user's profile inside this project (enforces privacy + blocks)
router.get("/:targetUserId", async (req, res) => {
  try {
    const { projectSlug, targetUserId } = req.params;
    const viewerId = req.user.id;

    if (!mongoose.isValidObjectId(targetUserId)) {
      return res.status(400).json({ error: "Invalid targetUserId" });
    }

    if (String(viewerId) === String(targetUserId)) {
      return res.redirect(307, `/api/projects/${projectSlug}/profile/me`);
    }

    if (await isBlockedEitherWay(projectSlug, viewerId, targetUserId)) {
      return res.status(403).json({ error: "Profile unavailable" });
    }

    const targetUser = await User.findOne({ _id: targetUserId, projectSlug })
      .select("_id projectSlug username bio isPrivate publicKeyJwk createdAt")
      .lean();

    if (!targetUser) {
      return res.status(404).json({ error: "User not found in this project" });
    }

    const [access, followDoc, followersCount, followingCount] = await Promise.all([
      canViewProfileAndPosts(projectSlug, viewerId, targetUserId),
      Follow.findOne({
        projectSlug,
        followerId: viewerId,
        followingId: targetUserId,
      }).lean(),
      Follow.countDocuments({ projectSlug, followingId: targetUserId, status: "accepted" }),
      Follow.countDocuments({ projectSlug, followerId: targetUserId, status: "accepted" }),
    ]);

    const followStatus = followDoc?.status || "none";
    const canSeePosts = Boolean(access.allowed);

    const visibilityFilter = access.isFollower
      ? ["public", "followers"]
      : ["public"];

    const posts = canSeePosts
      ? await Post.find({
          projectSlug,
          authorId: targetUserId,
          visibility: { $in: visibilityFilter },
        })
          .sort({ createdAt: -1 })
          .limit(30)
          .lean()
      : [];

    return res.json({
      profile: {
        ...targetUser,
        isOwner: false,
        followStatus,
        locked: !canSeePosts,
        stats: {
          posts: canSeePosts ? posts.length : 0,
          followers: followersCount,
          following: followingCount,
        },
      },
      posts,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load user profile" });
  }
});

export default router;


