import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB per SP-DOC-09
  timeCost: 2,
  parallelism: 1,
};

export async function hashPassword(password) {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(hash, password) {
  return argon2.verify(hash, password);
}

export function generateOpaqueRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken({ userId, sessionId }, env) {
  return jwt.sign(
    { sub: userId, sid: sessionId },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '15m',
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      jwtid: crypto.randomUUID(),
    }
  );
}

export function verifyAccessToken(token, env) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}
