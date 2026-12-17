import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function extractToken(req: Request): string | null {
  const authHeader = req.header('authorization');
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match?.[1]) {
      return match[1].trim();
    }
    return null;
  }

  const apiKeyHeader = req.header('x-api-key');
  if (apiKeyHeader && apiKeyHeader.trim().length > 0) {
    return apiKeyHeader.trim();
  }

  return null;
}

/**
 * Constant-time authentication middleware protecting /api/* routes.
 * Accepts either `Authorization: Bearer <API_TOKEN>` or `X-API-Key: <API_TOKEN>`.
 * Compares SHA-256 digests with `crypto.timingSafeEqual` so neither value nor length leaks.
 */
export function createAuthMiddleware(expectedToken: string) {
  const expectedDigest = sha256(expectedToken);

  return (req: Request, res: Response, next: NextFunction): void => {
    const providedToken = extractToken(req);
    if (!providedToken) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const providedDigest = sha256(providedToken);
    if (!timingSafeEqual(providedDigest, expectedDigest)) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    next();
  };
}
