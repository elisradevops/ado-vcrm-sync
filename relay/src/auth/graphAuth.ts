import { ConfidentialClientApplication } from '@azure/msal-node';
import type { RelayConfig } from '../config.js';

export interface RedeemedAccount {
  homeAccountId: string;
  displayName?: string;
  userPrincipalName?: string;
  nonce?: string;
}

/** Narrow seam over MSAL so routes are testable without Entra. */
export interface GraphAuthClient {
  authUrl(input: { state: string; nonce: string; codeChallenge: string }): Promise<string>;
  redeem(input: { code: string; codeVerifier: string }): Promise<RedeemedAccount>;
  /** Fresh Graph access token for a signed-in account (MSAL refreshes silently). */
  accessToken(homeAccountId: string): Promise<string>;
}

export function createMsalGraphAuth(config: RelayConfig): GraphAuthClient {
  const cca = new ConfidentialClientApplication({
    auth: {
      clientId: config.ENTRA_CLIENT_ID!,
      authority: `https://login.microsoftonline.com/${config.ENTRA_TENANT_ID}`,
      clientSecret: config.ENTRA_CLIENT_SECRET!,
    },
  });
  const redirectUri = `${config.RELAY_PUBLIC_URL.replace(/\/$/, '')}/auth/callback`;
  const scopes = config.GRAPH_SCOPES;

  return {
    authUrl: ({ state, nonce, codeChallenge }) =>
      cca.getAuthCodeUrl({
        scopes,
        redirectUri,
        state,
        nonce,
        codeChallenge,
        codeChallengeMethod: 'S256',
        prompt: 'select_account',
      }),
    async redeem({ code, codeVerifier }) {
      const result = await cca.acquireTokenByCode({ code, codeVerifier, scopes, redirectUri });
      const account = result.account;
      if (!account?.homeAccountId) throw new Error('MSAL returned no account');
      const claims = (result.idTokenClaims ?? {}) as { nonce?: string };
      return {
        homeAccountId: account.homeAccountId,
        displayName: account.name,
        userPrincipalName: account.username,
        nonce: claims.nonce,
      };
    },
    async accessToken(homeAccountId) {
      const account = await cca.getTokenCache().getAccountByHomeId(homeAccountId);
      if (!account) throw new Error('account_not_in_cache');
      const result = await cca.acquireTokenSilent({ account, scopes });
      return result.accessToken;
    },
  };
}
