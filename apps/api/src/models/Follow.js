// Follow.js
import mongoose from "mongoose";

const followSchema = new mongoose.Schema(
  {
    projectSlug: { type: String, required: true, index: true },
    followerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    followingId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["pending", "accepted"],
      required: true,
    },
  },
  { timestamps: true }
);

followSchema.index(
  { projectSlug: 1, followerId: 1, followingId: 1 },
  { unique: true }
);
followSchema.index({ projectSlug: 1, followingId: 1, status: 1 });

export default mongoose.model("Follow", followSchema);