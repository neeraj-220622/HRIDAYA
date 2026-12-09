import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { AppError } from '../middleware/error.middleware';

const ACCEPTED_GOOGLE_ISSUERS = new Set([
  'accounts.google.com',
  'https://accounts.google.com',
]);

export interface VerifiedGoogleProfile {
  googleId: string;
  email: string;
  name: string;
}

export const googleOAuthClient = {
  async verifyIdToken(idToken: string, clientId: string): Promise<TokenPayload | undefined> {
    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({
      idToken,
      audience: clientId,
    });
    return ticket.getPayload();
  },
};

export async function verifyGoogleIdToken(
  credential: string,
  clientId: string
): Promise<VerifiedGoogleProfile> {
  let payload: TokenPayload | undefined;

  try {
    payload = await googleOAuthClient.verifyIdToken(credential, clientId);
  } catch {
    throw new AppError('Invalid or expired Google credential', 401);
  }

  if (!payload) {
    throw new AppError('Invalid or expired Google credential', 401);
  }

  const audienceMatches = Array.isArray(payload.aud)
    ? payload.aud.includes(clientId)
    : payload.aud === clientId;

  if (!audienceMatches) {
    throw new AppError('Invalid Google token audience', 401);
  }

  if (typeof payload.iss !== 'string' || !ACCEPTED_GOOGLE_ISSUERS.has(payload.iss)) {
    throw new AppError('Invalid Google token issuer', 401);
  }

  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
    throw new AppError('Google credential has expired', 401);
  }

  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0) {
    throw new AppError('Google token is missing subject identifier', 401);
  }

  if (typeof payload.email !== 'string' || payload.email.trim().length === 0) {
    throw new AppError('Google account email is required', 401);
  }

  if (payload.email_verified !== true) {
    throw new AppError('Google account email must be verified', 401);
  }

  const normalizedEmail = payload.email.trim().toLowerCase();
  const fallbackName = normalizedEmail.split('@')[0] || 'HRIDAYA User';
  const resolvedName = (payload.name?.trim() || fallbackName).slice(0, 100);

  return {
    googleId: payload.sub.trim(),
    email: normalizedEmail,
    name: resolvedName,
  };
}
