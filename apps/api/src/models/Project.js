import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "", maxlength: 240 },
    authRequiredOnEntry: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    features: {
      e2eeDm: { type: Boolean, default: false },
      publicChat: { type: Boolean, default: false },
      postsFeed: { type: Boolean, default: false },
      privateAccounts: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

projectSchema.index({ isActive: 1, slug: 1 });

export default mongoose.model("Project", projectSchema);
