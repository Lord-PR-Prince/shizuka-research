import { generateKeyPair } from "./e2ee.js";

function keyStorageName(projectSlug) {
  return `shizuka_e2ee_${projectSlug}`;
}

export async function ensureProjectKeyPair(projectSlug) {
  const storageKey = keyStorageName(projectSlug);
  const raw = localStorage.getItem(storageKey);

  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.publicKeyJwk?.kty === "EC" && parsed?.privateKeyJwk?.kty === "EC") {
        return parsed;
      }
    } catch {
      // Regenerate if corrupted
    }
  }

  const pair = await generateKeyPair();
  localStorage.setItem(storageKey, JSON.stringify(pair));
  return pair;
}

export function getStoredKeyPair(projectSlug) {
  const raw = localStorage.getItem(keyStorageName(projectSlug));
  return raw ? JSON.parse(raw) : null;
}

export async function rotateProjectKeyPair(projectSlug) {
  const pair = await generateKeyPair();
  localStorage.setItem(keyStorageName(projectSlug), JSON.stringify(pair));
  return pair;
}