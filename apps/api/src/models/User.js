import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    projectSlug: { type: String, required: true, index: true },
    username: { type: String, required: true, lowercase: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    emailVerified: { type: Boolean, default: false },
    isPrivate: { type: Boolean, default: true },
    publicKeyJwk: { type: Object, required: true },
    bio: { type: String, default: "", maxlength: 300 },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.index({ projectSlug: 1, username: 1 }, { unique: true });
userSchema.index({ projectSlug: 1, email: 1 }, { unique: true });

export default mongoose.model("User", userSchema);