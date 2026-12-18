import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    projectSlug: { type: String, required: true, index: true },
    channelType: { type: String, enum: ["dm", "public"], required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    // Public channel messages
    plaintext: { type: String, maxlength: 2000, default: null },
    // Private E2EE DMs
    ciphertext: { type: String, default: null },
    iv: { type: String, default: null },
    senderPublicKeyJwk: { type: Object, default: null },
    keyVersion: { type: Number, default: 1 },
  },
  { timestamps: true }
);

messageSchema.index({ projectSlug: 1, channelType: 1, createdAt: -1 });
messageSchema.index({ projectSlug: 1, senderId: 1, recipientId: 1, createdAt: -1 });

export default mongoose.model("Message", messageSchema);