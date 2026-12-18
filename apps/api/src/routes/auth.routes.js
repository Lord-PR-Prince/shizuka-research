import express from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import OtpCode from "../models/OtpCode.js";
import { sendProjectOtp } from "../config/resend.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router({ mergeParams: true });

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;

function generateNumericOtp() {
  return String(crypto.randomInt(100000, 999999));
}

function hashOtp(projectSlug, email, purpose, code) {
  const pepper = process.env.OTP_PEPPER || process.env.JWT_SECRET;
  return crypto
    .createHmac("sha256", pepper)
    .update(`${projectSlug}:${email}:${purpose}:${code}`)
    .digest("hex");
}

function signProjectToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      projectSlug: user.projectSlug,
      username: user.username,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

function isValidJwk(jwk) {
  return Boolean(jwk && typeof jwk === "object" && jwk.kty === "EC" && jwk.crv === "P-256" && jwk.x && jwk.y);
}

async function issueOtp({ projectSlug, email, purpose }) {
  const recent = await OtpCode.findOne({ projectSlug, email, purpose }).sort({ createdAt: -1 });
  if (recent && Date.now() - new Date(recent.createdAt).getTime() < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil(
      (RESEND_COOLDOWN_MS - (Date.now() - new Date(recent.createdAt).getTime())) / 1000
    );
    const err = new Error(`Please wait ${waitSec}s before requesting another OTP`);
    err.statusCode = 429;
    throw err;
  }

  // Invalidate older unconsumed OTPs for this scope
  await OtpCode.updateMany(
    { projectSlug, email, purpose, consumedAt: null },
    { $set: { consumedAt: new Date() } }
  );

  const code = generateNumericOtp();
  const codeHash = hashOtp(projectSlug, email, purpose, code);

  await OtpCode.create({
    projectSlug,
    email,
    purpose,
    codeHash,
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  await sendProjectOtp({ to: email, projectSlug, purpose, code });
}

// 1. Signup -> creates unverified/pending user + sends Resend OTP
router.post("/signup", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const username = String(req.body.username || "").toLowerCase().trim();
    const email = String(req.body.email || "").toLowerCase().trim();
    const password = String(req.body.password || "");
    const publicKeyJwk = req.body.publicKeyJwk;

    if (!/^[a-z0-9._]{3,24}$/.test(username)) {
      return res.status(400).json({ error: "Username must be 3-24 chars (a-z, 0-9, ., _)" });
    }
    if (!email.includes("@") || password.length < 8) {
      return res.status(400).json({ error: "Valid email and password (min 8 chars) required" });
    }
    if (!isValidJwk(publicKeyJwk)) {
      return res.status(400).json({ error: "Valid ECDH P-256 publicKeyJwk required for E2EE" });
    }

    const conflict = await User.findOne({
      projectSlug,
      $or: [{ email }, { username }],
    });

    if (conflict && conflict.emailVerified) {
      return res.status(409).json({ error: "Account already exists in this project" });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    if (conflict && !conflict.emailVerified && conflict.email === email) {
      conflict.username = username;
      conflict.passwordHash = passwordHash;
      conflict.publicKeyJwk = publicKeyJwk;
      user = await conflict.save();
    } else {
      user = await User.create({
        projectSlug,
        username,
        email,
        passwordHash,
        publicKeyJwk,
        emailVerified: false,
      });
    }

    await issueOtp({ projectSlug, email, purpose: "signup" });

    return res.status(201).json({
      message: "OTP sent to email for signup verification",
      projectSlug,
      email,
      requiresOtp: true,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Username or email already taken in this project" });
    }
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || "Signup failed" });
  }
});

// 2. Verify Signup OTP -> marks verified + returns JWT
router.post("/signup/verify-otp", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const email = String(req.body.email || "").toLowerCase().trim();
    const code = String(req.body.code || "").trim();

    const otpDoc = await OtpCode.findOne({
      projectSlug,
      email,
      purpose: "signup",
      consumedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!otpDoc) {
      return res.status(400).json({ error: "OTP expired or not found" });
    }
    if (otpDoc.attempts >= otpDoc.maxAttempts) {
      return res.status(429).json({ error: "Too many invalid OTP attempts" });
    }

    const expectedHash = hashOtp(projectSlug, email, "signup", code);
    const valid = crypto.timingSafeEqual(
      Buffer.from(otpDoc.codeHash, "hex"),
      Buffer.from(expectedHash, "hex")
    );

    if (!valid) {
      otpDoc.attempts += 1;
      await otpDoc.save();
      return res.status(400).json({ error: "Invalid OTP code" });
    }

    otpDoc.consumedAt = new Date();
    await otpDoc.save();

    const user = await User.findOneAndUpdate(
      { projectSlug, email },
      { $set: { emailVerified: true, lastLoginAt: new Date() } },
      { new: true }
    );
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const token = signProjectToken(user);
    return res.json({
      token,
      user: {
        id: user._id,
        projectSlug: user.projectSlug,
        username: user.username,
        email: user.email,
        isPrivate: user.isPrivate,
        publicKeyJwk: user.publicKeyJwk,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "OTP verification failed" });
  }
});

// 3. Login -> verifies password + sends Resend login OTP
router.post("/login", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const identifier = String(req.body.identifier || "").toLowerCase().trim(); // email or username
    const password = String(req.body.password || "");

    const user = await User.findOne({
      projectSlug,
      $or: [{ email: identifier }, { username: identifier }],
    });

    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const purpose = user.emailVerified ? "login" : "signup";
    await issueOtp({ projectSlug, email: user.email, purpose });

    return res.json({
      message: "OTP sent to registered email",
      projectSlug,
      email: user.email,
      purpose,
      requiresOtp: true,
    });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || "Login failed" });
  }
});

// 4. Verify Login OTP -> optional E2EE publicKeyJwk refresh + returns JWT
router.post("/login/verify-otp", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const email = String(req.body.email || "").toLowerCase().trim();
    const code = String(req.body.code || "").trim();
    const publicKeyJwk = req.body.publicKeyJwk;

    const otpDoc = await OtpCode.findOne({
      projectSlug,
      email,
      purpose: { $in: ["login", "signup"] },
      consumedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!otpDoc) {
      return res.status(400).json({ error: "OTP expired or not found" });
    }
    if (otpDoc.attempts >= otpDoc.maxAttempts) {
      return res.status(429).json({ error: "Too many invalid OTP attempts" });
    }

    const expectedHash = hashOtp(projectSlug, email, otpDoc.purpose, code);
    const valid = crypto.timingSafeEqual(
      Buffer.from(otpDoc.codeHash, "hex"),
      Buffer.from(expectedHash, "hex")
    );

    if (!valid) {
      otpDoc.attempts += 1;
      await otpDoc.save();
      return res.status(400).json({ error: "Invalid OTP code" });
    }

    otpDoc.consumedAt = new Date();
    await otpDoc.save();

    const update = { $set: { emailVerified: true, lastLoginAt: new Date() } };
    if (isValidJwk(publicKeyJwk)) {
      update.$set.publicKeyJwk = publicKeyJwk;
    }

    const user = await User.findOneAndUpdate({ projectSlug, email }, update, { new: true });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const token = signProjectToken(user);
    return res.json({
      token,
      user: {
        id: user._id,
        projectSlug: user.projectSlug,
        username: user.username,
        email: user.email,
        isPrivate: user.isPrivate,
        publicKeyJwk: user.publicKeyJwk,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Login OTP verification failed" });
  }
});

// 5. Resend OTP (signup or login)
router.post("/resend-otp", async (req, res) => {
  try {
    const { projectSlug } = req.params;
    const email = String(req.body.email || "").toLowerCase().trim();
    const purpose = req.body.purpose === "login" ? "login" : "signup";

    const user = await User.findOne({ projectSlug, email }).select("_id emailVerified");
    if (!user) {
      return res.status(404).json({ error: "User not found in this project" });
    }

    const effectivePurpose = user.emailVerified ? purpose : "signup";
    await issueOtp({ projectSlug, email, purpose: effectivePurpose });

    return res.json({
      message: "OTP resent",
      projectSlug,
      email,
      purpose: effectivePurpose,
    });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || "Failed to resend OTP" });
  }
});

// 6. Current authenticated user in project
router.get("/me", authMiddleware, async (req, res) => {
  const user = await User.findOne({
    _id: req.user.id,
    projectSlug: req.params.projectSlug,
  }).select("-passwordHash");

  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }
  return res.json({ user });
});

export default router;