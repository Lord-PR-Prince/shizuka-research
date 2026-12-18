import Follow from "../models/Follow.js";
import User from "../models/User.js";

export async function getAcceptedFollowerIds(projectSlug, userId) {
  const rows = await Follow.find({
    projectSlug,
    followingId: userId,
    status: "accepted",
  }).select("followerId");

  return rows.map((r) => String(r.followerId));
}

export async function getAcceptedFollowingIds(projectSlug, userId) {
  const rows = await Follow.find({
    projectSlug,
    followerId: userId,
    status: "accepted",
  }).select("followingId");

  return rows.map((r) => String(r.followingId));
}

export async function canViewProfileAndPosts(projectSlug, viewerId, targetUserId) {
  if (String(viewerId) === String(targetUserId)) {
    return { allowed: true, isOwner: true, isFollower: true };
  }

  const target = await User.findOne({ _id: targetUserId, projectSlug }).select("isPrivate");
  if (!target) {
    return { allowed: false, notFound: true };
  }

  if (!target.isPrivate) {
    return { allowed: true, isOwner: false, isFollower: false };
  }

  const follow = await Follow.findOne({
    projectSlug,
    followerId: viewerId,
    followingId: targetUserId,
    status: "accepted",
  });

  return {
    allowed: Boolean(follow),
    isOwner: false,
    isFollower: Boolean(follow),
  };
}
