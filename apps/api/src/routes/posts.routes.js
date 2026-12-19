import express from "express";
import Post from "../models/Post.js";
import { getExcludedUserIds } from "../services/social.service.js";

const router = express.Router({ mergeParams: true });

// GET /api/projects/:projectSlug/posts/feed
router.get("/feed", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const viewerId = req.user.id;
    const limit = Math.min(Number(req.query.limit) || 20, 50);

    const excludedIds = await getExcludedUserIds(projectSlug, viewerId);
    const posts = await Post.find({
      projectSlug,
      visibility: "public",
      authorId: { $nin: excludedIds },
    })
      .populate("authorId", "username isPrivate")
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({ posts });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load feed" });
  }
});

// POST /api/projects/:projectSlug/posts
router.post("/", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const authorId = req.user.id;
    const caption = String(req.body?.caption || "").trim().slice(0, 1000);
    const mediaUrls = Array.isArray(req.body?.mediaUrls)
      ? req.body.mediaUrls.filter(Boolean).slice(0, 6)
      : [];
    const visibility = ["public", "followers", "private"].includes(req.body?.visibility)
      ? req.body.visibility
      : "public";

    if (!caption && mediaUrls.length === 0) {
      return res.status(400).json({ error: "Caption or media is required" });
    }

    const post = await Post.create({
      projectSlug,
      authorId,
      caption,
      mediaUrls,
      visibility,
      likes: [],
    });

    return res.status(201).json({ post });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to create post" });
  }
});

// POST /api/projects/:projectSlug/posts/:postId/like
router.post("/:postId/like", async (req, res) => {
  try {
    const { projectSlug, postId } = req.params;
    const viewerId = req.user.id;

    const post = await Post.findOne({ _id: postId, projectSlug });
    if (!post) return res.status(404).json({ error: "Post not found" });

    const exists = post.likes.some((id) => String(id) === String(viewerId));
    post.likes = exists
      ? post.likes.filter((id) => String(id) !== String(viewerId))
      : [...post.likes, viewerId];

    await post.save();
    return res.json({ likesCount: post.likes.length, liked: !exists });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to toggle like" });
  }
});

export default router;
