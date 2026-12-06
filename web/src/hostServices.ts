// Bridges the probe to the ADO host (SDK) or to standalone dev mode (PAT).
import * as SDK from 'azure-devops-extension-sdk';
import type { IExtensionDataService } from 'azure-devops-extension-api';
import { initAdoContext, getFreshAccessToken, requestResize } from './adoSdk';
import { createAdoRest, type AdoRest } from './probe/adoRest';
import type { DataManagerLike } from './probe/extDataProbe';

// CommonServiceIds.ExtensionDataService, inlined (const enum + isolatedModules).
const EXTENSION_DATA_SERVICE_ID = 'ms.vss-features.extension-data-service';

export interface HostInfo {
  isAdo: boolean;
  collectionUri: string;
  project: string;
}

export async function detectHost(): Promise<HostInfo> {
  const ctx = await initAdoContext();
  if (ctx.isAdo) {
    try {
      SDK.notifyLoadSucceeded();
    } catch {
      /* host already notified */
    }
    requestResize();
  }
  return { isAdo: ctx.isAdo, collectionUri: ctx.collectionUri, project: ctx.project };
}

/** Inside ADO: the browser calls the collection with the SDK token. */
export function adoRestInAdo(host: HostInfo): AdoRest {
  return createAdoRest({
    baseUrl: host.collectionUri,
    project: host.project,
    headers: async () => ({ Authorization: `Bearer ${await getFreshAccessToken()}` }),
  });
}

export interface StandaloneSession {
  relayUrl: string;
  collectionUri: string;
  project: string;
  pat: string; // memory only: never written to storage
}

/** Standalone: ADO Server rejects cross-origin calls, so the relay forwards them (DocGen style). */
export function adoRestStandalone(s: StandaloneSession): AdoRest {
  return createAdoRest({
    baseUrl: `${s.relayUrl.replace(/\/+$/, '')}/ado/`,
    collectionUri: s.collectionUri,
    project: s.project,
    headers: async () => ({ 'X-Ado-Org-Url': s.collectionUri, 'X-Ado-PAT': s.pat }),
  });
}

export async function extensionDataManager(host: HostInfo): Promise<DataManagerLike> {
  if (!host.isAdo) throw new Error('Extension Data is only available inside Azure DevOps');
  const svc = await SDK.getService<IExtensionDataService>(EXTENSION_DATA_SERVICE_ID);
  return (await svc.getExtensionDataManager(SDK.getExtensionContext().id, await getFreshAccessToken())) as unknown as DataManagerLike;
}
