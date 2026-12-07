import { generateKeyPairSync } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { exportJWK, SignJWT } from 'jose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAuthConfig } from '../config/auth.config';
import { KeycloakAdminService } from '../users/keycloak-admin.service';
import { OidcService } from './oidc.service';

const PUBLIC_BASE = 'https://id.public.invalid/auth';
const PUBLIC_ISSUER = `${PUBLIC_BASE}/realms/clinicadigital`;

const baseEnv = {
  NODE_ENV: 'test',
  API_PORT: '3000',
  WEB_PORT: '5173',
  KEYCLOAK_BASE_URL: PUBLIC_BASE,
  KEYCLOAK_REALM: 'clinicadigital',
  KEYCLOAK_CLIENT_ID: 'clinicadigital-shell',
  KEYCLOAK_CLIENT_SECRET: 'secret',
  KEYCLOAK_ADMIN_CLIENT_ID: 'clinicadigital-shell-admin',
  KEYCLOAK_ADMIN_CLIENT_SECRET: 'admin-secret',
  SESSION_TTL_HOURS: '24',
  SESSION_COOKIE_NAME: 'session',
};

describe('KEYCLOAK_INTERNAL_URL config', () => {
  it('defaults to KEYCLOAK_BASE_URL when unset', () => {
    expect(createAuthConfig(baseEnv).keycloakInternalUrl).toBe(PUBLIC_BASE);
  });

  it('treats an empty value as unset', () => {
    expect(createAuthConfig({ ...baseEnv, KEYCLOAK_INTERNAL_URL: '' }).keycloakInternalUrl).toBe(PUBLIC_BASE);
  });

  it('accepts plain http in production and keeps the public issuer', () => {
    const config = createAuthConfig({
      ...baseEnv,
      NODE_ENV: 'production',
      API_BASE_URL: 'https://api.public.invalid',
      WEB_BASE_URL: 'https://app.public.invalid',
      KEYCLOAK_INTERNAL_URL: 'http://keycloak:8080/auth/',
    });
    expect(config.keycloakInternalUrl).toBe('http://keycloak:8080/auth');
    expect(config.issuer).toBe(PUBLIC_ISSUER);
  });

  it('rejects an invalid URL', () => {
    expect(() => createAuthConfig({ ...baseEnv, KEYCLOAK_INTERNAL_URL: 'nao-e-url' })).toThrow(/KEYCLOAK_INTERNAL_URL/);
  });
});

describe('Keycloak back-channel with KEYCLOAK_INTERNAL_URL', () => {
  const keyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  let server: Server;
  let internalBase: string;
  let hits: string[];

  beforeAll(async () => {
    const jwk = await exportJWK(keyPair.publicKey);
    Object.assign(jwk, { kid: 'k', use: 'sig', alg: 'RS256' });
    server = createServer(async (req, res) => {
      hits.push(`${req.method} ${req.url}`);
      res.setHeader('content-type', 'application/json');
      const path = req.url ?? '';
      if (path.endsWith('/.well-known/openid-configuration')) {
        res.end(JSON.stringify({
          issuer: PUBLIC_ISSUER,
          authorization_endpoint: `${PUBLIC_ISSUER}/protocol/openid-connect/auth`,
          token_endpoint: `${PUBLIC_ISSUER}/protocol/openid-connect/token`,
          jwks_uri: `${PUBLIC_ISSUER}/protocol/openid-connect/certs`,
        }));
      } else if (path.endsWith('/certs')) {
        res.end(JSON.stringify({ keys: [jwk] }));
      } else if (path.endsWith('/token')) {
        const idToken = await new SignJWT({ email: 'ada@example.com', name: 'Ada' })
          .setProtectedHeader({ alg: 'RS256', kid: 'k' })
          .setIssuer(PUBLIC_ISSUER)
          .setAudience('clinicadigital-shell')
          .setSubject('sub-1')
          .setIssuedAt()
          .setExpirationTime('5m')
          .sign(keyPair.privateKey);
        res.end(JSON.stringify({ id_token: idToken, access_token: 'admin-token', expires_in: 60 }));
      } else {
        res.statusCode = 204;
        res.end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('server did not start');
    internalBase = `http://127.0.0.1:${address.port}/auth`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    hits = [];
  });

  it('sends discovery, token and jwks to the internal URL while validating the public issuer', async () => {
    const config = createAuthConfig({ ...baseEnv, KEYCLOAK_INTERNAL_URL: internalBase });
    const identity = await new OidcService(config).loginWithCredentials('ada', 'pw');

    expect(identity.email).toBe('ada@example.com');
    expect(hits).toEqual([
      'GET /auth/realms/clinicadigital/.well-known/openid-configuration',
      'POST /auth/realms/clinicadigital/protocol/openid-connect/token',
      'GET /auth/realms/clinicadigital/protocol/openid-connect/certs',
    ]);
  });

  it('keeps browser-facing URLs on the public host', async () => {
    const config = createAuthConfig({ ...baseEnv, KEYCLOAK_INTERNAL_URL: internalBase });
    const oidc = new OidcService(config);
    const { url } = await oidc.createAuthorizationRequest('/');

    expect(url.startsWith(`${PUBLIC_ISSUER}/protocol/openid-connect/auth?`)).toBe(true);
    expect(oidc.accountUrl()).toBe(`${PUBLIC_ISSUER}/account`);
  });

  it('sends admin token and admin API calls to the internal URL', async () => {
    const config = createAuthConfig({ ...baseEnv, KEYCLOAK_INTERNAL_URL: internalBase });
    await new KeycloakAdminService(config).deleteUser('user-1');

    expect(hits).toEqual([
      'POST /auth/realms/clinicadigital/protocol/openid-connect/token',
      'DELETE /auth/admin/realms/clinicadigital/users/user-1',
    ]);
  });

  it('treats an empty KEYCLOAK_INTERNAL_URL as unset and keeps using the public URL', async () => {
    const config = createAuthConfig({ ...baseEnv, KEYCLOAK_INTERNAL_URL: '' });
    await expect(new OidcService(config).loginWithCredentials('ada', 'pw')).rejects.toThrow(/Keycloak indisponível/);
    expect(hits).toEqual([]);
  });
});
