import { validateWalletAddress } from './walletValidator';

export type WalletEcosystem = 'evm' | 'solana' | 'bitcoin';

export type WalletProviderKind =
  | 'eip6963'
  | 'window-ethereum'
  | 'phantom'
  | 'solflare'
  | 'unisat'
  | 'leather'
  | 'xverse';

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
  isMetaMask?: boolean;
  isCoinbaseWallet?: boolean;
  isRabby?: boolean;
  isBraveWallet?: boolean;
  providers?: Eip1193Provider[];
}

interface Eip6963ProviderDetail {
  info: {
    uuid: string;
    name: string;
    icon: string;
    rdns: string;
  };
  provider: Eip1193Provider;
}

interface SolanaInjectedProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{
    publicKey?: { toBase58?: () => string; toString: () => string };
  }>;
  disconnect?: () => Promise<void>;
  signMessage?: (
    message: Uint8Array,
    display?: string
  ) => Promise<{ signature: Uint8Array } | Uint8Array>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  off?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
}

interface UnisatInjectedProvider {
  requestAccounts: () => Promise<string[]>;
  getAccounts?: () => Promise<string[]>;
  getBalance?: () => Promise<{ confirmed: number; unconfirmed: number; total: number }>;
  getNetwork?: () => Promise<string>;
  signMessage?: (msg: string) => Promise<string>;
}

interface LeatherInjectedProvider {
  request: (
    method: string,
    params?: Record<string, unknown>
  ) => Promise<{
    result?: {
      addresses?: Array<{
        symbol?: string;
        type?: string;
        address: string;
        publicKey?: string;
      }>;
    };
  }>;
}

export interface DiscoveredWalletProvider {
  id: string;
  name: string;
  ecosystem: WalletEcosystem;
  providerKind: WalletProviderKind;
  installed: boolean;
  rdns?: string;
  icon?: string;
  rawProvider?: unknown;
}

export interface EvmChainBalanceSummary {
  chainId: string;
  chainName: string;
  symbol: string;
  balanceWeiStr: string;
  balanceFormatted: string;
}

export interface ConnectedWalletState {
  ecosystem: WalletEcosystem;
  providerId: string;
  providerName: string;
  address: string;
  accounts?: string[];
  accountBalances?: Record<string, string>;
  chainId?: string;
  chainLabel: string;
  nativeSymbol: string;
  balanceFormatted: string | null;
  balanceLoading: boolean;
  balanceError?: string;
  chainBalances?: EvmChainBalanceSummary[];
  connectedAt: string;
  isWatchOnly: boolean;
  lastSignature?: {
    message: string;
    signature: string;
  };
}

export interface EvmChainMeta {
  chainId: string;
  name: string;
  symbol: string;
  rpcUrl: string;
  explorerUrl: string;
  decimals: number;
}

export interface SavedWalletTarget {
  id: string;
  label: string;
  address: string;
  ecosystem: WalletEcosystem;
  isMetaMask: boolean;
  addedAt: string;
}

export interface EvmSweepEstimate {
  balanceWei: bigint;
  balanceFormatted: string;
  gasPriceWei: bigint;
  gasPriceGwei: string;
  gasLimit: bigint;
  estimatedFeeWei: bigint;
  bufferedFeeWei: bigint;
  estimatedFeeFormatted: string;
  maxSendableWei: bigint;
  maxSendableFormatted: string;
  symbol: string;
}

export interface Erc20TokenPreset {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
}

export interface Erc20TokenBalanceInfo {
  address: string;
  symbol: string;
  decimals: number;
  balanceRaw: bigint;
  balanceFormatted: string;
}

export const SAVED_WALLETS_STORAGE_KEY = 'ish_web_saved_wallets';
export const CONNECTED_WALLET_STORAGE_KEY = 'ish_web_connected_wallet';

export interface PersistedWalletConnection {
  ecosystem: WalletEcosystem;
  providerId: string;
  providerName: string;
  address: string;
  chainId?: string;
  chainLabel: string;
  nativeSymbol: string;
  isWatchOnly: boolean;
  connectedAt: string;
}

const EVM_RPC_FALLBACKS: Record<string, string[]> = {
  '0x1': [
    'https://ethereum-rpc.publicnode.com',
    'https://1rpc.io/eth',
    'https://cloudflare-eth.com'
  ],
  '0x2105': [
    'https://mainnet.base.org',
    'https://base-rpc.publicnode.com',
    'https://1rpc.io/base'
  ],
  '0xa4b1': [
    'https://arb1.arbitrum.io/rpc',
    'https://arbitrum-one-rpc.publicnode.com',
    'https://1rpc.io/arb'
  ],
  '0xa': [
    'https://mainnet.optimism.io',
    'https://optimism-rpc.publicnode.com',
    'https://1rpc.io/op'
  ],
  '0x89': [
    'https://polygon-bor-rpc.publicnode.com',
    'https://1rpc.io/matic',
    'https://polygon-rpc.com'
  ],
  '0x38': [
    'https://bsc-rpc.publicnode.com',
    'https://bsc-dataseed.binance.org',
    'https://1rpc.io/bnb'
  ],
  '0xaa36a7': [
    'https://ethereum-sepolia-rpc.publicnode.com',
    'https://1rpc.io/sepolia',
    'https://rpc.sepolia.org'
  ]
};

export const EVM_SUPPORTED_CHAINS: Record<string, EvmChainMeta> = {
  '0x1': {
    chainId: '0x1',
    name: 'Ethereum Mainnet',
    symbol: 'ETH',
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    explorerUrl: 'https://etherscan.io',
    decimals: 18
  },
  '0x2105': {
    chainId: '0x2105',
    name: 'Base',
    symbol: 'ETH',
    rpcUrl: 'https://mainnet.base.org',
    explorerUrl: 'https://basescan.org',
    decimals: 18
  },
  '0xa4b1': {
    chainId: '0xa4b1',
    name: 'Arbitrum One',
    symbol: 'ETH',
    rpcUrl: 'https://arb1.arbitrum.io/rpc',
    explorerUrl: 'https://arbiscan.io',
    decimals: 18
  },
  '0xa': {
    chainId: '0xa',
    name: 'Optimism',
    symbol: 'ETH',
    rpcUrl: 'https://mainnet.optimism.io',
    explorerUrl: 'https://optimistic.etherscan.io',
    decimals: 18
  },
  '0x89': {
    chainId: '0x89',
    name: 'Polygon PoS',
    symbol: 'POL',
    rpcUrl: 'https://polygon-bor-rpc.publicnode.com',
    explorerUrl: 'https://polygonscan.com',
    decimals: 18
  },
  '0x38': {
    chainId: '0x38',
    name: 'BNB Smart Chain',
    symbol: 'BNB',
    rpcUrl: 'https://bsc-rpc.publicnode.com',
    explorerUrl: 'https://bscscan.com',
    decimals: 18
  },
  '0xaa36a7': {
    chainId: '0xaa36a7',
    name: 'Sepolia Testnet',
    symbol: 'SepoliaETH',
    rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
    explorerUrl: 'https://sepolia.etherscan.io',
    decimals: 18
  }
};

export const COMMON_EVM_TOKENS: Record<string, Erc20TokenPreset[]> = {
  '0x1': [
    { symbol: 'USDC', name: 'USD Coin', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
    { symbol: 'USDT', name: 'Tether USD', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
    { symbol: 'DAI', name: 'Dai Stablecoin', address: '0x6B175474E89094C44Da98b954EedeAC495271d0F', decimals: 18 },
    { symbol: 'WBTC', name: 'Wrapped BTC', address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', decimals: 8 },
    { symbol: 'WETH', name: 'Wrapped Ether', address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18 }
  ],
  '0x2105': [
    { symbol: 'USDC', name: 'USD Coin (Base)', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
    { symbol: 'cbBTC', name: 'Coinbase Wrapped BTC', address: '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf', decimals: 8 },
    { symbol: 'WETH', name: 'Wrapped Ether', address: '0x4200000000000000000000000000000000000006', decimals: 18 }
  ],
  '0xa4b1': [
    { symbol: 'USDC', name: 'USD Coin (Arbitrum)', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
    { symbol: 'USDT', name: 'Tether USD', address: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', decimals: 6 },
    { symbol: 'WBTC', name: 'Wrapped BTC', address: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f', decimals: 8 }
  ],
  '0xa': [
    { symbol: 'USDC', name: 'USD Coin (Optimism)', address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6 },
    { symbol: 'USDT', name: 'Tether USD', address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', decimals: 6 }
  ],
  '0x89': [
    { symbol: 'USDC', name: 'USD Coin (Polygon)', address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', decimals: 6 },
    { symbol: 'USDT', name: 'Tether USD', address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6 }
  ],
  '0x38': [
    { symbol: 'USDC', name: 'USD Coin (BSC)', address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', decimals: 18 },
    { symbol: 'USDT', name: 'Tether USD (BSC)', address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 }
  ]
};

export function shortenWalletAddress(address: string, head = 6, tail = 4): string {
  const clean = address.trim();
  if (clean.length <= head + tail + 3) return clean;
  return `${clean.slice(0, head)}…${clean.slice(-tail)}`;
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isMetaMaskProvider(provider: DiscoveredWalletProvider): boolean {
  const rdns = (provider.rdns || '').toLowerCase();
  return (
    rdns === 'io.metamask' ||
    rdns === 'io.metamask.flask' ||
    rdns === 'io.metamask.mmi' ||
    /metamask/i.test(provider.name)
  );
}

export function getMetaMaskDeepLink(): string {
  if (typeof window === 'undefined') return 'https://metamask.app.link/';
  const stripped = window.location.href.replace(/^https?:\/\//i, '');
  return `https://metamask.app.link/dapp/${stripped}`;
}

export function getEvmChainMeta(chainId?: string): EvmChainMeta {
  const normalized = (chainId || '0x1').toLowerCase();
  if (EVM_SUPPORTED_CHAINS[normalized]) {
    return EVM_SUPPORTED_CHAINS[normalized];
  }
  const numericId = normalized.startsWith('0x')
    ? parseInt(normalized, 16)
    : parseInt(normalized, 10);
  return {
    chainId: normalized,
    name: Number.isFinite(numericId) ? `EVM Chain #${numericId}` : 'EVM Network',
    symbol: 'ETH',
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    explorerUrl: 'https://etherscan.io',
    decimals: 18
  };
}

export function resolveEvmChainAlias(input: string): EvmChainMeta | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  if (EVM_SUPPORTED_CHAINS[q]) return EVM_SUPPORTED_CHAINS[q];

  const aliasMap: Record<string, string> = {
    eth: '0x1',
    ethereum: '0x1',
    mainnet: '0x1',
    '1': '0x1',
    base: '0x2105',
    '8453': '0x2105',
    arb: '0xa4b1',
    arbitrum: '0xa4b1',
    '42161': '0xa4b1',
    op: '0xa',
    optimism: '0xa',
    '10': '0xa',
    pol: '0x89',
    matic: '0x89',
    polygon: '0x89',
    '137': '0x89',
    bsc: '0x38',
    bnb: '0x38',
    '56': '0x38',
    sepolia: '0xaa36a7',
    testnet: '0xaa36a7',
    '11155111': '0xaa36a7'
  };

  if (aliasMap[q]) {
    return EVM_SUPPORTED_CHAINS[aliasMap[q]];
  }

  for (const meta of Object.values(EVM_SUPPORTED_CHAINS)) {
    if (meta.name.toLowerCase().includes(q) || meta.symbol.toLowerCase() === q) {
      return meta;
    }
  }

  if (/^0x[0-9a-f]+$/i.test(q)) {
    return getEvmChainMeta(q);
  }
  return null;
}

export const WALLET_SHELL_ENV_KEYS = [
  'WALLET',
  'METAMASK_ADDRESS',
  'ETH_ADDRESS',
  'WALLET_PROVIDER',
  'WALLET_CHAIN',
  'WALLET_CHAIN_ID',
  'WALLET_SYMBOL',
  'WALLET_BALANCE',
  'EVM_RPC_URL'
] as const;

export function buildWalletShellEnvVars(
  wallet: ConnectedWalletState | null | undefined
): Record<string, string> {
  if (!wallet) return {};
  const chainMeta =
    wallet.ecosystem === 'evm' ? getEvmChainMeta(wallet.chainId || '0x1') : null;
  const vars: Record<string, string> = {
    WALLET: wallet.address,
    WALLET_PROVIDER: wallet.providerName,
    WALLET_CHAIN: wallet.chainLabel,
    WALLET_SYMBOL: wallet.nativeSymbol
  };
  if (wallet.balanceFormatted !== null && wallet.balanceFormatted !== undefined) {
    vars.WALLET_BALANCE = wallet.balanceFormatted;
  }
  if (wallet.ecosystem === 'evm' && chainMeta) {
    vars.METAMASK_ADDRESS = wallet.address;
    vars.ETH_ADDRESS = wallet.address;
    vars.WALLET_CHAIN_ID = chainMeta.chainId;
    vars.EVM_RPC_URL = chainMeta.rpcUrl;
  }
  return vars;
}

export function formatBigIntUnits(value: bigint, decimals = 18, decimalsToShow = 5): string {
  try {
    const neg = value < 0n;
    const abs = neg ? -value : value;
    const base = 10n ** BigInt(decimals);
    const whole = abs / base;
    const rem = abs % base;
    if (rem === 0n) return `${neg ? '-' : ''}${whole.toString()}.0000`;

    const remPadded = rem.toString().padStart(decimals, '0');
    const initialSlice = remPadded.slice(0, decimalsToShow);
    const trimmedInitial = initialSlice.replace(/0+$/, '');

    // Preserve significant digits for non-zero sub-threshold amounts so 0.000004 ETH never turns into "0.0000"
    if (whole === 0n && !trimmedInitial) {
      const firstNonZero = remPadded.search(/[1-9]/);
      if (firstNonZero >= 0) {
        const dynamicEnd = Math.min(decimals, firstNonZero + Math.max(2, decimalsToShow - 1));
        const dynamicFrac = remPadded.slice(0, dynamicEnd).replace(/0+$/, '') || '0';
        return `${neg ? '-' : ''}${whole.toString()}.${dynamicFrac}`;
      }
    }

    const fracDisplay = trimmedInitial || '0';
    return `${neg ? '-' : ''}${whole.toString()}.${fracDisplay.padEnd(Math.min(4, decimalsToShow), '0')}`;
  } catch {
    return '0.0000';
  }
}

export function parseDecimalUnitsToBigInt(amountStr: string, decimals = 18): bigint | null {
  const clean = amountStr.trim();
  if (!clean || !/^\d+(?:\.\d+)?$/.test(clean)) return null;
  const [wholePart, fracPartRaw = ''] = clean.split('.');
  if (fracPartRaw.length > decimals) {
    return null;
  }
  const paddedFrac = fracPartRaw.padEnd(decimals, '0');
  try {
    return BigInt(wholePart) * 10n ** BigInt(decimals) + BigInt(paddedFrac || '0');
  } catch {
    return null;
  }
}

function formatWeiHexToEth(weiHex: string, decimalsToShow = 5): string {
  try {
    const clean = weiHex.startsWith('0x') ? weiHex : `0x${weiHex}`;
    return formatBigIntUnits(BigInt(clean), 18, decimalsToShow);
  } catch {
    return '0.0000';
  }
}

function parseHexBigInt(hexVal: unknown, fallback = 0n): bigint {
  try {
    if (typeof hexVal !== 'string' || !hexVal.trim()) return fallback;
    const clean = hexVal.startsWith('0x') ? hexVal : `0x${hexVal}`;
    return BigInt(clean);
  } catch {
    return fallback;
  }
}

function getInjectedWindow(): Record<string, unknown> {
  return (typeof window !== 'undefined' ? window : {}) as unknown as Record<string, unknown>;
}

function safeReadWinProp<T = unknown>(obj: Record<string, unknown>, key: string): T | undefined {
  try {
    return obj[key] as T | undefined;
  } catch {
    return undefined;
  }
}

function detectLegacyEvmProviderName(prov: Eip1193Provider): string {
  if (prov.isRabby) return 'Rabby Wallet';
  if (prov.isCoinbaseWallet) return 'Coinbase Wallet';
  if (prov.isBraveWallet) return 'Brave Wallet';
  if (prov.isMetaMask) return 'MetaMask';
  return 'Injected EVM Wallet';
}

/**
 * Discovers real injected browser wallets via EIP-6963 (Ethereum/EVM),
 * window.ethereum (and window.ethereum.providers array fallback), Solana providers,
 * and Bitcoin browser extensions.
 */
export async function discoverInjectedWallets(): Promise<DiscoveredWalletProvider[]> {
  if (typeof window === 'undefined') return [];

  const discovered: DiscoveredWalletProvider[] = [];
  const win = getInjectedWindow();

  // 1. EIP-6963 multi-wallet discovery
  const eip6963Seen = new Map<string, Eip6963ProviderDetail>();
  await new Promise<void>((resolve) => {
    const onAnnounce = (event: Event) => {
      try {
        const detail = (event as CustomEvent<Eip6963ProviderDetail>).detail;
        if (detail?.info?.uuid && detail?.provider) {
          eip6963Seen.set(detail.info.uuid, detail);
        }
      } catch {
        // Ignore malformed third-party provider announcement events
      }
    };
    try {
      window.addEventListener('eip6963:announceProvider', onAnnounce);
      window.dispatchEvent(new Event('eip6963:requestProvider'));
    } catch {
      // Ignore sandboxed / WebKit extension dispatch issues
    }
    setTimeout(() => {
      try {
        window.removeEventListener('eip6963:announceProvider', onAnnounce);
      } catch {}
      resolve();
    }, 150);
  });

  for (const detail of eip6963Seen.values()) {
    discovered.push({
      id: `eip6963:${detail.info.rdns || detail.info.uuid}`,
      name: detail.info.name,
      ecosystem: 'evm',
      providerKind: 'eip6963',
      installed: true,
      rdns: detail.info.rdns,
      icon: detail.info.icon,
      rawProvider: detail.provider
    });
  }

  // Fallback to legacy window.ethereum & window.ethereum.providers if needed
  const winEth = safeReadWinProp<Eip1193Provider>(win, 'ethereum');
  if (winEth) {
    const subProviders = Array.isArray(winEth.providers) ? winEth.providers : [];
    const seenRaw = new Set(discovered.map((d) => d.rawProvider));
    for (const sub of subProviders) {
      if (!sub?.request || seenRaw.has(sub)) continue;
      const name = detectLegacyEvmProviderName(sub);
      const isMm = Boolean(sub.isMetaMask && !sub.isBraveWallet && !sub.isRabby);
      if (isMm && discovered.some((d) => isMetaMaskProvider(d))) continue;
      seenRaw.add(sub);
      discovered.push({
        id: `window:ethereum:${name.toLowerCase().replace(/\s+/g, '-')}`,
        name,
        ecosystem: 'evm',
        providerKind: 'window-ethereum',
        installed: true,
        rdns: isMm ? 'io.metamask' : undefined,
        rawProvider: sub
      });
    }

    if (discovered.filter((p) => p.ecosystem === 'evm').length === 0 && typeof winEth.request === 'function') {
      const fallbackName = detectLegacyEvmProviderName(winEth);
      const isMm = Boolean(winEth.isMetaMask && !winEth.isBraveWallet && !winEth.isRabby);
      discovered.push({
        id: 'window:ethereum',
        name: fallbackName,
        ecosystem: 'evm',
        providerKind: 'window-ethereum',
        installed: true,
        rdns: isMm ? 'io.metamask' : undefined,
        rawProvider: winEth
      });
    }
  }

  // Sort MetaMask first among EVM providers
  discovered.sort((a, b) => {
    const aMm = a.ecosystem === 'evm' && isMetaMaskProvider(a) ? 0 : 1;
    const bMm = b.ecosystem === 'evm' && isMetaMaskProvider(b) ? 0 : 1;
    return aMm - bMm;
  });

  // 2. Solana providers (Phantom, Solflare)
  const phantomObj = safeReadWinProp<{ solana?: SolanaInjectedProvider }>(win, 'phantom');
  const rawSolana = safeReadWinProp<SolanaInjectedProvider>(win, 'solana');
  const phantomSol = phantomObj?.solana || (rawSolana?.isPhantom ? rawSolana : undefined);
  if (phantomSol?.connect) {
    discovered.push({
      id: 'solana:phantom',
      name: 'Phantom',
      ecosystem: 'solana',
      providerKind: 'phantom',
      installed: true,
      rawProvider: phantomSol
    });
  }

  const solflareObj = safeReadWinProp<SolanaInjectedProvider>(win, 'solflare');
  if (solflareObj?.connect) {
    discovered.push({
      id: 'solana:solflare',
      name: 'Solflare',
      ecosystem: 'solana',
      providerKind: 'solflare',
      installed: true,
      rawProvider: solflareObj
    });
  }

  // 3. Bitcoin browser extensions (Unisat, Leather, Xverse)
  const unisatObj = safeReadWinProp<UnisatInjectedProvider>(win, 'unisat');
  if (unisatObj?.requestAccounts) {
    discovered.push({
      id: 'bitcoin:unisat',
      name: 'UniSat Wallet',
      ecosystem: 'bitcoin',
      providerKind: 'unisat',
      installed: true,
      rawProvider: unisatObj
    });
  }

  const leatherObj = safeReadWinProp<LeatherInjectedProvider>(win, 'LeatherProvider');
  if (leatherObj?.request) {
    discovered.push({
      id: 'bitcoin:leather',
      name: 'Leather Wallet',
      ecosystem: 'bitcoin',
      providerKind: 'leather',
      installed: true,
      rawProvider: leatherObj
    });
  }

  const xverseContainer = safeReadWinProp<{ BitcoinProvider?: unknown }>(win, 'XverseProviders');
  const xverseObj = xverseContainer?.BitcoinProvider || safeReadWinProp(win, 'BitcoinProvider');
  if (xverseObj) {
    discovered.push({
      id: 'bitcoin:xverse',
      name: 'Xverse Wallet',
      ecosystem: 'bitcoin',
      providerKind: 'xverse',
      installed: true,
      rawProvider: xverseObj
    });
  }

  return discovered;
}

export async function callEvmRpc<T = unknown>(
  method: string,
  params: unknown[],
  chainId = '0x1',
  evmProvider?: Eip1193Provider
): Promise<T> {
  const normalizedChainId = (chainId || '0x1').toLowerCase();

  if (evmProvider?.request) {
    try {
      // Only route through injected provider when its selected chain matches target chainId
      const providerChain = (await evmProvider.request({ method: 'eth_chainId' })) as string | undefined;
      if (!providerChain || providerChain.toLowerCase() === normalizedChainId) {
        return (await evmProvider.request({ method, params })) as T;
      }
    } catch {
      // Fall through to public RPC on provider failure or mismatch
    }
  }

  const meta = getEvmChainMeta(normalizedChainId);
  const rpcCandidates = Array.from(
    new Set([meta.rpcUrl, ...(EVM_RPC_FALLBACKS[normalizedChainId] || [])].filter(Boolean))
  );

  let lastError: Error | null = null;
  for (const url of rpcCandidates) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller?.signal,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method,
          params
        })
      });
      if (!res.ok) {
        lastError = new Error(`RPC HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as { result?: T; error?: { message?: string } };
      if (data.error) {
        lastError = new Error(data.error.message || 'RPC error');
        continue;
      }
      if (data.result === undefined) {
        lastError = new Error('Empty RPC response');
        continue;
      }
      return data.result;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('RPC network error');
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  throw lastError || new Error('All EVM RPC endpoints failed');
}

/**
 * Queries native balances across all supported EVM chains in parallel for a 0x address.
 */
export async function scanEvmChainBalances(
  address: string,
  evmProvider?: Eip1193Provider,
  activeProviderChainId?: string
): Promise<EvmChainBalanceSummary[]> {
  const chains = Object.values(EVM_SUPPORTED_CHAINS);
  const normalizedActiveChain = activeProviderChainId?.toLowerCase();

  const results = await Promise.all(
    chains.map(async (chain): Promise<EvmChainBalanceSummary | null> => {
      try {
        const useProv =
          evmProvider && normalizedActiveChain === chain.chainId.toLowerCase()
            ? evmProvider
            : undefined;
        const hexBal = await callEvmRpc<string>(
          'eth_getBalance',
          [address, 'latest'],
          chain.chainId,
          useProv
        );
        const balWei = parseHexBigInt(hexBal, 0n);
        return {
          chainId: chain.chainId,
          chainName: chain.name,
          symbol: chain.symbol,
          balanceWeiStr: balWei.toString(),
          balanceFormatted: formatBigIntUnits(balWei, chain.decimals, 5)
        };
      } catch {
        return null;
      }
    })
  );

  return results.filter((r): r is EvmChainBalanceSummary => r !== null);
}

/**
 * Picks the highest-priority funded EVM chain (preferring mainnet chains over testnets).
 */
export function pickFundedEvmChain(
  balances: EvmChainBalanceSummary[]
): EvmChainBalanceSummary | null {
  const funded = balances.filter((b) => {
    try {
      return BigInt(b.balanceWeiStr) > 0n;
    } catch {
      return false;
    }
  });
  if (funded.length === 0) return null;

  const mainnetFunded = funded.filter((b) => b.chainId.toLowerCase() !== '0xaa36a7');
  const pool = mainnetFunded.length > 0 ? mainnetFunded : funded;
  return pool.reduce((best, cur) =>
    BigInt(cur.balanceWeiStr) > BigInt(best.balanceWeiStr) ? cur : best
  );
}

/**
 * Fetches native balances on the active EVM chain for all authorized MetaMask accounts.
 */
export async function scanAuthorizedEvmAccountsBalances(
  accounts: string[],
  chainId = '0x1',
  evmProvider?: Eip1193Provider
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(accounts.filter(Boolean)));
  const entries = await Promise.all(
    unique.map(async (acct) => {
      try {
        const hexBal = await callEvmRpc<string>(
          'eth_getBalance',
          [acct, 'latest'],
          chainId,
          evmProvider
        );
        return [acct.toLowerCase(), formatWeiHexToEth(hexBal, 5)] as const;
      } catch {
        return null;
      }
    })
  );
  const map: Record<string, string> = {};
  for (const entry of entries) {
    if (entry) map[entry[0]] = entry[1];
  }
  return map;
}

/**
 * Queries preset ERC-20 token balances on a chain and returns non-zero (or all queried) balances.
 */
export async function scanChainTokenBalances(
  chainId: string,
  ownerAddress: string,
  rawProvider?: unknown
): Promise<Erc20TokenBalanceInfo[]> {
  const normalizedChain = (chainId || '0x1').toLowerCase();
  const presets = COMMON_EVM_TOKENS[normalizedChain] || [];
  if (presets.length === 0) return [];

  const settled = await Promise.all(
    presets.map(async (preset) => {
      try {
        return await fetchErc20TokenInfo(
          normalizedChain,
          preset.address,
          ownerAddress,
          rawProvider,
          { symbol: preset.symbol, decimals: preset.decimals }
        );
      } catch {
        return null;
      }
    })
  );
  return settled.filter((t): t is Erc20TokenBalanceInfo => Boolean(t && t.balanceRaw > 0n));
}

/**
 * Fetches live native on-chain balance using either an injected provider or
 * real public RPC / mempool endpoints.
 */
export async function fetchLiveNativeBalance(
  ecosystem: WalletEcosystem,
  address: string,
  evmProvider?: Eip1193Provider,
  chainId = '0x1'
): Promise<{ formatted: string | null; wei?: bigint; error?: string }> {
  try {
    if (ecosystem === 'evm') {
      const hexBal = await callEvmRpc<string>(
        'eth_getBalance',
        [address, 'latest'],
        chainId,
        evmProvider
      );
      const wei = parseHexBigInt(hexBal, 0n);
      return { formatted: formatWeiHexToEth(hexBal), wei };
    }

    if (ecosystem === 'solana') {
      const res = await fetch('https://api.mainnet-beta.solana.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getBalance',
          params: [address]
        })
      });
      if (!res.ok) {
        return { formatted: null, error: `Solana RPC HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        result?: { value?: number };
        error?: { message?: string };
      };
      if (typeof data.result?.value !== 'number') {
        return { formatted: null, error: data.error?.message || 'SOL balance unavailable' };
      }
      const sol = data.result.value / 1_000_000_000;
      return { formatted: sol.toFixed(4) };
    }

    // Bitcoin Mainnet via mempool.space REST API
    const btcRes = await fetch(`https://mempool.space/api/address/${encodeURIComponent(address)}`);
    if (!btcRes.ok) {
      return { formatted: null, error: `mempool.space HTTP ${btcRes.status}` };
    }
    const btcData = (await btcRes.json()) as {
      chain_stats?: { funded_txo_sum?: number; spent_txo_sum?: number };
      mempool_stats?: { funded_txo_sum?: number; spent_txo_sum?: number };
    };
    const confirmedSats =
      (btcData.chain_stats?.funded_txo_sum || 0) - (btcData.chain_stats?.spent_txo_sum || 0);
    const pendingSats =
      (btcData.mempool_stats?.funded_txo_sum || 0) -
      (btcData.mempool_stats?.spent_txo_sum || 0);
    const totalBtc = (confirmedSats + pendingSats) / 100_000_000;
    return { formatted: totalBtc.toFixed(6) };
  } catch (err) {
    return {
      formatted: null,
      error: err instanceof Error ? err.message : 'Network blocked or CORS restricted'
    };
  }
}

export async function connectWalletProvider(
  provider: DiscoveredWalletProvider
): Promise<{
  wallet: ConnectedWalletState;
  rawProvider: unknown;
}> {
  if (provider.ecosystem === 'evm') {
    const evm = provider.rawProvider as Eip1193Provider;
    const accounts = (await evm.request({ method: 'eth_requestAccounts' })) as string[];
    const address = accounts?.[0];
    if (!address) {
      throw new Error(`${provider.name} returned no authorized accounts.`);
    }
    const chainId = ((await evm.request({ method: 'eth_chainId' })) as string) || '0x1';
    const meta = getEvmChainMeta(chainId);

    return {
      rawProvider: evm,
      wallet: {
        ecosystem: 'evm',
        providerId: provider.id,
        providerName: provider.name,
        address,
        accounts: accounts.filter(Boolean),
        chainId: meta.chainId,
        chainLabel: meta.name,
        nativeSymbol: meta.symbol,
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: false
      }
    };
  }

  if (provider.ecosystem === 'solana') {
    const sol = provider.rawProvider as SolanaInjectedProvider;
    const resp = await sol.connect();
    const address =
      resp?.publicKey?.toBase58?.() || resp?.publicKey?.toString?.() || '';
    if (!address) {
      throw new Error(`${provider.name} did not expose a Solana public key.`);
    }
    return {
      rawProvider: sol,
      wallet: {
        ecosystem: 'solana',
        providerId: provider.id,
        providerName: provider.name,
        address,
        accounts: [address],
        chainLabel: 'Solana Mainnet',
        nativeSymbol: 'SOL',
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: false
      }
    };
  }

  if (provider.providerKind === 'unisat') {
    const unisat = provider.rawProvider as UnisatInjectedProvider;
    const accounts = await unisat.requestAccounts();
    const address = accounts?.[0];
    if (!address) {
      throw new Error('UniSat returned no Bitcoin address.');
    }
    let balFormatted: string | null = null;
    if (unisat.getBalance) {
      try {
        const b = await unisat.getBalance();
        balFormatted = ((b.total || 0) / 100_000_000).toFixed(6);
      } catch {
        // Fallback to mempool lookup cleanly
      }
    }
    return {
      rawProvider: unisat,
      wallet: {
        ecosystem: 'bitcoin',
        providerId: provider.id,
        providerName: provider.name,
        address,
        accounts: accounts.filter(Boolean),
        chainLabel: 'Bitcoin Mainnet',
        nativeSymbol: 'BTC',
        balanceFormatted: balFormatted,
        balanceLoading: balFormatted === null,
        connectedAt: new Date().toISOString(),
        isWatchOnly: false
      }
    };
  }

  if (provider.providerKind === 'leather') {
    const leather = provider.rawProvider as LeatherInjectedProvider;
    const resp = await leather.request('getAddresses');
    const btcEntry =
      resp?.result?.addresses?.find((a) => a.symbol === 'BTC' && a.type === 'p2wpkh') ||
      resp?.result?.addresses?.find((a) => a.symbol === 'BTC') ||
      resp?.result?.addresses?.[0];
    if (!btcEntry?.address) {
      throw new Error('Leather Wallet did not provide a Bitcoin address.');
    }
    return {
      rawProvider: leather,
      wallet: {
        ecosystem: 'bitcoin',
        providerId: provider.id,
        providerName: provider.name,
        address: btcEntry.address,
        accounts: [btcEntry.address],
        chainLabel: 'Bitcoin Mainnet',
        nativeSymbol: 'BTC',
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: false
      }
    };
  }

  throw new Error(`${provider.name} connection requires opening in a standalone browser tab.`);
}

export async function requestEvmAccountsSelection(rawProvider: unknown): Promise<string[]> {
  const evm = rawProvider as Eip1193Provider | undefined;
  if (!evm?.request) {
    throw new Error('Active EVM provider does not support account selection.');
  }
  try {
    await evm.request({
      method: 'wallet_requestPermissions',
      params: [{ eth_accounts: {} }]
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 4001) {
      throw err;
    }
    // Fall back to eth_requestAccounts if wallet_requestPermissions is unsupported
  }
  const accounts = (await evm.request({ method: 'eth_requestAccounts' })) as string[];
  return (accounts || []).filter(Boolean);
}

export function createWatchOnlyWalletState(
  addressInput: string,
  labelOverride?: string
): {
  wallet?: ConnectedWalletState;
  error?: string;
} {
  const clean = addressInput.trim();
  const validation = validateWalletAddress(clean);
  if (!validation.valid) {
    return { error: validation.reason };
  }

  const providerName = labelOverride?.trim() || 'Watch-Only Address';

  if (validation.network === 'ethereum') {
    return {
      wallet: {
        ecosystem: 'evm',
        providerId: 'watch-only:evm',
        providerName,
        address: clean,
        accounts: [clean],
        chainId: '0x1',
        chainLabel: 'Ethereum Mainnet',
        nativeSymbol: 'ETH',
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: true
      }
    };
  }

  if (validation.network === 'bitcoin') {
    return {
      wallet: {
        ecosystem: 'bitcoin',
        providerId: 'watch-only:btc',
        providerName,
        address: clean,
        accounts: [clean],
        chainLabel: 'Bitcoin Mainnet',
        nativeSymbol: 'BTC',
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: true
      }
    };
  }

  if (validation.network === 'solana') {
    return {
      wallet: {
        ecosystem: 'solana',
        providerId: 'watch-only:sol',
        providerName,
        address: clean,
        accounts: [clean],
        chainLabel: 'Solana Mainnet',
        nativeSymbol: 'SOL',
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: true
      }
    };
  }

  return {
    error: `Watch-only live balance supports Bitcoin, Ethereum/EVM, and Solana (detected ${validation.networkLabel}).`
  };
}

export async function switchEvmWalletChain(
  rawProvider: unknown,
  targetChainId: string
): Promise<void> {
  const evm = rawProvider as Eip1193Provider | undefined;
  if (!evm?.request) {
    throw new Error('Active EVM provider does not support chain switching.');
  }
  try {
    await evm.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: targetChainId }]
    });
  } catch (err) {
    const code = (err as { code?: number; data?: { originalError?: { code?: number } } })?.code ??
      (err as { data?: { originalError?: { code?: number } } })?.data?.originalError?.code;
    const msg = err instanceof Error ? err.message : '';
    const meta = EVM_SUPPORTED_CHAINS[targetChainId.toLowerCase()];

    if (meta && (code === 4902 || /unrecognized chain|wallet_addEthereumChain/i.test(msg))) {
      await evm.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: meta.chainId,
            chainName: meta.name,
            nativeCurrency: {
              name: meta.symbol,
              symbol: meta.symbol,
              decimals: meta.decimals
            },
            rpcUrls: [meta.rpcUrl],
            blockExplorerUrls: [meta.explorerUrl]
          }
        ]
      });
      return;
    }
    throw err;
  }
}

export async function signMessageWithConnectedWallet(
  wallet: ConnectedWalletState,
  rawProvider: unknown,
  message: string
): Promise<string> {
  if (wallet.isWatchOnly || !rawProvider) {
    throw new Error('Signing requires a live browser wallet extension (watch-only wallets cannot sign).');
  }

  if (wallet.ecosystem === 'evm') {
    const evm = rawProvider as Eip1193Provider;
    const sig = (await evm.request({
      method: 'personal_sign',
      params: [message, wallet.address]
    })) as string;
    return sig;
  }

  if (wallet.ecosystem === 'solana') {
    const sol = rawProvider as SolanaInjectedProvider;
    if (!sol.signMessage) {
      throw new Error(`${wallet.providerName} does not support signMessage.`);
    }
    const encoded = new TextEncoder().encode(message);
    const result = await sol.signMessage(encoded, 'utf8');
    const bytes = result instanceof Uint8Array ? result : result.signature;
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  if (wallet.providerId === 'bitcoin:unisat') {
    const unisat = rawProvider as UnisatInjectedProvider;
    if (!unisat.signMessage) {
      throw new Error('UniSat does not expose signMessage.');
    }
    return await unisat.signMessage(message);
  }

  throw new Error(`Message signing is not supported for ${wallet.providerName}.`);
}

/**
 * Computes exact live balance, gas price, fee estimate, and max sweepable native amount
 * (balance - gas fee with safety headroom) for transferring everything over cleanly.
 */
export async function estimateNativeEvmTransferSweep(
  fromAddress: string,
  toAddress: string,
  chainId = '0x1',
  rawProvider?: unknown
): Promise<EvmSweepEstimate> {
  const evm = rawProvider as Eip1193Provider | undefined;
  const meta = getEvmChainMeta(chainId);

  const [balHex, gasPriceHex] = await Promise.all([
    callEvmRpc<string>('eth_getBalance', [fromAddress, 'latest'], chainId, evm),
    callEvmRpc<string>('eth_gasPrice', [], chainId, evm).catch(() => '0x0')
  ]);

  const balanceWei = parseHexBigInt(balHex, 0n);
  const parsedGasPrice = parseHexBigInt(gasPriceHex, 0n);
  const fallbackGasPrice =
    meta.chainId === '0x1' ? 15_000_000_000n : 100_000_000n;
  const gasPriceWei = parsedGasPrice > 0n ? parsedGasPrice : fallbackGasPrice;
  let gasLimit = 21_000n;

  const cleanTo = toAddress.trim();
  const destValid = validateWalletAddress(cleanTo);
  if (
    destValid.valid &&
    destValid.network === 'ethereum' &&
    cleanTo.toLowerCase() !== fromAddress.toLowerCase()
  ) {
    try {
      const estHex = await callEvmRpc<string>(
        'eth_estimateGas',
        [{ from: fromAddress, to: cleanTo, value: '0x0' }],
        chainId,
        evm
      );
      const est = parseHexBigInt(estHex, 21_000n);
      if (est >= 21_000n && est <= 500_000n) {
        gasLimit = est;
      }
    } catch {
      // Keep standard 21,000 gas baseline
    }
  }

  const estimatedFeeWei = gasLimit * gasPriceWei;
  // Add 20% fee buffer so EIP-1559 maxFeePerGas volatility doesn't block a max sweep
  const bufferedFeeWei = (estimatedFeeWei * 120n) / 100n;
  const maxSendableWei = balanceWei > bufferedFeeWei ? balanceWei - bufferedFeeWei : 0n;

  return {
    balanceWei,
    balanceFormatted: formatBigIntUnits(balanceWei, 18, 6),
    gasPriceWei,
    gasPriceGwei: formatBigIntUnits(gasPriceWei, 9, 3),
    gasLimit,
    estimatedFeeWei,
    bufferedFeeWei,
    estimatedFeeFormatted: formatBigIntUnits(bufferedFeeWei, 18, 6),
    maxSendableWei,
    maxSendableFormatted: formatBigIntUnits(maxSendableWei, 18, 6),
    symbol: meta.symbol
  };
}

export async function sendNativeEvmTransfer(params: {
  rawProvider: unknown;
  from: string;
  to: string;
  chainId?: string;
  amountStr?: string;
  useMaxSweep?: boolean;
}): Promise<{
  txHash: string;
  explorerTxUrl: string;
  amountFormatted: string;
  symbol: string;
}> {
  const evm = params.rawProvider as Eip1193Provider | undefined;
  if (!evm?.request) {
    throw new Error('Connect MetaMask or a live EVM extension to sign and broadcast transfers.');
  }

  const cleanTo = params.to.trim();
  const destCheck = validateWalletAddress(cleanTo);
  if (!destCheck.valid || destCheck.network !== 'ethereum') {
    throw new Error(
      destCheck.valid
        ? `Destination must be an Ethereum/EVM (0x...) address, not ${destCheck.networkLabel}.`
        : destCheck.reason
    );
  }

  const chainId = params.chainId || '0x1';
  const meta = getEvmChainMeta(chainId);

  let valueWei: bigint | null = null;
  if (params.useMaxSweep) {
    const est = await estimateNativeEvmTransferSweep(params.from, cleanTo, chainId, evm);
    if (est.maxSendableWei <= 0n) {
      throw new Error(
        `Insufficient ${meta.symbol} balance (${est.balanceFormatted}) to cover estimated gas (${est.estimatedFeeFormatted} ${meta.symbol}).`
      );
    }
    valueWei = est.maxSendableWei;
  } else {
    valueWei = parseDecimalUnitsToBigInt(params.amountStr || '', 18);
    if (valueWei === null || valueWei <= 0n) {
      throw new Error('Enter a valid positive transfer amount (up to 18 decimals).');
    }
  }

  const txHash = (await evm.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: params.from,
        to: cleanTo,
        value: `0x${valueWei.toString(16)}`
      }
    ]
  })) as string;

  if (!txHash || typeof txHash !== 'string') {
    throw new Error('Wallet did not return a transaction hash.');
  }

  return {
    txHash,
    explorerTxUrl: `${meta.explorerUrl}/tx/${txHash}`,
    amountFormatted: formatBigIntUnits(valueWei, 18, 6),
    symbol: meta.symbol
  };
}

function padHex32(hexWithoutPrefix: string): string {
  return hexWithoutPrefix.toLowerCase().replace(/^0x/, '').padStart(64, '0');
}

function decodeAbiStringOrBytes32(hexResult: string): string {
  const clean = hexResult.replace(/^0x/, '');
  if (!clean || clean === '0'.repeat(clean.length)) return '';
  try {
    // Standard dynamic ABI string: offset (32B) + length (32B) + UTF-8 bytes
    if (clean.length >= 128) {
      const lenHex = clean.slice(64, 128);
      const len = parseInt(lenHex, 16);
      if (Number.isFinite(len) && len > 0 && len <= 64) {
        const strHex = clean.slice(128, 128 + len * 2);
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = parseInt(strHex.slice(i * 2, i * 2 + 2), 16);
        }
        return new TextDecoder().decode(bytes).replace(/\0/g, '').trim();
      }
    }
    // Fallback fixed bytes32
    const bytes: number[] = [];
    for (let i = 0; i < Math.min(clean.length, 64); i += 2) {
      const b = parseInt(clean.slice(i, i + 2), 16);
      if (b !== 0) bytes.push(b);
    }
    return new TextDecoder().decode(new Uint8Array(bytes)).trim();
  } catch {
    return '';
  }
}

export async function fetchErc20TokenInfo(
  chainId: string,
  tokenAddress: string,
  ownerAddress: string,
  rawProvider?: unknown,
  fallbackMeta?: { symbol?: string; decimals?: number }
): Promise<Erc20TokenBalanceInfo> {
  const cleanToken = tokenAddress.trim();
  const check = validateWalletAddress(cleanToken);
  if (!check.valid || check.network !== 'ethereum') {
    throw new Error('Enter a valid ERC-20 contract address (0x...).');
  }

  const evm = rawProvider as Eip1193Provider | undefined;
  const balanceCallData = `0x70a08231${padHex32(ownerAddress)}`; // balanceOf(address)

  const balanceHex = await callEvmRpc<string>(
    'eth_call',
    [{ to: cleanToken, data: balanceCallData }, 'latest'],
    chainId,
    evm
  );
  const balanceRaw = parseHexBigInt(balanceHex, 0n);

  let decimals = fallbackMeta?.decimals ?? 18;
  let symbol = fallbackMeta?.symbol || 'TOKEN';

  if (fallbackMeta?.decimals === undefined) {
    try {
      const decHex = await callEvmRpc<string>(
        'eth_call',
        [{ to: cleanToken, data: '0x313ce567' }, 'latest'],
        chainId,
        evm
      );
      const parsedDec = Number(parseHexBigInt(decHex, 18n));
      if (Number.isFinite(parsedDec) && parsedDec >= 0 && parsedDec <= 36) {
        decimals = parsedDec;
      }
    } catch {}
  }

  if (!fallbackMeta?.symbol) {
    try {
      const symHex = await callEvmRpc<string>(
        'eth_call',
        [{ to: cleanToken, data: '0x95d89b41' }, 'latest'],
        chainId,
        evm
      );
      const decodedSym = decodeAbiStringOrBytes32(symHex);
      if (decodedSym) symbol = decodedSym;
    } catch {}
  }

  return {
    address: cleanToken,
    symbol,
    decimals,
    balanceRaw,
    balanceFormatted: formatBigIntUnits(balanceRaw, decimals, 6)
  };
}

export async function sendErc20TokenTransfer(params: {
  rawProvider: unknown;
  from: string;
  to: string;
  tokenAddress: string;
  amountRaw: bigint;
  chainId?: string;
}): Promise<{ txHash: string; explorerTxUrl: string }> {
  const evm = params.rawProvider as Eip1193Provider | undefined;
  if (!evm?.request) {
    throw new Error('Connect MetaMask or a live EVM extension to transfer ERC-20 tokens.');
  }
  const cleanTo = params.to.trim();
  const destCheck = validateWalletAddress(cleanTo);
  if (!destCheck.valid || destCheck.network !== 'ethereum') {
    throw new Error('Destination must be a valid Ethereum/EVM (0x...) address.');
  }
  if (params.amountRaw <= 0n) {
    throw new Error('Token balance to transfer must be greater than zero.');
  }

  const data = `0xa9059cbb${padHex32(cleanTo)}${padHex32(params.amountRaw.toString(16))}`;
  const txHash = (await evm.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: params.from,
        to: params.tokenAddress.trim(),
        data
      }
    ]
  })) as string;

  if (!txHash || typeof txHash !== 'string') {
    throw new Error('Wallet did not return a transaction hash.');
  }

  const meta = getEvmChainMeta(params.chainId);
  return {
    txHash,
    explorerTxUrl: `${meta.explorerUrl}/tx/${txHash}`
  };
}

export function loadSavedWalletTargets(): SavedWalletTarget[] {
  try {
    const raw = localStorage.getItem(SAVED_WALLETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is SavedWalletTarget =>
          Boolean(item && typeof item.id === 'string' && typeof item.address === 'string')
      );
    }
  } catch {}
  return [];
}

function persistSavedWalletTargets(items: SavedWalletTarget[]): void {
  try {
    localStorage.setItem(SAVED_WALLETS_STORAGE_KEY, JSON.stringify(items));
  } catch {}
}

export function saveWalletTarget(params: {
  label: string;
  address: string;
  isMetaMask?: boolean;
}): { targets: SavedWalletTarget[]; target?: SavedWalletTarget; error?: string } {
  const cleanAddr = params.address.trim();
  const validation = validateWalletAddress(cleanAddr);
  if (!validation.valid) {
    return { targets: loadSavedWalletTargets(), error: validation.reason };
  }

  const ecosystem: WalletEcosystem =
    validation.network === 'ethereum'
      ? 'evm'
      : validation.network === 'solana'
      ? 'solana'
      : 'bitcoin';

  const existing = loadSavedWalletTargets();
  const duplicate = existing.find((w) => w.address.toLowerCase() === cleanAddr.toLowerCase());
  const now = new Date().toISOString();

  if (duplicate) {
    const updatedItem: SavedWalletTarget = {
      ...duplicate,
      label: params.label.trim() || duplicate.label,
      isMetaMask: params.isMetaMask ?? duplicate.isMetaMask
    };
    const next = [updatedItem, ...existing.filter((w) => w.id !== duplicate.id)];
    persistSavedWalletTargets(next);
    return { targets: next, target: updatedItem };
  }

  const target: SavedWalletTarget = {
    id: `wallet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label:
      params.label.trim() ||
      (params.isMetaMask ? 'MetaMask Destination' : `${validation.networkLabel} Wallet`),
    address: cleanAddr,
    ecosystem,
    isMetaMask: Boolean(params.isMetaMask && ecosystem === 'evm'),
    addedAt: now
  };

  const next = [target, ...existing];
  persistSavedWalletTargets(next);
  return { targets: next, target };
}

export function removeSavedWalletTarget(id: string): SavedWalletTarget[] {
  const next = loadSavedWalletTargets().filter((w) => w.id !== id);
  persistSavedWalletTargets(next);
  return next;
}

export function savePersistedWalletConnection(wallet: ConnectedWalletState | null): void {
  try {
    if (!wallet) {
      localStorage.removeItem(CONNECTED_WALLET_STORAGE_KEY);
      return;
    }
    const payload: PersistedWalletConnection = {
      ecosystem: wallet.ecosystem,
      providerId: wallet.providerId,
      providerName: wallet.providerName,
      address: wallet.address,
      chainId: wallet.chainId,
      chainLabel: wallet.chainLabel,
      nativeSymbol: wallet.nativeSymbol,
      isWatchOnly: wallet.isWatchOnly,
      connectedAt: wallet.connectedAt
    };
    localStorage.setItem(CONNECTED_WALLET_STORAGE_KEY, JSON.stringify(payload));
  } catch {}
}

export function loadPersistedWalletConnection(): PersistedWalletConnection | null {
  try {
    const raw = localStorage.getItem(CONNECTED_WALLET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWalletConnection>;
    if (
      parsed &&
      typeof parsed.address === 'string' &&
      parsed.address.trim() &&
      (parsed.ecosystem === 'evm' || parsed.ecosystem === 'solana' || parsed.ecosystem === 'bitcoin')
    ) {
      return {
        ecosystem: parsed.ecosystem,
        providerId: parsed.providerId || 'watch-only',
        providerName: parsed.providerName || 'Saved Wallet',
        address: parsed.address.trim(),
        chainId: parsed.chainId,
        chainLabel: parsed.chainLabel || 'Mainnet',
        nativeSymbol: parsed.nativeSymbol || 'ETH',
        isWatchOnly: Boolean(parsed.isWatchOnly),
        connectedAt: parsed.connectedAt || new Date().toISOString()
      };
    }
  } catch {}
  return null;
}

export function clearPersistedWalletConnection(): void {
  try {
    localStorage.removeItem(CONNECTED_WALLET_STORAGE_KEY);
  } catch {}
}

/**
 * Checks whether any injected EVM wallet extension already has an authorized
 * connection for `targetAddress` (or any account) using silent `eth_accounts`
 * without triggering a popup prompt.
 */
export async function findAuthorizedEvmProviderQuietly(targetAddress?: string): Promise<{
  wallet: ConnectedWalletState;
  rawProvider: Eip1193Provider;
} | null> {
  try {
    const providers = await discoverInjectedWallets();
    const evmProviders = providers.filter((p) => p.ecosystem === 'evm' && p.rawProvider);
    for (const prov of evmProviders) {
      const evm = prov.rawProvider as Eip1193Provider;
      try {
        const accounts = ((await evm.request({ method: 'eth_accounts' })) as string[]) || [];
        const validAccounts = accounts.filter(Boolean);
        if (validAccounts.length === 0) continue;
        const matched = targetAddress
          ? validAccounts.find((a) => a.toLowerCase() === targetAddress.toLowerCase()) || validAccounts[0]
          : validAccounts[0];
        const chainId = ((await evm.request({ method: 'eth_chainId' })) as string) || '0x1';
        const meta = getEvmChainMeta(chainId);
        return {
          rawProvider: evm,
          wallet: {
            ecosystem: 'evm',
            providerId: prov.id,
            providerName: prov.name,
            address: matched,
            accounts: validAccounts,
            chainId: meta.chainId,
            chainLabel: meta.name,
            nativeSymbol: meta.symbol,
            balanceFormatted: null,
            balanceLoading: true,
            connectedAt: new Date().toISOString(),
            isWatchOnly: false
          }
        };
      } catch {
        // Provider unavailable or silent query blocked
      }
    }
  } catch {}
  return null;
}

