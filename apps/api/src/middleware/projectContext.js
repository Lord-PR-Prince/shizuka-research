import Project from "../models/Project.js";

export async function projectContext(req, res, next) {
  const projectSlug = String(req.params.projectSlug || "").toLowerCase().trim();
  if (!projectSlug) {
    return res.status(400).json({ error: "projectSlug is required" });
  }

  const project = await Project.findOne({ slug: projectSlug, isActive: true }).lean();
  if (!project) {
    return res.status(404).json({ error: `Project '${projectSlug}' not found or inactive` });
  }

  req.project = project;
  req.params.projectSlug = projectSlug;
  next();
}