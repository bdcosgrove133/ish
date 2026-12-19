import { createEVMClient, type EIP1193Provider as SdkEip1193Provider, type MetamaskConnectEVM } from '@metamask/connect-evm';
import {
  ConnectedWalletState,
  Eip1193Provider,
  EVM_SUPPORTED_CHAINS,
  getEvmChainMeta,
  normalizeChainIdHex
} from './walletConnector';

type HexChain = `0x${string}`;

let clientInstance: MetamaskConnectEVM | null = null;
let clientInitPromise: Promise<MetamaskConnectEVM> | null = null;
let activeDisplayUriCallback: ((uri: string) => void) | null = null;

function buildSupportedNetworksMap(): Record<HexChain, string> {
  const map: Record<HexChain, string> = {};
  for (const chain of Object.values(EVM_SUPPORTED_CHAINS)) {
    const key = normalizeChainIdHex(chain.chainId) as HexChain;
    map[key] = chain.rpcUrl;
  }
  return map;
}

export function wrapMetaMaskSdkProvider(sdkProvider: SdkEip1193Provider): Eip1193Provider {
  return {
    isMetaMask: true,
    request: (args: { method: string; params?: unknown[] | object }) =>
      sdkProvider.request({
        method: args.method,
        params: args.params
      } as Parameters<SdkEip1193Provider['request']>[0]),
    on: (event: string, listener: (...args: unknown[]) => void) => {
      sdkProvider.on(event as 'connect', listener as (...args: unknown[]) => void);
    },
    removeListener: (event: string, listener: (...args: unknown[]) => void) => {
      sdkProvider.off(event as 'connect', listener as (...args: unknown[]) => void);
    }
  };
}

export async function getOrInitMetaMaskSdkClient(): Promise<MetamaskConnectEVM> {
  if (clientInstance) return clientInstance;
  if (!clientInitPromise) {
    clientInitPromise = createEVMClient({
      dapp: {
        name: 'iSH Web Terminal',
        url: typeof window !== 'undefined' ? window.location.origin : 'https://localhost'
      },
      api: {
        supportedNetworks: buildSupportedNetworksMap()
      },
      analytics: { enabled: false },
      skipAutoAnnounce: true,
      ui: {
        headless: true,
        preferExtension: true
      },
      eventHandlers: {
        displayUri: (uri: string) => {
          activeDisplayUriCallback?.(uri);
        }
      }
    })
      .then((client) => {
        clientInstance = client;
        return client;
      })
      .catch((err) => {
        clientInitPromise = null;
        throw err;
      });
  }
  return clientInitPromise;
}

export function clearMetaMaskSdkDisplayUriCallback(): void {
  activeDisplayUriCallback = null;
}

export async function connectMetaMaskWithSdk(options?: {
  chainId?: string;
  onDisplayUri?: (uri: string) => void;
  forceRequest?: boolean;
}): Promise<{
  wallet: ConnectedWalletState;
  rawProvider: Eip1193Provider;
}> {
  activeDisplayUriCallback = options?.onDisplayUri ?? null;
  try {
    const client = await getOrInitMetaMaskSdkClient();
    const targetChain = normalizeChainIdHex(options?.chainId || '0x1') as HexChain;
    const supported = Object.keys(buildSupportedNetworksMap()) as HexChain[];
    const orderedChains = Array.from(new Set<HexChain>([targetChain, '0x1', ...supported]));

    const result = await client.connect({
      chainIds: orderedChains,
      forceRequest: options?.forceRequest ?? false
    });

    const accounts = (result.accounts || []).filter(Boolean);
    const primary = accounts[0];
    if (!primary) {
      throw new Error('MetaMask did not return an authorized account.');
    }

    const activeChainId = normalizeChainIdHex(result.chainId || client.getChainId() || targetChain);
    const meta = getEvmChainMeta(activeChainId);
    const rawProvider = wrapMetaMaskSdkProvider(client.getProvider());

    return {
      rawProvider,
      wallet: {
        ecosystem: 'evm',
        providerId: 'metamask:connect-sdk',
        providerName: 'MetaMask (Mobile / Connect)',
        address: primary,
        accounts,
        chainId: meta.chainId,
        chainLabel: meta.name,
        nativeSymbol: meta.symbol,
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: false,
        preferredLive: true
      }
    };
  } finally {
    activeDisplayUriCallback = null;
  }
}

export async function restoreMetaMaskSdkSessionQuietly(
  preferredChainId = '0x1'
): Promise<{
  wallet: ConnectedWalletState;
  rawProvider: Eip1193Provider;
} | null> {
  try {
    const client = await getOrInitMetaMaskSdkClient();
    if (client.status !== 'connected' || !client.accounts || client.accounts.length === 0) {
      return null;
    }
    const accounts = client.accounts.filter(Boolean);
    const primary = accounts[0];
    if (!primary) return null;

    const activeChainId = normalizeChainIdHex(client.getChainId() || preferredChainId);
    const meta = getEvmChainMeta(activeChainId);
    const rawProvider = wrapMetaMaskSdkProvider(client.getProvider());

    return {
      rawProvider,
      wallet: {
        ecosystem: 'evm',
        providerId: 'metamask:connect-sdk',
        providerName: 'MetaMask (Mobile / Connect)',
        address: primary,
        accounts,
        chainId: meta.chainId,
        chainLabel: meta.name,
        nativeSymbol: meta.symbol,
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: false,
        preferredLive: true
      }
    };
  } catch {
    return null;
  }
}

export async function disconnectMetaMaskSdkSession(): Promise<void> {
  activeDisplayUriCallback = null;
  if (!clientInstance) return;
  try {
    await clientInstance.disconnect();
  } catch {
    // Ignore disconnect errors on stale session
  }
}
