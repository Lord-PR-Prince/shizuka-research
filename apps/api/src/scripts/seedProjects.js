import "dotenv/config";
import mongoose from "mongoose";
import Project from "../models/Project.js";

const INITIAL_PROJECTS = [
  {
    slug: "shizuka-lovebird",
    name: "Shizuka Lovebird",
    authRequiredOnEntry: true,
    isActive: true,
    features: {
      e2eeDm: true,
      publicChat: true,
      postsFeed: true,
      privateAccounts: true,
    },
  },
];

function parseCliSlugs() {
  const arg = process.argv.find((a) => a.startsWith("--slugs="));
  if (!arg) return [];
  return arg
    .slice("--slugs=".length)
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .map((slug) => ({
      slug,
      name: slug
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" "),
      authRequiredOnEntry: true,
      isActive: true,
    }));
}

async function run() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is required");
  }

  await mongoose.connect(uri);

  const extraProjects = parseCliSlugs();
  const registry = [...INITIAL_PROJECTS, ...extraProjects];

  for (const proj of registry) {
    await Project.findOneAndUpdate(
      { slug: proj.slug },
      {
        $set: {
          name: proj.name,
          authRequiredOnEntry: proj.authRequiredOnEntry,
          isActive: proj.isActive,
        },
        $setOnInsert: { slug: proj.slug },
      },
      { upsert: true, new: true }
    );
  }

  const total = await Project.countDocuments({ isActive: true });
  console.log(`Seeded ${registry.length} project(s). Active projects in DB: ${total}`);

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});