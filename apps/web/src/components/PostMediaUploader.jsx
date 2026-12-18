import { useRef, useState } from "react";

const API_BASE =
  import.meta.env.VITE_API_URL || "https://shizuka-research-api.onrender.com";

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function PostMediaUploader({
  projectSlug = "shizuka-lovebird",
  token,
  valueUrl = "",
  onUploaded,
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("Only JPG, PNG, or WEBP images are allowed.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Image size must be 8 MB or less.");
      return;
    }

    setUploading(true);
    setProgress(0);

    try {
      // 1. Get short-lived signature from Express API
      const sigRes = await fetch(
        `${API_BASE}/api/projects/${projectSlug}/uploads/cloudinary-signature`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const sigData = await sigRes.json().catch(() => ({}));
      if (!sigRes.ok) {
        throw new Error(sigData.error || "Failed to authorize upload");
      }

      // 2. Upload directly to Cloudinary with XHR for real-time progress
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", sigData.apiKey);
      formData.append("timestamp", String(sigData.timestamp));
      formData.append("signature", sigData.signature);
      formData.append("folder", sigData.folder);
      formData.append("allowed_formats", sigData.allowedFormats);

      const uploadUrl = `https://api.cloudinary.com/v1_1/${sigData.cloudName}/image/upload`;

      const secureUrl = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", uploadUrl);

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            setProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        };

        xhr.onload = () => {
          const parsed = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300 && parsed.secure_url) {
            resolve(parsed.secure_url);
          } else {
            reject(new Error(parsed.error?.message || "Cloudinary upload failed"));
          }
        };

        xhr.onerror = () => reject(new Error("Network error during image upload"));
        xhr.send(formData);
      });

      onUploaded?.(secureUrl);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-3">
        <label className="cursor-pointer rounded-lg border border-dashed border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-pink-500/70">
          <span>{uploading ? `Uploading ${progress}%...` : "Choose Image"}</span>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={handleFileSelect}
            className="hidden"
          />
        </label>

        {valueUrl && !uploading && (
          <button
            type="button"
            onClick={() => onUploaded?.("")}
            className="text-xs text-slate-400 hover:text-rose-400"
          >
            Remove
          </button>
        )}
      </div>

      {uploading && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-pink-600 transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {valueUrl && (
        <img
          src={valueUrl}
          alt="Uploaded preview"
          className="max-h-60 w-full rounded-xl border border-slate-800 bg-slate-950 object-cover"
        />
      )}

      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}
