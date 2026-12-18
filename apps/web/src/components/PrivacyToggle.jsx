import { useState } from "react";
import { lovebirdApi } from "../lib/lovebirdApi.js";

export default function PrivacyToggle({ projectSlug, token, isPrivate, onPrivacyChange }) {
  const [saving, setSaving] = useState(false);

  async function handleToggle() {
    const nextPrivate = !isPrivate;
    setSaving(true);
    try {
      const res = await lovebirdApi.setPrivacy(projectSlug, token, nextPrivate);
      onPrivacyChange?.(Boolean(res.user?.isPrivate));
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <button
      type="button"
      disabled={saving}
      onClick={handleToggle}
      className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-pink-500/60 disabled:opacity-50"
    >
      <span
        className={`h-2 w-2 rounded-full ${isPrivate ? "bg-amber-400" : "bg-emerald-400"}`}
      />
      {saving ? "Saving..." : isPrivate ? "Private Account" : "Public Account"}
    </button>
  );
}