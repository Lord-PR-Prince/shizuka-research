// Post.js
import mongoose from "mongoose";

const postSchema = new mongoose.Schema(
  {
    projectSlug: { type: String, required: true, index: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    caption: { type: String, maxlength: 2200, default: "" },
    mediaUrls: [{ type: String, required: true }],
    visibility: {
      type: String,
      enum: ["public", "followers", "private"],
      default: "followers",
    },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

postSchema.index({ projectSlug: 1, authorId: 1, createdAt: -1 });
postSchema.index({ projectSlug: 1, visibility: 1, createdAt: -1 });

export default mongoose.model("Post", postSchema);