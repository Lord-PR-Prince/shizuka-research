import mongoose from "mongoose";

const commentSchema = new mongoose.Schema(
  {
    projectSlug: { type: String, required: true, index: true },
    postId: { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

commentSchema.index({ projectSlug: 1, postId: 1, createdAt: 1 });

export default mongoose.model("Comment", commentSchema);
