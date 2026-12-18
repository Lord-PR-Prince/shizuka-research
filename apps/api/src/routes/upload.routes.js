import express from "express";
import crypto from "crypto";

const router = express.Router({ mergeParams: true });

function buildCloudinarySignature(params, apiSecret) {
  const sortedQuery = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== "")
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(`${sortedQuery}${apiSecret}`)
    .digest("hex");
}

// POST /api/projects/:projectSlug/uploads/cloudinary-signature
router.post("/cloudinary-signature", (req, res) => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    return res.status(500).json({ error: "Cloudinary credentials not configured" });
  }

  const { projectSlug } = req.params;
  const userId = req.user.id;
  const timestamp = Math.floor(Date.now() / 1000);

  // Isolate uploads by project and user inside Cloudinary
  const folder = `shizuka-research/${projectSlug}/posts/${userId}`;
  const allowedFormats = "jpg,jpeg,png,webp";

  const paramsToSign = {
    allowed_formats: allowedFormats,
    folder,
    timestamp,
  };

  const signature = buildCloudinarySignature(paramsToSign, apiSecret);

  return res.json({
    cloudName,
    apiKey,
    timestamp,
    folder,
    allowedFormats,
    signature,
  });
});

export default router;
