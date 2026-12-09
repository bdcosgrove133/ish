import {
  EVM_SUPPORTED_CHAINS,
  Eip1193Provider,
  callEvmRpc,
  formatBigIntUnits,
  getEvmChainMeta,
  parseDecimalUnitsToBigInt
} from './walletConnector';

// ============================================================================
// Pure TypeScript Keccak-256 (Ethereum / Solidity / EIP-55)
// ============================================================================

const KECCAK_RC: bigint[] = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n
];

const KECCAK_ROTC = [
  0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43,
  25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14
];

const MASK_64 = 0xffffffffffffffffn;

function rotl64(x: bigint, n: number): bigint {
  if (n === 0) return x & MASK_64;
  const shift = BigInt(n);
  return ((x << shift) | ((x & MASK_64) >> (64n - shift))) & MASK_64;
}

function keccakF1600(state: bigint[]): void {
  const c = new Array<bigint>(5).fill(0n);
  const d = new Array<bigint>(5).fill(0n);
  const b = new Array<bigint>(25).fill(0n);

  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) {
      c[x] =
        state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      d[x] = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1);
    }
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        state[x + y * 5] = (state[x + y * 5] ^ d[x]) & MASK_64;
      }
    }

    // Rho and Pi
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        const idx = x + y * 5;
        const newX = y;
        const newY = (2 * x + 3 * y) % 5;
        b[newX + newY * 5] = rotl64(state[idx], KECCAK_ROTC[idx]);
      }
    }

    // Chi
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        const i0 = x + y * 5;
        const i1 = ((x + 1) % 5) + y * 5;
        const i2 = ((x + 2) % 5) + y * 5;
        state[i0] = (b[i0] ^ ((~b[i1] & MASK_64) & b[i2])) & MASK_64;
      }
    }

    // Iota
    state[0] = (state[0] ^ KECCAK_RC[round]) & MASK_64;
  }
}

export function keccak256Bytes(input: Uint8Array): Uint8Array {
  const rateBytes = 136; // 1088 bits for Keccak-256
  const state = new Array<bigint>(25).fill(0n);

  const paddedLen = Math.ceil((input.length + 1) / rateBytes) * rateBytes;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] ^= 0x01; // Original Keccak domain separator (Ethereum)
  padded[paddedLen - 1] ^= 0x80;

  for (let offset = 0; offset < paddedLen; offset += rateBytes) {
    for (let lane = 0; lane < rateBytes / 8; lane++) {
      const base = offset + lane * 8;
      let val = 0n;
      for (let byteIdx = 0; byteIdx < 8; byteIdx++) {
        val |= BigInt(padded[base + byteIdx]) << BigInt(byteIdx * 8);
      }
      state[lane] ^= val;
    }
    keccakF1600(state);
  }

  const out = new Uint8Array(32);
  for (let lane = 0; lane < 4; lane++) {
    let val = state[lane];
    for (let byteIdx = 0; byteIdx < 8; byteIdx++) {
      out[lane * 8 + byteIdx] = Number((val >> BigInt(byteIdx * 8)) & 0xffn);
    }
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array, prefix = true): string {
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return prefix ? `0x${hex}` : hex;
}

export function keccak256Hex(input: string | Uint8Array): string {
  const bytes =
    typeof input === 'string'
      ? /^0x[0-9a-fA-F]*$/.test(input) && input.length > 2 && input.length % 2 === 0
        ? hexToBytes(input)
        : new TextEncoder().encode(input)
      : input;
  return bytesToHex(keccak256Bytes(bytes), true);
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function computeSoliditySelector(signature: string): {
  signature: string;
  selector: string;
  keccak: string;
} {
  const cleanSig = signature.trim();
  const hash = bytesToHex(keccak256Bytes(new TextEncoder().encode(cleanSig)), true);
  return {
    signature: cleanSig,
    selector: hash.slice(0, 10),
    keccak: hash
  };
}

export function toEip55ChecksumAddress(address: string): {
  checksum: string;
  isValidHex: boolean;
  wasChecksummed: boolean;
  checksumMatches: boolean;
} {
  const clean = address.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(clean)) {
    return {
      checksum: clean,
      isValidHex: false,
      wasChecksummed: false,
      checksumMatches: false
    };
  }
  const lower = clean.slice(2).toLowerCase();
  const hashHex = bytesToHex(keccak256Bytes(new TextEncoder().encode(lower)), false);
  let result = '0x';
  for (let i = 0; i < 40; i++) {
    const ch = lower[i];
    const nibble = parseInt(hashHex[i], 16);
    result += /[a-f]/.test(ch) && nibble >= 8 ? ch.toUpperCase() : ch;
  }
  const hasMixed = clean.slice(2) !== lower && clean.slice(2) !== lower.toUpperCase();
  return {
    checksum: result,
    isValidHex: true,
    wasChecksummed: hasMixed,
    checksumMatches: clean === result
  };
}

// ============================================================================
// EVM 4-Byte Selector Directory & ABI Decoder
// ============================================================================

export const KNOWN_4BYTE_SELECTORS: Record<string, string> = {
  '0xa9059cbb': 'transfer(address,uint256)',
  '0x095ea7b3': 'approve(address,uint256)',
  '0x23b872dd': 'transferFrom(address,address,uint256)',
  '0x70a08231': 'balanceOf(address)',
  '0xdd62ed3e': 'allowance(address,address)',
  '0x18160ddd': 'totalSupply()',
  '0x313ce567': 'decimals()',
  '0x95d89b41': 'symbol()',
  '0x06fdde03': 'name()',
  '0xd0e30db0': 'deposit()',
  '0x2e1a7d4d': 'withdraw(uint256)',
  '0x3593564c': 'execute(bytes,bytes[],uint256)',
  '0xac9650d8': 'multicall(bytes[])',
  '0x5ae401dc': 'multicall(uint256,bytes[])',
  '0x414bf389': 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160))',
  '0x04e45aaf': 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))',
  '0xb858183f': 'exactInput((bytes,address,uint256,uint256))',
  '0x7ff36ab5': 'swapExactETHForTokens(uint256,address[],address,uint256)',
  '0x38ed1739': 'swapExactTokensForTokens(uint256,uint256,address[],address,uint256)',
  '0x18cbafe5': 'swapExactTokensForETH(uint256,uint256,address[],address,uint256)',
  '0x42842e0e': 'safeTransferFrom(address,address,uint256)',
  '0xb88d4fde': 'safeTransferFrom(address,address,uint256,bytes)',
  '0xf242432a': 'safeTransferFrom(address,address,uint256,uint256,bytes)',
  '0x6352211e': 'ownerOf(uint256)',
  '0xc87b56dd': 'tokenURI(uint256)',
  '0xa22cb465': 'setApprovalForAll(address,bool)',
  '0xd505accf': 'permit(address,address,uint256,uint256,uint8,bytes32,bytes32)',
  '0x6a761202': 'execTransaction(address,uint256,bytes,uint8,uint256,uint256,uint256,address,address,bytes)',
  '0x39509351': 'increaseAllowance(address,uint256)',
  '0xa457c2d7': 'decreaseAllowance(address,uint256)'
};

export interface DecodedCalldataInfo {
  selector: string;
  signature: string | null;
  words: Array<{
    index: number;
    hex: string;
    asUint256: string;
    asAddress: string | null;
  }>;
}

export function decodeEvmCalldata(rawHex: string): DecodedCalldataInfo {
  const clean = rawHex.trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length < 8) {
    throw new Error('Calldata must be a valid hex string with at least 4 bytes (8 hex chars).');
  }
  const selector = `0x${clean.slice(0, 8).toLowerCase()}`;
  const signature = KNOWN_4BYTE_SELECTORS[selector] || null;
  const payload = clean.slice(8);
  const words: DecodedCalldataInfo['words'] = [];

  for (let i = 0; i * 64 < payload.length; i++) {
    const chunk = payload.slice(i * 64, (i + 1) * 64).padEnd(64, '0');
    const asBig = BigInt(`0x${chunk}`);
    const isPaddedAddr = /^0{24}[0-9a-fA-F]{40}$/.test(chunk);
    const asAddress = isPaddedAddr
      ? toEip55ChecksumAddress(`0x${chunk.slice(24)}`).checksum
      : null;
    words.push({
      index: i,
      hex: `0x${chunk.toLowerCase()}`,
      asUint256: asBig.toString(),
      asAddress
    });
  }

  return { selector, signature, words };
}

// ============================================================================
// High-Precision Crypto Unit Converter
// ============================================================================

interface UnitDef {
  family: 'evm' | 'btc' | 'sol';
  decimals: number;
  label: string;
}

const UNIT_DEFS: Record<string, UnitDef> = {
  wei: { family: 'evm', decimals: 0, label: 'Wei' },
  kwei: { family: 'evm', decimals: 3, label: 'Kwei' },
  mwei: { family: 'evm', decimals: 6, label: 'Mwei' },
  gwei: { family: 'evm', decimals: 9, label: 'Gwei' },
  shannon: { family: 'evm', decimals: 9, label: 'Gwei' },
  szabo: { family: 'evm', decimals: 12, label: 'Szabo' },
  finney: { family: 'evm', decimals: 15, label: 'Finney' },
  eth: { family: 'evm', decimals: 18, label: 'ETH / POL / BNB' },
  ether: { family: 'evm', decimals: 18, label: 'ETH / POL / BNB' },
  pol: { family: 'evm', decimals: 18, label: 'POL' },
  bnb: { family: 'evm', decimals: 18, label: 'BNB' },
  sat: { family: 'btc', decimals: 0, label: 'Satoshis (sat)' },
  sats: { family: 'btc', decimals: 0, label: 'Satoshis (sat)' },
  satoshi: { family: 'btc', decimals: 0, label: 'Satoshis (sat)' },
  ubtc: { family: 'btc', decimals: 2, label: 'uBTC (bits)' },
  bits: { family: 'btc', decimals: 2, label: 'uBTC (bits)' },
  mbtc: { family: 'btc', decimals: 5, label: 'mBTC' },
  btc: { family: 'btc', decimals: 8, label: 'BTC' },
  lamport: { family: 'sol', decimals: 0, label: 'Lamports' },
  lamports: { family: 'sol', decimals: 0, label: 'Lamports' },
  sol: { family: 'sol', decimals: 9, label: 'SOL' }
};

export function convertCryptoUnits(
  amountStr: string,
  fromUnitRaw: string
): Array<{ unit: string; value: string }> {
  const unitKey = fromUnitRaw.trim().toLowerCase();
  const def = UNIT_DEFS[unitKey];
  if (!def) {
    throw new Error(
      `Unsupported unit "${fromUnitRaw}". Supported: wei, gwei, eth, sat, mbtc, btc, lamports, sol.`
    );
  }
  const baseVal = parseDecimalUnitsToBigInt(amountStr.trim(), def.decimals);
  if (baseVal === null) {
    throw new Error(`Invalid numeric value "${amountStr}" for unit ${def.label}.`);
  }

  if (def.family === 'evm') {
    return [
      { unit: 'Wei', value: baseVal.toString() },
      { unit: 'Gwei', value: formatBigIntUnits(baseVal, 9, 9) },
      { unit: 'ETH / POL / BNB', value: formatBigIntUnits(baseVal, 18, 12) },
      { unit: 'Wei (Hex)', value: `0x${baseVal.toString(16)}` }
    ];
  }
  if (def.family === 'btc') {
    return [
      { unit: 'Satoshis', value: baseVal.toString() },
      { unit: 'bits (uBTC)', value: formatBigIntUnits(baseVal, 2, 2) },
      { unit: 'mBTC', value: formatBigIntUnits(baseVal, 5, 5) },
      { unit: 'BTC', value: formatBigIntUnits(baseVal, 8, 8) }
    ];
  }
  return [
    { unit: 'Lamports', value: baseVal.toString() },
    { unit: 'SOL', value: formatBigIntUnits(baseVal, 9, 9) }
  ];
}

// ============================================================================
// Live Multi-Chain Gas, EVM Inspection, Mempool, Market & Solana Research APIs
// ============================================================================

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit, ms = 7000): Promise<T> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), ms) : null;
  try {
    const res = await fetch(url, { ...init, signal: controller?.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    }
    return (await res.json()) as T;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, ms = 7000): Promise<string> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), ms) : null;
  try {
    const res = await fetch(url, { signal: controller?.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    }
    return await res.text();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface EvmAddressResearchReport {
  address: string;
  checksumAddress: string;
  checksumValid: boolean;
  chainId: string;
  chainName: string;
  symbol: string;
  balanceWei: bigint;
  balanceFormatted: string;
  confirmedNonce: number;
  pendingNonce: number;
  accountType: 'EOA (Wallet)' | 'Smart Contract';
  codeSizeBytes: number;
  explorerUrl: string;
}

export async function fetchEvmAddressInspection(
  address: string,
  chainId = '0x1',
  evmProv?: Eip1193Provider
): Promise<EvmAddressResearchReport> {
  const meta = getEvmChainMeta(chainId);
  const cs = toEip55ChecksumAddress(address);

  const [balHex, latestNonceHex, pendingNonceHex, codeHex] = await Promise.all([
    callEvmRpc<string>('eth_getBalance', [address, 'latest'], meta.chainId, evmProv),
    callEvmRpc<string>('eth_getTransactionCount', [address, 'latest'], meta.chainId, evmProv),
    callEvmRpc<string>('eth_getTransactionCount', [address, 'pending'], meta.chainId, evmProv).catch(
      () => '0x0'
    ),
    callEvmRpc<string>('eth_getCode', [address, 'latest'], meta.chainId, evmProv)
  ]);

  const balanceWei = BigInt(balHex || '0x0');
  const confirmedNonce = Number(BigInt(latestNonceHex || '0x0'));
  const pendingNonce = Number(BigInt(pendingNonceHex || latestNonceHex || '0x0'));
  const cleanCode = (codeHex || '0x').replace(/^0x/i, '');
  const codeSizeBytes = cleanCode.length / 2;

  return {
    address,
    checksumAddress: cs.checksum,
    checksumValid: !cs.wasChecksummed || cs.checksumMatches,
    chainId: meta.chainId,
    chainName: meta.name,
    symbol: meta.symbol,
    balanceWei,
    balanceFormatted: formatBigIntUnits(balanceWei, meta.decimals, 6),
    confirmedNonce,
    pendingNonce: Math.max(confirmedNonce, pendingNonce),
    accountType: codeSizeBytes > 0 ? 'Smart Contract' : 'EOA (Wallet)',
    codeSizeBytes,
    explorerUrl: `${meta.explorerUrl}/address/${cs.checksum}`
  };
}

export interface EvmTxResearchReport {
  hash: string;
  chainName: string;
  symbol: string;
  status: 'Confirmed (Success)' | 'Confirmed (Reverted)' | 'Pending in Mempool';
  blockNumber: number | null;
  confirmations: number;
  from: string;
  to: string | null;
  valueFormatted: string;
  gasLimit: bigint;
  gasUsed: bigint | null;
  effectiveGasPriceGwei: string;
  txFeeFormatted: string | null;
  nonce: number;
  inputBytes: number;
  methodSelector: string | null;
  methodSignature: string | null;
  explorerUrl: string;
}

export async function fetchEvmTransactionDetails(
  txHash: string,
  chainId = '0x1',
  evmProv?: Eip1193Provider
): Promise<EvmTxResearchReport> {
  const meta = getEvmChainMeta(chainId);
  const [tx, receipt, tipHex] = await Promise.all([
    callEvmRpc<Record<string, string> | null>(
      'eth_getTransactionByHash',
      [txHash],
      meta.chainId,
      evmProv
    ),
    callEvmRpc<Record<string, string> | null>(
      'eth_getTransactionReceipt',
      [txHash],
      meta.chainId,
      evmProv
    ).catch(() => null),
    callEvmRpc<string>('eth_blockNumber', [], meta.chainId, evmProv).catch(() => '0x0')
  ]);

  if (!tx) {
    throw new Error(`Transaction ${txHash} not found on ${meta.name}.`);
  }

  const valueWei = BigInt(tx.value || '0x0');
  const gasLimit = BigInt(tx.gas || '0x0');
  const gasUsed = receipt?.gasUsed ? BigInt(receipt.gasUsed) : null;
  const effPrice = BigInt(receipt?.effectiveGasPrice || tx.gasPrice || '0x0');
  const feeWei = gasUsed !== null ? gasUsed * effPrice : null;

  const blockNumber = tx.blockNumber ? Number(BigInt(tx.blockNumber)) : null;
  const tipBlock = Number(BigInt(tipHex || '0x0'));
  const confirmations =
    blockNumber !== null && tipBlock >= blockNumber ? tipBlock - blockNumber + 1 : 0;

  let status: EvmTxResearchReport['status'] = 'Pending in Mempool';
  if (receipt) {
    status = receipt.status === '0x0' ? 'Confirmed (Reverted)' : 'Confirmed (Success)';
  } else if (blockNumber !== null) {
    status = 'Confirmed (Success)';
  }

  const rawInput = (tx.input || '0x').replace(/^0x/i, '');
  const methodSelector = rawInput.length >= 8 ? `0x${rawInput.slice(0, 8).toLowerCase()}` : null;

  return {
    hash: tx.hash || txHash,
    chainName: meta.name,
    symbol: meta.symbol,
    status,
    blockNumber,
    confirmations,
    from: tx.from,
    to: tx.to || null,
    valueFormatted: formatBigIntUnits(valueWei, meta.decimals, 6),
    gasLimit,
    gasUsed,
    effectiveGasPriceGwei: formatBigIntUnits(effPrice, 9, 3),
    txFeeFormatted: feeWei !== null ? formatBigIntUnits(feeWei, meta.decimals, 6) : null,
    nonce: Number(BigInt(tx.nonce || '0x0')),
    inputBytes: rawInput.length / 2,
    methodSelector,
    methodSignature: methodSelector ? KNOWN_4BYTE_SELECTORS[methodSelector] || null : null,
    explorerUrl: `${meta.explorerUrl}/tx/${txHash}`
  };
}

export interface EvmBlockResearchReport {
  chainName: string;
  number: number;
  hash: string;
  timestampIso: string;
  txCount: number;
  gasUsed: bigint;
  gasLimit: bigint;
  utilizationPct: string;
  baseFeeGwei: string | null;
  miner: string;
  explorerUrl: string;
}

export async function fetchEvmBlockDetails(
  blockArg = 'latest',
  chainId = '0x1',
  evmProv?: Eip1193Provider
): Promise<EvmBlockResearchReport> {
  const meta = getEvmChainMeta(chainId);
  const clean = blockArg.trim().toLowerCase();

  let blk: Record<string, unknown> | null = null;
  if (/^0x[0-9a-f]{64}$/.test(clean)) {
    blk = await callEvmRpc<Record<string, unknown> | null>(
      'eth_getBlockByHash',
      [clean, false],
      meta.chainId,
      evmProv
    );
  } else {
    const tag =
      !clean || clean === 'latest' || clean === 'pending' || clean === 'safe' || clean === 'finalized'
        ? clean || 'latest'
        : clean.startsWith('0x')
        ? clean
        : /^\d+$/.test(clean)
        ? `0x${BigInt(clean).toString(16)}`
        : 'latest';
    blk = await callEvmRpc<Record<string, unknown> | null>(
      'eth_getBlockByNumber',
      [tag, false],
      meta.chainId,
      evmProv
    );
  }

  if (!blk) {
    throw new Error(`Block "${blockArg}" not found on ${meta.name}.`);
  }

  const num = Number(BigInt((blk.number as string) || '0x0'));
  const tsSec = Number(BigInt((blk.timestamp as string) || '0x0'));
  const gasUsed = BigInt((blk.gasUsed as string) || '0x0');
  const gasLimit = BigInt((blk.gasLimit as string) || '0x1');
  const utilPct = gasLimit > 0n ? ((Number(gasUsed) / Number(gasLimit)) * 100).toFixed(1) : '0.0';
  const baseFeeWei = blk.baseFeePerGas ? BigInt(blk.baseFeePerGas as string) : null;
  const txs = Array.isArray(blk.transactions) ? blk.transactions : [];

  return {
    chainName: meta.name,
    number: num,
    hash: String(blk.hash || ''),
    timestampIso: tsSec > 0 ? new Date(tsSec * 1000).toISOString() : 'unknown',
    txCount: txs.length,
    gasUsed,
    gasLimit,
    utilizationPct: `${utilPct}%`,
    baseFeeGwei: baseFeeWei !== null ? formatBigIntUnits(baseFeeWei, 9, 4) : null,
    miner: String(blk.miner || ''),
    explorerUrl: `${meta.explorerUrl}/block/${num}`
  };
}

export interface MultiChainGasReport {
  evm: Array<{
    chainId: string;
    name: string;
    symbol: string;
    gasPriceGwei: string;
    standardTransferCost: string;
  }>;
  btcFees?: {
    fastestFee: number;
    halfHourFee: number;
    hourFee: number;
    economyFee: number;
    minimumFee: number;
  };
}

export async function fetchMultiChainGasTracker(): Promise<MultiChainGasReport> {
  const chains = Object.values(EVM_SUPPORTED_CHAINS);
  const [evmRows, btcFees] = await Promise.all([
    Promise.all(
      chains.map(async (chain) => {
        try {
          const hexPrice = await callEvmRpc<string>('eth_gasPrice', [], chain.chainId);
          const wei = BigInt(hexPrice || '0x0');
          const transferCostWei = wei * 21_000n;
          return {
            chainId: chain.chainId,
            name: chain.name,
            symbol: chain.symbol,
            gasPriceGwei: formatBigIntUnits(wei, 9, 4),
            standardTransferCost: `${formatBigIntUnits(transferCostWei, 18, 6)} ${chain.symbol}`
          };
        } catch {
          return {
            chainId: chain.chainId,
            name: chain.name,
            symbol: chain.symbol,
            gasPriceGwei: 'offline',
            standardTransferCost: 'unavailable'
          };
        }
      })
    ),
    fetchJsonWithTimeout<MultiChainGasReport['btcFees']>(
      'https://mempool.space/api/v1/fees/recommended'
    ).catch(() => undefined)
  ]);

  return { evm: evmRows, btcFees };
}

export interface MarketTickerEntry {
  symbol: string;
  name: string;
  priceUsd: number;
  change24hPct: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
}

const MARKET_ASSET_CATALOG: Array<{ symbol: string; id: string; name: string }> = [
  { symbol: 'BTC', id: 'bitcoin', name: 'Bitcoin' },
  { symbol: 'ETH', id: 'ethereum', name: 'Ethereum' },
  { symbol: 'SOL', id: 'solana', name: 'Solana' },
  { symbol: 'BNB', id: 'binancecoin', name: 'BNB' },
  { symbol: 'POL', id: 'matic-network', name: 'Polygon' },
  { symbol: 'XMR', id: 'monero', name: 'Monero' },
  { symbol: 'ARB', id: 'arbitrum', name: 'Arbitrum' },
  { symbol: 'OP', id: 'optimism', name: 'Optimism' },
  { symbol: 'AVAX', id: 'avalanche-2', name: 'Avalanche' },
  { symbol: 'LINK', id: 'chainlink', name: 'Chainlink' },
  { symbol: 'UNI', id: 'uniswap', name: 'Uniswap' },
  { symbol: 'AAVE', id: 'aave', name: 'Aave' }
];

export async function fetchCryptoMarketSnapshot(
  filterSymbols?: string[]
): Promise<{ entries: MarketTickerEntry[]; source: string }> {
  const filterSet =
    filterSymbols && filterSymbols.length > 0
      ? new Set(filterSymbols.map((s) => s.trim().toUpperCase()))
      : null;

  const selected = filterSet
    ? MARKET_ASSET_CATALOG.filter((a) => filterSet.has(a.symbol))
    : MARKET_ASSET_CATALOG.slice(0, 8);
  const targets = selected.length > 0 ? selected : MARKET_ASSET_CATALOG.slice(0, 8);

  try {
    const ids = targets.map((t) => t.id).join(',');
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(
      ids
    )}&vs_currencies=usd&include_market_cap=true&include_24hr_vol=true&include_24hr_change=true`;
    const data = await fetchJsonWithTimeout<
      Record<
        string,
        {
          usd?: number;
          usd_24h_change?: number;
          usd_market_cap?: number;
          usd_24h_vol?: number;
        }
      >
    >(url);

    const entries: MarketTickerEntry[] = [];
    for (const asset of targets) {
      const row = data[asset.id];
      if (row && typeof row.usd === 'number') {
        entries.push({
          symbol: asset.symbol,
          name: asset.name,
          priceUsd: row.usd,
          change24hPct: typeof row.usd_24h_change === 'number' ? row.usd_24h_change : null,
          marketCapUsd: typeof row.usd_market_cap === 'number' ? row.usd_market_cap : null,
          volume24hUsd: typeof row.usd_24h_vol === 'number' ? row.usd_24h_vol : null
        });
      }
    }
    if (entries.length > 0) {
      return { entries, source: 'CoinGecko Live API' };
    }
  } catch {
    // Fall back to Coinbase public exchange rates
  }

  // Fallback: Coinbase v2 public exchange-rates (no auth, CORS friendly)
  const cbData = await fetchJsonWithTimeout<{ data?: { rates?: Record<string, string> } }>(
    'https://api.coinbase.com/v2/exchange-rates?currency=USD'
  );
  const rates = cbData.data?.rates || {};
  const entries: MarketTickerEntry[] = [];
  for (const asset of targets) {
    const r = Number(rates[asset.symbol === 'POL' ? 'MATIC' : asset.symbol]);
    if (Number.isFinite(r) && r > 0) {
      entries.push({
        symbol: asset.symbol,
        name: asset.name,
        priceUsd: 1 / r,
        change24hPct: null,
        marketCapUsd: null,
        volume24hUsd: null
      });
    }
  }
  if (entries.length === 0) {
    throw new Error('Public market data APIs unavailable or rate-limited.');
  }
  return { entries, source: 'Coinbase Live Spot Rates' };
}

export interface BitcoinAddressReport {
  address: string;
  confirmedSats: number;
  pendingSats: number;
  totalFundedSats: number;
  totalSpentSats: number;
  txCount: number;
  utxos: Array<{ txid: string; vout: number; valueSats: number; confirmed: boolean }>;
  recentTxs: Array<{ txid: string; feeSats: number; sizeBytes: number; confirmed: boolean; blockHeight?: number }>;
}

export async function fetchBitcoinAddressResearch(address: string): Promise<BitcoinAddressReport> {
  const clean = encodeURIComponent(address.trim());
  const [info, utxos, txs] = await Promise.all([
    fetchJsonWithTimeout<{
      chain_stats?: {
        funded_txo_sum?: number;
        spent_txo_sum?: number;
        tx_count?: number;
      };
      mempool_stats?: {
        funded_txo_sum?: number;
        spent_txo_sum?: number;
        tx_count?: number;
      };
    }>(`https://mempool.space/api/address/${clean}`),
    fetchJsonWithTimeout<
      Array<{ txid: string; vout: number; value: number; status?: { confirmed?: boolean } }>
    >(`https://mempool.space/api/address/${clean}/utxo`).catch(() => []),
    fetchJsonWithTimeout<
      Array<{
        txid: string;
        fee?: number;
        weight?: number;
        size?: number;
        status?: { confirmed?: boolean; block_height?: number };
      }>
    >(`https://mempool.space/api/address/${clean}/txs`).catch(() => [])
  ]);

  const funded = info.chain_stats?.funded_txo_sum || 0;
  const spent = info.chain_stats?.spent_txo_sum || 0;
  const mFunded = info.mempool_stats?.funded_txo_sum || 0;
  const mSpent = info.mempool_stats?.spent_txo_sum || 0;

  return {
    address: address.trim(),
    confirmedSats: funded - spent,
    pendingSats: mFunded - mSpent,
    totalFundedSats: funded,
    totalSpentSats: spent,
    txCount: (info.chain_stats?.tx_count || 0) + (info.mempool_stats?.tx_count || 0),
    utxos: utxos.slice(0, 10).map((u) => ({
      txid: u.txid,
      vout: u.vout,
      valueSats: u.value,
      confirmed: Boolean(u.status?.confirmed)
    })),
    recentTxs: txs.slice(0, 5).map((t) => ({
      txid: t.txid,
      feeSats: t.fee || 0,
      sizeBytes: t.size || Math.ceil((t.weight || 0) / 4),
      confirmed: Boolean(t.status?.confirmed),
      blockHeight: t.status?.block_height
    }))
  };
}

export async function fetchBitcoinMempoolOverview() {
  const [heightTxt, tipHash, mempool, fees] = await Promise.all([
    fetchTextWithTimeout('https://mempool.space/api/blocks/tip/height'),
    fetchTextWithTimeout('https://mempool.space/api/blocks/tip/hash'),
    fetchJsonWithTimeout<{
      count: number;
      vsize: number;
      total_fee: number;
    }>('https://mempool.space/api/mempool'),
    fetchJsonWithTimeout<{
      fastestFee: number;
      halfHourFee: number;
      hourFee: number;
      economyFee: number;
      minimumFee: number;
    }>('https://mempool.space/api/v1/fees/recommended')
  ]);

  return {
    blockHeight: Number(heightTxt.trim()) || 0,
    bestBlockHash: tipHash.trim(),
    mempoolCount: mempool.count,
    mempoolVsizeBytes: mempool.vsize,
    mempoolTotalFeeBtc: Number((mempool.total_fee / 100_000_000).toFixed(6)),
    fees
  };
}

export async function fetchBitcoinTxResearch(txid: string) {
  return fetchJsonWithTimeout<{
    txid: string;
    version: number;
    locktime: number;
    size: number;
    weight: number;
    fee: number;
    vin: Array<{ txid?: string; vout?: number; prevout?: { scriptpubkey_address?: string; value?: number } }>;
    vout: Array<{ scriptpubkey_address?: string; scriptpubkey_type?: string; value?: number }>;
    status: { confirmed: boolean; block_height?: number; block_hash?: string; block_time?: number };
  }>(`https://mempool.space/api/tx/${encodeURIComponent(txid.trim())}`);
}

export async function fetchBitcoinBlockResearch(hashOrHeight: string) {
  const clean = hashOrHeight.trim();
  const hash = /^\d+$/.test(clean)
    ? (await fetchTextWithTimeout(`https://mempool.space/api/block-height/${clean}`)).trim()
    : clean;
  return fetchJsonWithTimeout<{
    id: string;
    height: number;
    version: number;
    timestamp: number;
    tx_count: number;
    size: number;
    weight: number;
    merkle_root: string;
    difficulty: number;
    nonce: number;
  }>(`https://mempool.space/api/block/${encodeURIComponent(hash)}`);
}

export async function fetchSolanaAccountResearch(address: string) {
  const rpc = async <T>(method: string, params: unknown[]) =>
    fetchJsonWithTimeout<{ result?: T; error?: { message?: string } }>(
      'https://api.mainnet-beta.solana.com',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
      }
    );

  const [slotRes, balRes, acctRes, sigsRes] = await Promise.all([
    rpc<number>('getSlot', []),
    rpc<{ value?: number }>('getBalance', [address]),
    rpc<{
      value?: {
        lamports?: number;
        owner?: string;
        executable?: boolean;
        space?: number;
        rentEpoch?: number;
      } | null;
    }>('getAccountInfo', [address, { encoding: 'base64' }]),
    rpc<Array<{ signature: string; slot: number; err: unknown; blockTime?: number }>>(
      'getSignaturesForAddress',
      [address, { limit: 5 }]
    ).catch(() => ({ result: [] }))
  ]);

  if (balRes.error) {
    throw new Error(balRes.error.message || 'Solana RPC error');
  }

  const lamports = balRes.result?.value || 0;
  return {
    address,
    slot: slotRes.result || 0,
    lamports,
    solFormatted: (lamports / 1_000_000_000).toFixed(6),
    ownerProgram: acctRes.result?.value?.owner || 'System Program (11111111111111111111111111111111)',
    executable: Boolean(acctRes.result?.value?.executable),
    dataBytes: acctRes.result?.value?.space || 0,
    recentSignatures: (sigsRes.result || []).map((s) => ({
      signature: s.signature,
      slot: s.slot,
      status: s.err ? 'Failed' : 'Confirmed',
      timeIso: s.blockTime ? new Date(s.blockTime * 1000).toISOString() : undefined
    }))
  };
}

// ============================================================================
// BIP-39 / HD Derivation Path Analyzer
// ============================================================================

export interface Bip39AnalysisReport {
  wordCount: number;
  validWordCount: boolean;
  entropyBits: number;
  checksumBits: number;
  totalBits: number;
  sha256Fingerprint: string;
  pbkdf2SeedPreviewHex: string;
  derivationPaths: Array<{ standard: string; coin: string; path: string }>;
}

export async function analyzeBip39Phrase(phrase: string): Promise<Bip39AnalysisReport> {
  const words = phrase
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const wordCount = words.length;
  const entropyMap: Record<number, { entropyBits: number; checksumBits: number }> = {
    12: { entropyBits: 128, checksumBits: 4 },
    15: { entropyBits: 160, checksumBits: 5 },
    18: { entropyBits: 192, checksumBits: 6 },
    21: { entropyBits: 224, checksumBits: 7 },
    24: { entropyBits: 256, checksumBits: 8 }
  };
  const spec = entropyMap[wordCount] || { entropyBits: 0, checksumBits: 0 };
  const normalized = words.join(' ');
  const enc = new TextEncoder();

  let sha256Fingerprint = 'unavailable';
  let pbkdf2SeedPreviewHex = 'unavailable';

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest('SHA-256', enc.encode(normalized));
    sha256Fingerprint = bytesToHex(new Uint8Array(hashBuf), false).slice(0, 16);

    const keyMat = await crypto.subtle.importKey(
      'raw',
      enc.encode(normalized),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: enc.encode('mnemonic'),
        iterations: 2048,
        hash: 'SHA-512'
      },
      keyMat,
      512
    );
    const fullHex = bytesToHex(new Uint8Array(derived), false);
    pbkdf2SeedPreviewHex = `${fullHex.slice(0, 16)}...${fullHex.slice(-16)} (512-bit BIP-39 Seed)`;
  }

  return {
    wordCount,
    validWordCount: Boolean(entropyMap[wordCount]),
    entropyBits: spec.entropyBits,
    checksumBits: spec.checksumBits,
    totalBits: spec.entropyBits + spec.checksumBits,
    sha256Fingerprint,
    pbkdf2SeedPreviewHex,
    derivationPaths: [
      { standard: 'BIP-44 Legacy', coin: 'BTC (1...)', path: "m/44'/0'/0'/0/0" },
      { standard: 'BIP-49 Nested SegWit', coin: 'BTC (3...)', path: "m/49'/0'/0'/0/0" },
      { standard: 'BIP-84 Native SegWit', coin: 'BTC (bc1q...)', path: "m/84'/0'/0'/0/0" },
      { standard: 'BIP-86 Taproot', coin: 'BTC (bc1p...)', path: "m/86'/0'/0'/0/0" },
      { standard: 'BIP-44 MetaMask / EVM', coin: 'ETH / EVM (0x...)', path: "m/44'/60'/0'/0/0" },
      { standard: 'BIP-44 Phantom / Ed25519', coin: 'SOL', path: "m/44'/501'/0'/0'" }
    ]
  };
}
