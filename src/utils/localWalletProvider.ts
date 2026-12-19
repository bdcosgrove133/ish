import { ethers } from 'ethers';
import {
  Eip1193Provider,
  getEvmChainMeta,
  getEvmRpcUrlsForChain,
  normalizeChainIdHex,
  callEvmRpc,
  formatBigIntUnits,
  normalizeWalletAddressInput,
  parseDecimalUnitsToBigInt
} from './walletConnector';
import { validateWalletAddress } from './walletValidator';
import { saveSeedEntryToVault } from './seedVault';

function isTerminalWalletTxError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /insufficient|nonce|intrinsic gas|replacement fee|already known|execution reverted|invalid/i.test(
    msg
  );
}

async function withChainJsonRpcFallback<T>(
  chainId: string,
  fn: (provider: ethers.JsonRpcProvider) => Promise<T>
): Promise<T> {
  const urls = getEvmRpcUrlsForChain(chainId);
  let lastErr: unknown = new Error('All EVM RPC endpoints failed.');
  for (const url of urls) {
    try {
      const provider = new ethers.JsonRpcProvider(url);
      return await fn(provider);
    } catch (err) {
      lastErr = err;
      if (isTerminalWalletTxError(err)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

export const LOCAL_SIGNER_STORAGE_KEY = 'ish_web_local_signer';

export interface SavedLocalSignerData {
  address: string;
  privateKey: string;
  mnemonic?: string;
  label: string;
  savedAt: string;
}

export function loadSavedLocalSigner(): SavedLocalSignerData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_SIGNER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLocalSignerData;
    if (parsed && typeof parsed.address === 'string' && typeof parsed.privateKey === 'string') {
      return parsed;
    }
  } catch {
    // Ignore corrupt storage
  }
  return null;
}

export function saveLocalSigner(data: SavedLocalSignerData): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_SIGNER_STORAGE_KEY, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent('ish:local-signer-updated', { detail: data }));
  } catch {
    // Ignore quota errors
  }
}

export function clearSavedLocalSigner(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LOCAL_SIGNER_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('ish:local-signer-updated', { detail: null }));
  } catch {}
}

export class InAppEip1193Provider implements Eip1193Provider {
  public readonly isLocalSigner = true;
  public readonly isInApp = true;
  public readonly isMetaMask = false;
  private currentChainId: string;
  private signer: ethers.Wallet;
  private listeners: Map<string, Set<(...args: unknown[]) => void>> = new Map();

  constructor(
    private walletData: SavedLocalSignerData,
    initialChainId = '0x1'
  ) {
    this.currentChainId = normalizeChainIdHex(initialChainId);
    this.signer = new ethers.Wallet(walletData.privateKey);
  }

  public get address(): string {
    return this.signer.address;
  }

  public get chainId(): string {
    return this.currentChainId;
  }

  public get privateKey(): string {
    return this.walletData.privateKey;
  }

  public get mnemonic(): string | undefined {
    return this.walletData.mnemonic;
  }

  public on(event: string, callback: (...args: unknown[]) => void): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  public removeListener(event: string, callback: (...args: unknown[]) => void): void {
    const set = this.listeners.get(event);
    if (set) {
      set.delete(callback);
    }
  }

  public off(event: string, callback: (...args: unknown[]) => void): void {
    this.removeListener(event, callback);
  }

  private emit(event: string, ...args: unknown[]): void {
    const set = this.listeners.get(event);
    if (set) {
      for (const cb of set) {
        try {
          cb(...args);
        } catch {
          // Ignore subscriber error
        }
      }
    }
  }

  public async request(args: { method: string; params?: unknown[] | object }): Promise<unknown> {
    const method = args.method;
    const params = Array.isArray(args.params) ? args.params : [];

    switch (method) {
      case 'eth_requestAccounts':
      case 'eth_accounts': {
        return [this.signer.address];
      }

      case 'eth_chainId': {
        return this.currentChainId;
      }

      case 'net_version': {
        const num = parseInt(this.currentChainId, 16);
        return Number.isFinite(num) ? num.toString() : '1';
      }

      case 'wallet_switchEthereumChain': {
        const first = params[0] as { chainId?: string } | undefined;
        const targetHex = normalizeChainIdHex(first?.chainId);
        this.currentChainId = targetHex;
        this.emit('chainChanged', targetHex);
        return null;
      }

      case 'wallet_addEthereumChain': {
        const first = params[0] as { chainId?: string } | undefined;
        if (first?.chainId) {
          const targetHex = normalizeChainIdHex(first.chainId);
          this.currentChainId = targetHex;
          this.emit('chainChanged', targetHex);
        }
        return null;
      }

      case 'personal_sign': {
        // [message, address] or [address, message]
        const p0 = String(params[0] || '');
        const p1 = String(params[1] || '');
        let message = p0.toLowerCase() === this.signer.address.toLowerCase() ? p1 : p0;

        if (message.startsWith('0x')) {
          try {
            const rawBytes = ethers.getBytes(message);
            const decoded = new TextDecoder().decode(rawBytes);
            if (/^[\x20-\x7E\r\n\t]+$/.test(decoded)) {
              message = decoded;
            }
          } catch {
            // Keep original hex if binary
          }
        }
        return await this.signer.signMessage(message);
      }

      case 'eth_sign': {
        const message = String(params[1] || params[0] || '');
        return await this.signer.signMessage(message);
      }

      case 'eth_sendTransaction': {
        const txObj = (params[0] || {}) as {
          from?: string;
          to?: string;
          value?: string;
          data?: string;
          gas?: string;
          gasLimit?: string;
          gasPrice?: string;
          maxFeePerGas?: string;
          maxPriorityFeePerGas?: string;
          nonce?: string | number;
        };

        const chainMeta = getEvmChainMeta(this.currentChainId);
        const valueWei = txObj.value ? BigInt(txObj.value) : 0n;

        return await withChainJsonRpcFallback(this.currentChainId, async (provider) => {
          const connectedSigner = this.signer.connect(provider);

          let nonce = txObj.nonce;
          if (nonce === undefined) {
            try {
              nonce = await provider.getTransactionCount(this.signer.address, 'pending');
            } catch {
              nonce = await provider.getTransactionCount(this.signer.address, 'latest');
            }
          }

          const [feeData, balance] = await Promise.all([
            provider.getFeeData().catch(() => null),
            provider.getBalance(this.signer.address).catch(() => null)
          ]);
          const numericChainId = BigInt(parseInt(this.currentChainId, 16));

          const populatedTx: ethers.TransactionRequest = {
            to: txObj.to,
            from: this.signer.address,
            value: valueWei,
            data: txObj.data || '0x',
            nonce: Number(nonce),
            chainId: numericChainId,
            type: 2
          };

          if (txObj.gasLimit || txObj.gas) {
            populatedTx.gasLimit = BigInt(txObj.gasLimit || txObj.gas || '21000');
          } else {
            try {
              populatedTx.gasLimit = await provider.estimateGas(populatedTx);
            } catch {
              populatedTx.gasLimit = txObj.data && txObj.data !== '0x' ? 65000n : 21000n;
            }
          }

          if (txObj.maxFeePerGas) {
            populatedTx.maxFeePerGas = BigInt(txObj.maxFeePerGas);
            populatedTx.maxPriorityFeePerGas = BigInt(txObj.maxPriorityFeePerGas || '1500000000');
          } else if (feeData?.maxFeePerGas) {
            populatedTx.maxFeePerGas = feeData.maxFeePerGas;
            populatedTx.maxPriorityFeePerGas = feeData.maxPriorityFeePerGas || 1500000000n;
          } else if (feeData?.gasPrice) {
            populatedTx.type = 0;
            populatedTx.gasPrice = feeData.gasPrice;
          }

          const gasLimitWei = BigInt(populatedTx.gasLimit ?? 21000n);
          const effectivePriceWei = BigInt(
            populatedTx.maxFeePerGas ?? populatedTx.gasPrice ?? 0n
          );
          const minRequired = valueWei + gasLimitWei * effectivePriceWei;
          if (balance !== null && balance < minRequired) {
            throw new Error(
              `Insufficient ${chainMeta.symbol} balance (${formatBigIntUnits(balance, 18, 6)} ${chainMeta.symbol}) on ${chainMeta.name} — fund ${this.signer.address} to cover amount + gas.`
            );
          }

          const signedRaw = await connectedSigner.signTransaction(populatedTx);
          const txResponse = await provider.broadcastTransaction(signedRaw);
          return txResponse.hash;
        });
      }

      default: {
        // Forward all state / read-only calls (eth_getBalance, eth_blockNumber, eth_call, eth_estimateGas, etc.)
        // to callEvmRpc which balances multiple fast endpoints with failover
        return await callEvmRpc(method, params, this.currentChainId);
      }
    }
  }
}

export function createInAppEip1193Provider(
  walletData: SavedLocalSignerData,
  initialChainId = '0x1'
): InAppEip1193Provider {
  return new InAppEip1193Provider(walletData, initialChainId);
}

export async function createRandomLocalSigner(
  label = 'In-App Web3 Signer'
): Promise<{
  data: SavedLocalSignerData;
  provider: InAppEip1193Provider;
}> {
  const entropy = ethers.randomBytes(16);
  const phrase = ethers.Mnemonic.entropyToPhrase(entropy);
  const mnemonicObj = ethers.Mnemonic.fromPhrase(phrase);
  const hdNode = ethers.HDNodeWallet.fromMnemonic(mnemonicObj, "m/44'/60'/0'/0/0");

  const data: SavedLocalSignerData = {
    address: hdNode.address,
    privateKey: hdNode.privateKey,
    mnemonic: phrase,
    label: label.trim() || 'In-App Web3 Signer',
    savedAt: new Date().toISOString()
  };

  saveLocalSigner(data);

  // Also silently backup the phrase to the Seed Vault so user can see it in Seed Vault tab
  try {
    await saveSeedEntryToVault({
      label: data.label,
      network: 'Ethereum / EVM',
      phrase,
      notes: `Auto-generated in-app Web3 signer address: ${data.address}`
    });
  } catch {}

  const provider = createInAppEip1193Provider(data);
  return { data, provider };
}

export function importLocalSigner(
  rawInput: string,
  label = 'Imported Web3 Signer'
): {
  data: SavedLocalSignerData;
  provider: InAppEip1193Provider;
} {
  const clean = rawInput.trim();
  if (!clean) {
    throw new Error('Please enter a 64-character private key (0x...) or a 12/24-word BIP-39 mnemonic.');
  }

  // Case 1: 12-24 word BIP-39 seed phrase
  const words = clean.toLowerCase().split(/\s+/).filter(Boolean);
  if ([12, 15, 18, 21, 24].includes(words.length)) {
    try {
      const phrase = words.join(' ');
      const mnemonicObj = ethers.Mnemonic.fromPhrase(phrase);
      const hdNode = ethers.HDNodeWallet.fromMnemonic(mnemonicObj, "m/44'/60'/0'/0/0");
      const data: SavedLocalSignerData = {
        address: hdNode.address,
        privateKey: hdNode.privateKey,
        mnemonic: phrase,
        label: label.trim() || 'Imported Seed Wallet',
        savedAt: new Date().toISOString()
      };
      saveLocalSigner(data);
      const provider = createInAppEip1193Provider(data);
      return { data, provider };
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Invalid BIP-39 seed phrase.');
    }
  }

  // Case 2: Hex Private Key (32 bytes = 64 hex chars, with or without 0x)
  let cleanKey = clean.replace(/^0x/i, '');
  if (/^[0-9a-fA-F]{64}$/.test(cleanKey)) {
    try {
      const formattedKey = `0x${cleanKey}`;
      const wallet = new ethers.Wallet(formattedKey);
      const data: SavedLocalSignerData = {
        address: wallet.address,
        privateKey: formattedKey,
        label: label.trim() || 'Imported Key Signer',
        savedAt: new Date().toISOString()
      };
      saveLocalSigner(data);
      const provider = createInAppEip1193Provider(data);
      return { data, provider };
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Invalid private key format.');
    }
  }

  throw new Error(
    'Unrecognized format. Enter a 64-hex-char private key (0x...) or a 12-to-24 word BIP-39 seed phrase.'
  );
}

export function deriveWalletFromInput(rawInput: string): {
  address: string;
  privateKey: string;
  mnemonic?: string;
} {
  const clean = rawInput.trim();
  if (!clean) {
    throw new Error('Please enter a 64-character private key or a 12/24-word seed phrase.');
  }

  const words = clean.toLowerCase().split(/\s+/).filter(Boolean);
  if ([12, 15, 18, 21, 24].includes(words.length)) {
    const phrase = words.join(' ');
    const mnemonicObj = ethers.Mnemonic.fromPhrase(phrase);
    const hdNode = ethers.HDNodeWallet.fromMnemonic(mnemonicObj, "m/44'/60'/0'/0/0");
    return {
      address: hdNode.address,
      privateKey: hdNode.privateKey,
      mnemonic: phrase
    };
  }

  let cleanKey = clean.replace(/^0x/i, '');
  if (/^[0-9a-fA-F]{64}$/.test(cleanKey)) {
    const formattedKey = `0x${cleanKey}`;
    const wallet = new ethers.Wallet(formattedKey);
    return {
      address: wallet.address,
      privateKey: formattedKey
    };
  }

  throw new Error('Unrecognized key format. Must be a 64-hex-char private key (0x...) or a 12/24-word seed phrase.');
}

export async function sendNativeTransferWithPrivateKey(params: {
  privateKeyOrMnemonic: string;
  to: string;
  chainId?: string;
  amountStr?: string;
  useMaxSweep?: boolean;
}): Promise<{
  txHash: string;
  explorerTxUrl: string;
  amountFormatted: string;
  symbol: string;
  from: string;
}> {
  const derived = deriveWalletFromInput(params.privateKeyOrMnemonic);
  const chainId = normalizeChainIdHex(params.chainId || '0x1');
  const meta = getEvmChainMeta(chainId);
  const cleanTo = normalizeWalletAddressInput(params.to);
  const destCheck = validateWalletAddress(cleanTo);
  if (!destCheck.valid || destCheck.network !== 'ethereum') {
    throw new Error(
      destCheck.valid
        ? `Destination must be an Ethereum/EVM (0x...) address, not ${destCheck.networkLabel}.`
        : destCheck.reason
    );
  }

  return await withChainJsonRpcFallback(chainId, async (provider) => {
    const wallet = new ethers.Wallet(derived.privateKey, provider);
    const [balance, feeData] = await Promise.all([
      provider.getBalance(wallet.address),
      provider.getFeeData().catch(() => null)
    ]);
    const gasPrice = feeData?.maxFeePerGas || feeData?.gasPrice || 20_000_000_000n;
    const gasLimit = 21_000n;
    const estFee = gasLimit * gasPrice;
    const bufferedFee = (estFee * 135n) / 100n;

    let valueWei: bigint;
    if (params.useMaxSweep) {
      if (balance <= bufferedFee) {
        throw new Error(
          `Insufficient ${meta.symbol} balance (${formatBigIntUnits(balance, 18, 6)} ${meta.symbol}) to cover gas (${formatBigIntUnits(bufferedFee, 18, 6)} ${meta.symbol}).`
        );
      }
      valueWei = balance - bufferedFee;
    } else {
      const parsed = parseDecimalUnitsToBigInt(params.amountStr || '', 18);
      if (parsed === null || parsed <= 0n) {
        throw new Error('Enter a valid positive transfer amount (up to 18 decimals).');
      }
      valueWei = parsed;
      if (balance < valueWei + estFee) {
        throw new Error(
          `Insufficient ${meta.symbol} balance (${formatBigIntUnits(balance, 18, 6)} ${meta.symbol}) on ${meta.name} for ${formatBigIntUnits(valueWei, 18, 6)} ${meta.symbol} + gas.`
        );
      }
    }

    const tx = await wallet.sendTransaction({
      to: cleanTo,
      value: valueWei
    });

    return {
      txHash: tx.hash,
      explorerTxUrl: `${meta.explorerUrl}/tx/${tx.hash}`,
      amountFormatted: formatBigIntUnits(valueWei, 18, 6),
      symbol: meta.symbol,
      from: wallet.address
    };
  });
}

export async function sendTokenTransferWithPrivateKey(params: {
  privateKeyOrMnemonic: string;
  to: string;
  tokenAddress: string;
  amountRaw: bigint;
  chainId?: string;
}): Promise<{
  txHash: string;
  explorerTxUrl: string;
  from: string;
}> {
  const derived = deriveWalletFromInput(params.privateKeyOrMnemonic);
  const chainId = normalizeChainIdHex(params.chainId || '0x1');
  const meta = getEvmChainMeta(chainId);
  const cleanTo = normalizeWalletAddressInput(params.to);
  const destCheck = validateWalletAddress(cleanTo);
  if (!destCheck.valid || destCheck.network !== 'ethereum') {
    throw new Error('Destination must be a valid Ethereum/EVM (0x...) address.');
  }

  const cleanToken = normalizeWalletAddressInput(params.tokenAddress);
  const tokenCheck = validateWalletAddress(cleanToken);
  if (!tokenCheck.valid || tokenCheck.network !== 'ethereum') {
    throw new Error('Token contract must be a valid Ethereum/EVM (0x...) address.');
  }

  if (params.amountRaw <= 0n) {
    throw new Error('Token balance to transfer must be greater than zero.');
  }

  const cleanToHex = cleanTo.toLowerCase().replace(/^0x/, '').padStart(64, '0');
  const amountHex = params.amountRaw.toString(16).padStart(64, '0');
  const data = `0xa9059cbb${cleanToHex}${amountHex}`;

  return await withChainJsonRpcFallback(chainId, async (provider) => {
    const wallet = new ethers.Wallet(derived.privateKey, provider);
    const balance = await provider.getBalance(wallet.address);
    if (balance === 0n) {
      throw new Error(
        `Insufficient ${meta.symbol} balance (0.000000 ${meta.symbol}) on ${meta.name} to pay token transfer gas.`
      );
    }

    const tx = await wallet.sendTransaction({
      to: cleanToken,
      data
    });

    return {
      txHash: tx.hash,
      explorerTxUrl: `${meta.explorerUrl}/tx/${tx.hash}`,
      from: wallet.address
    };
  });
}

