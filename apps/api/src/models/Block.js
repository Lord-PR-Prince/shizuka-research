import mongoose from "mongoose";

const blockSchema = new mongoose.Schema(
  {
    projectSlug: { type: String, required: true, index: true },
    blockerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    blockedId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

blockSchema.index({ projectSlug: 1, blockerId: 1, blockedId: 1 }, { unique: true });
blockSchema.index({ projectSlug: 1, blockedId: 1 });

export default mongoose.model("Block", blockSchema);