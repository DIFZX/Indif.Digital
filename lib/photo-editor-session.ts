import * as crypto from "node:crypto";

const TOKEN_VERSION = "pe1";

function getPhotoEditorHmacKey(): Buffer {
  const secret = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret || secret.length < 16) {
    throw new Error("SUPABASE_SECRET_KEY wajib tersedia di server untuk menandatangani sesi Photo Editor.");
  }
  return crypto.createHash("sha256").update(`indif-photo-editor-session:${secret}`).digest();
}

export type PhotoEditorServerSession = {
  invitationId: string;
  sessionToken: string;
  expiresAtUnix: number;
};

export function mintPhotoEditorSessionToken(params: {
  invitationId: string;
  ownerId: string;
  expiresInSeconds?: number;
  nowMs?: number;
}): PhotoEditorServerSession {
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const ttl = Math.max(60, Math.min(14_400, Math.floor(params.expiresInSeconds ?? 3600)));
  const expiresAtUnix = nowSec + ttl;
  const payload = `${TOKEN_VERSION}.${params.invitationId}.${params.ownerId}.${expiresAtUnix}`;
  const sig = crypto.createHmac("sha256", getPhotoEditorHmacKey()).update(payload).digest("hex");
  return {
    invitationId: params.invitationId,
    sessionToken: `${payload}.${sig}`,
    expiresAtUnix,
  };
}

export function verifyPhotoEditorSessionToken(
  token: string,
  expectedInvitationId: string,
  expectedOwnerId?: string,
  nowMs?: number,
): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 5) return false;
  const [version, invId, ownerId, expRaw, sigHex] = parts;
  if (version !== TOKEN_VERSION) return false;
  if (!invId || invId !== expectedInvitationId) return false;
  if (expectedOwnerId && ownerId !== expectedOwnerId) return false;
  if (!/^\d{10,12}$/.test(expRaw) || !/^[0-9a-f]{64}$/i.test(sigHex)) return false;

  const expSec = Number.parseInt(expRaw, 10);
  const nowSec = Math.floor((nowMs ?? Date.now()) / 1000);
  if (!Number.isFinite(expSec) || expSec <= nowSec) return false;

  const payload = `${version}.${invId}.${ownerId}.${expRaw}`;
  const expectedSig = crypto.createHmac("sha256", getPhotoEditorHmacKey()).update(payload).digest("hex");

  const a = Buffer.from(sigHex.toLowerCase(), "utf8");
  const b = Buffer.from(expectedSig.toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
