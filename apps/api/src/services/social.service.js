import Block from "../models/Block.js";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getExcludedUserIds(projectSlug, userId) {
  const rows = await Block.find({
    projectSlug,
    $or: [{ blockerId: userId }, { blockedId: userId }],
  }).select("blockerId blockedId");

  const ids = new Set([String(userId)]);
  for (const row of rows) {
    ids.add(String(row.blockerId));
    ids.add(String(row.blockedId));
  }
  return Array.from(ids);
}

export async function isBlockedEitherWay(projectSlug, userA, userB) {
  const doc = await Block.findOne({
    projectSlug,
    $or: [
      { blockerId: userA, blockedId: userB },
      { blockerId: userB, blockedId: userA },
    ],
  }).select("_id");

  return Boolean(doc);
}

export { escapeRegex };