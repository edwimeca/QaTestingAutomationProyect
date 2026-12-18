import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiError } from '../errors/api-error.js';

const REALM = 'Basic realm="EEMC Airline API", charset="UTF-8"';

/**
 * Validates that Basic Auth credentials were supplied through configuration.
 * Throws a startup error with actionable guidance instead of falling back to
 * any default or hardcoded credential.
 */
export function assertBasicAuthConfig(auth) {
  const username = typeof auth?.username === 'string' ? auth.username.trim() : '';
  const password = typeof auth?.password === 'string' ? auth.password : '';

  if (!username || !password) {
    throw new Error(
      'API Basic Auth credentials are missing. Set API_BASIC_AUTH_USER and ' +
        'API_BASIC_AUTH_PASSWORD in .env (copy .env.example to .env).',
    );
  }

  return Object.freeze({ username, password });
}

function secureCompare(left, right) {
  const leftDigest = createHash('sha256').update(String(left), 'utf8').digest();
  const rightDigest = createHash('sha256').update(String(right), 'utf8').digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

function unauthorized(res, next, { code, message }) {
  res.setHeader('WWW-Authenticate', REALM);
  next(new ApiError({ status: 401, code, message }));
}

function decodeCredentials(encoded) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    return null;
  }

  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  const separatorIndex = decoded.indexOf(':');

  if (separatorIndex <= 0) {
    return null;
  }

  return {
    username: decoded.slice(0, separatorIndex),
    password: decoded.slice(separatorIndex + 1),
  };
}

/**
 * Express middleware implementing HTTP Basic Auth for the API.
 * Missing/malformed credentials and invalid credentials both return 401 with
 * a WWW-Authenticate challenge and the standard API error envelope.
 */
export function createBasicAuthMiddleware(auth) {
  const expected = assertBasicAuthConfig(auth);

  return function basicAuth(req, res, next) {
    const header = req.get('Authorization');

    if (!header) {
      return unauthorized(res, next, {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required.',
      });
    }

    const match = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header.trim());
    const credentials = match ? decodeCredentials(match[1]) : null;

    if (!credentials) {
      return unauthorized(res, next, {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required.',
      });
    }

    const usernameMatches = secureCompare(credentials.username, expected.username);
    const passwordMatches = secureCompare(credentials.password, expected.password);

    if (!usernameMatches || !passwordMatches) {
      return unauthorized(res, next, {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid credentials.',
      });
    }

    return next();
  };
}
