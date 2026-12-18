import mongoose from "mongoose";

const otpCodeSchema = new mongoose.Schema(
  {
    projectSlug: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: { type: String, enum: ["signup", "login"], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

otpCodeSchema.index({ projectSlug: 1, email: 1, purpose: 1, createdAt: -1 });

export default mongoose.model("OtpCode", otpCodeSchema);