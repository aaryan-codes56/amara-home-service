import { randomBytes } from 'node:crypto';
import { SignJWT, createRemoteJWKSet, decodeJwt, jwtVerify } from 'jose';
import { HttpError } from './errors.js';

const DEMO_ISSUER = 'amara-demo';

/** A Clerk publishable key contains the address that signs its tokens. */
export function clerkIssuer(publishableKey) {
  const encoded = publishableKey?.match(/^pk_(?:test|live)_(.+)$/)?.[1];
  if (!encoded) return null;
  return `https://${Buffer.from(encoded, 'base64').toString().replace(/\$$/, '')}`;
}

/**
 * Two kinds of session reach the API: real accounts signed by Clerk, and
 * short-lived demo sessions signed here. Both end up as one user id.
 */
export function createAuth({ issuer = null, jwks, demoSecret, demoEnabled = true, appOrigin }) {
  const demoKey = new TextEncoder().encode(demoSecret || randomBytes(32).toString('hex'));
  const clerkKeys = issuer && (jwks ?? createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`)));

  return {
    demoEnabled,

    signDemo: (role) =>
      new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setIssuer(DEMO_ISSUER)
        .setSubject(`demo:${role}`).setIssuedAt().setExpirationTime('8h').sign(demoKey),

    async verify(token) {
      if (decodeJwt(token).iss === DEMO_ISSUER) {
        if (!demoEnabled) throw new Error('Demo sessions are off');
        const { payload } = await jwtVerify(token, demoKey, { issuer: DEMO_ISSUER, algorithms: ['HS256'] });
        return payload.sub;
      }
      if (!clerkKeys) throw new Error('Clerk is not configured');
      const { payload } = await jwtVerify(token, clerkKeys, { issuer, algorithms: ['RS256'] });
      if (appOrigin && payload.azp && payload.azp !== appOrigin) throw new Error('Token is for another site');
      return payload.sub;
    },
  };
}

/** Requires a valid session and attaches the matching user, creating it on first visit. */
export function requireUser({ db, auth }) {
  return async (req, _res, next) => {
    const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
    let externalId;
    try {
      externalId = await auth.verify(token);
    } catch {
      throw new HttpError(401, 'Log in to continue.');
    }
    await db.query('INSERT INTO users (external_id) VALUES ($1) ON CONFLICT DO NOTHING', [externalId]);
    const { rows } = await db.query(
      `SELECT u.id, u.name, u.is_demo, p.id AS provider_id
       FROM users u LEFT JOIN providers p ON p.user_id = u.id
       WHERE u.external_id = $1`,
      [externalId],
    );
    req.user = rows[0];
    next();
  };
}

export function requireProvider(req, _res, next) {
  if (!req.user.provider_id) throw new HttpError(403, 'This page is for providers.');
  next();
}
