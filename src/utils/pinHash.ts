/**
 * Computes a salted SHA-256 hex digest for the store owner's PIN using Web Crypto API
 * so PINs are never stored in plaintext in Firestore.
 */
export async function hashOwnerPin(storeUid: string, rawPin: string): Promise<string> {
  const cleanPin = (rawPin || '').replace(/\D/g, '').slice(0, 6);
  if (cleanPin.length < 4) return '';
  const data = new TextEncoder().encode(`apptiendo-pin-v1:${storeUid}:${cleanPin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isSha256Hex(val?: string): boolean {
  return Boolean(val && /^[a-f0-9]{64}$/.test(val));
}

export async function verifyOwnerPin(
  storeUid: string,
  candidatePin: string,
  storedPinHash?: string
): Promise<boolean> {
  const cleanCandidate = (candidatePin || '').replace(/\D/g, '').slice(0, 6);
  if (cleanCandidate.length < 4) return false;
  if (!storedPinHash) {
    // Default PIN before owner sets a custom PIN
    return cleanCandidate === '1234';
  }
  if (isSha256Hex(storedPinHash)) {
    const hashed = await hashOwnerPin(storeUid, cleanCandidate);
    return hashed === storedPinHash;
  }
  // Legacy fallback if a pre-existing plaintext PIN exists
  return cleanCandidate === storedPinHash;
}
