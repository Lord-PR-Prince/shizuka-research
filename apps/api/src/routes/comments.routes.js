import express from "express";
import mongoose from "mongoose";
import Post from "../models/Post.js";
import Comment from "../models/Comment.js";
import { canViewProfileAndPosts } from "../services/privacy.service.js";
import {
  getExcludedUserIds,
  isBlockedEitherWay,
} from "../services/social.service.js";

const router = express.Router({ mergeParams: true });

async function resolvePostAccess(projectSlug, postId, viewerId) {
  if (!mongoose.isValidObjectId(postId)) {
    return { status: 400, error: "Invalid postId" };
  }

  const post = await Post.findOne({ _id: postId, projectSlug })
    .select("_id authorId visibility")
    .lean();

  if (!post) {
    return { status: 404, error: "Post not found in this project" };
  }

  const isPostOwner = String(post.authorId) === String(viewerId);
  if (isPostOwner) {
    return { allowed: true, post };
  }

  if (post.visibility === "private") {
    return { status: 403, error: "Comments unavailable on private post" };
  }

  if (await isBlockedEitherWay(projectSlug, viewerId, post.authorId)) {
    return { status: 403, error: "Post unavailable" };
  }

  const profileAccess = await canViewProfileAndPosts(
    projectSlug,
    viewerId,
    post.authorId
  );

  if (!profileAccess.allowed) {
    return { status: 403, error: "Follow approval required to view post" };
  }

  if (post.visibility === "followers" && !profileAccess.isFollower) {
    return { status: 403, error: "Followers-only post" };
  }

  return { allowed: true, post };
}

// GET /api/projects/:projectSlug/posts/:postId/comments
router.get("/", async (req, res) => {
  try {
    const { projectSlug, postId } = req.params;
    const viewerId = req.user.id;
    const limit = Math.min(Number(req.query.limit) || 50, 100);

    const access = await resolvePostAccess(projectSlug, postId, viewerId);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }

    const excludedIds = await getExcludedUserIds(projectSlug, viewerId);
    const blockedPeers = excludedIds.filter((id) => id !== String(viewerId));

    const comments = await Comment.find({
      projectSlug,
      postId,
      authorId: { $nin: blockedPeers },
    })
      .populate("authorId", "username")
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean();

    return res.json({ comments });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load comments" });
  }
});

// POST /api/projects/:projectSlug/posts/:postId/comments
router.post("/", async (req, res) => {
  try {
    const { projectSlug, postId } = req.params;
    const viewerId = req.user.id;
    const body = String(req.body?.body || "").trim();

    if (!body || body.length > 1000) {
      return res.status(400).json({ error: "Comment must be 1 to 1000 characters" });
    }

    const access = await resolvePostAccess(projectSlug, postId, viewerId);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }

    const created = await Comment.create({
      projectSlug,
      postId,
      authorId: viewerId,
      body,
    });

    const populated = await Comment.findById(created._id)
      .populate("authorId", "username")
      .lean();

    return res.status(201).json({ comment: populated });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to post comment" });
  }
});

// DELETE /api/projects/:projectSlug/posts/:postId/comments/:commentId
router.delete("/:commentId", async (req, res) => {
  try {
    const { projectSlug, postId, commentId } = req.params;
    const viewerId = req.user.id;

    if (!mongoose.isValidObjectId(postId) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ error: "Invalid postId or commentId" });
    }

    const [post, comment] = await Promise.all([
      Post.findOne({ _id: postId, projectSlug }).select("authorId").lean(),
      Comment.findOne({ _id: commentId, projectSlug, postId }).select("authorId").lean(),
    ]);

    if (!post || !comment) {
      return res.status(404).json({ error: "Comment not found" });
    }

    const isCommentOwner = String(comment.authorId) === String(viewerId);
    const isPostOwner = String(post.authorId) === String(viewerId);

    if (!isCommentOwner && !isPostOwner) {
      return res.status(403).json({ error: "Not authorized to delete this comment" });
    }

    await Comment.deleteOne({ _id: commentId, projectSlug, postId });
    return res.json({ deleted: true, commentId });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to delete comment" });
  }
});

export default router;
