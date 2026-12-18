import express from "express";
import Project from "../models/Project.js";

const router = express.Router();

const MAX_HUB_PROJECTS = 100;
const LIST_CACHE_TTL_MS = 15 * 1000;
const listCache = new Map();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSlug(raw) {
  return String(raw || "").toLowerCase().trim();
}

// GET /api/projects?q=&page=1&limit=100
router.get("/", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().toLowerCase();
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const requestedLimit = Number.parseInt(req.query.limit, 10) || MAX_HUB_PROJECTS;
    const limit = Math.min(Math.max(requestedLimit, 1), MAX_HUB_PROJECTS);

    const cacheKey = `${q}|${page}|${limit}`;
    const cached = listCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.set("X-Projects-Cache", "HIT");
      return res.json(cached.payload);
    }

    const filter = { isActive: true };
    if (q) {
      const safe = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ slug: safe }, { name: safe }, { description: safe }];
    }

    const skip = (page - 1) * limit;

    const [projects, totalActive] = await Promise.all([
      Project.find(filter)
        .select("slug name description authRequiredOnEntry isActive features createdAt")
        .sort({ slug: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Project.countDocuments({ isActive: true }),
    ]);

    const payload = {
      domain: "shizuka-research.in",
      capacity: MAX_HUB_PROJECTS,
      activeCount: totalActive,
      page,
      limit,
      projects,
    };

    listCache.set(cacheKey, {
      expiresAt: Date.now() + LIST_CACHE_TTL_MS,
      payload,
    });

    res.set("X-Projects-Cache", "MISS");
    return res.json(payload);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load projects" });
  }
});

// GET /api/projects/:projectSlug
router.get("/:projectSlug", async (req, res) => {
  try {
    const projectSlug = normalizeSlug(req.params.projectSlug);
    if (!/^[a-z0-9-]{2,64}$/.test(projectSlug)) {
      return res.status(400).json({ error: "Invalid projectSlug format" });
    }

    const project = await Project.findOne({ slug: projectSlug, isActive: true })
      .select("slug name description authRequiredOnEntry isActive features createdAt")
      .lean();

    if (!project) {
      return res.status(404).json({
        error: `Project '${projectSlug}' not found or inactive`,
      });
    }

    return res.json({
      domain: "shizuka-research.in",
      project,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to load project" });
  }
});

export default router;
