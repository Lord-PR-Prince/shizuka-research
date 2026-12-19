const enc = new TextEncoder();
const dec = new TextDecoder();

const PBKDF2_ITERATIONS = 250000;

function toBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function deriveBackupKey(password, saltBytes, iterations = PBKDF2_ITERATIONS) {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function isValidKeyPair(pair) {
  return Boolean(
    pair &&
      pair.publicKeyJwk?.kty === "EC" &&
      pair.publicKeyJwk?.crv === "P-256" &&
      pair.publicKeyJwk?.x &&
      pair.publicKeyJwk?.y &&
      pair.privateKeyJwk?.kty === "EC" &&
      pair.privateKeyJwk?.crv === "P-256" &&
      pair.privateKeyJwk?.d
  );
}

export async function exportEncryptedKeyBackup({ projectSlug, keyPair, password }) {
  if (!isValidKeyPair(keyPair)) {
    throw new Error("No valid E2EE keypair found to export.");
  }
  if (!password || password.length < 8) {
    throw new Error("Backup password must be at least 8 characters.");
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveBackupKey(password, salt, PBKDF2_ITERATIONS);

  const aad = enc.encode(`shizuka-lovebird-backup:${projectSlug}`);
  const cipherBuf = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: aad,
    },
    aesKey,
    enc.encode(JSON.stringify(keyPair))
  );

  return {
    format: "shizuka-e2ee-backup",
    version: 1,
    projectSlug,
    exportedAt: new Date().toISOString(),
    kdf: {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: PBKDF2_ITERATIONS,
      saltB64: toBase64(salt),
    },
    cipher: {
      name: "AES-GCM",
      ivB64: toBase64(iv),
      ciphertextB64: toBase64(new Uint8Array(cipherBuf)),
    },
  };
}

export async function importEncryptedKeyBackup({ projectSlug, backupObj, password }) {
  if (
    !backupObj ||
    backupObj.format !== "shizuka-e2ee-backup" ||
    backupObj.version !== 1 ||
    !backupObj.kdf?.saltB64 ||
    !backupObj.cipher?.ivB64 ||
    !backupObj.cipher?.ciphertextB64
  ) {
    throw new Error("Invalid backup file format.");
  }

  if (backupObj.projectSlug && backupObj.projectSlug !== projectSlug) {
    throw new Error(
      `Backup belongs to '${backupObj.projectSlug}', not '${projectSlug}'.`
    );
  }

  const salt = fromBase64(backupObj.kdf.saltB64);
  const iv = fromBase64(backupObj.cipher.ivB64);
  const ciphertext = fromBase64(backupObj.cipher.ciphertextB64);
  const iterations = Number(backupObj.kdf.iterations) || PBKDF2_ITERATIONS;

  if (iterations < 100000 || iterations > 2000000) {
    throw new Error("Unsafe or invalid PBKDF2 iteration count.");
  }

  const aesKey = await deriveBackupKey(password, salt, iterations);
  const aad = enc.encode(`shizuka-lovebird-backup:${projectSlug}`);

  let plainBuf;
  try {
    plainBuf = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: aad,
      },
      aesKey,
      ciphertext
    );
  } catch {
    throw new Error("Wrong password or corrupted backup file.");
  }

  const restoredPair = JSON.parse(dec.decode(plainBuf));
  if (!isValidKeyPair(restoredPair)) {
    throw new Error("Restored keypair payload is malformed.");
  }

  localStorage.setItem(`shizuka_e2ee_${projectSlug}`, JSON.stringify(restoredPair));
  return restoredPair;
}

export function downloadBackupJson(backupObj, projectSlug) {
  const blob = new Blob([JSON.stringify(backupObj, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${projectSlug}-e2ee-key-backup.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
