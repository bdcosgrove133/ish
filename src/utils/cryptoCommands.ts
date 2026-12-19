import { ethers } from 'ethers';
import {
  EVM_SUPPORTED_CHAINS,
  callEvmRpc,
  formatBigIntUnits,
  getEvmChainMeta,
  getEvmRpcUrlsForChain,
  parseDecimalUnitsToBigInt,
  resolveEvmChainAlias
} from './walletConnector';
import {
  KNOWN_4BYTE_SELECTORS,
  bytesToHex,
  fetchBitcoinMempoolOverview,
  fetchEvmAddressInspection,
  keccak256Hex,
  toEip55ChecksumAddress
} from './cryptoResearch';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_MAP = new Map<string, number>();
for (let i = 0; i < BASE58_ALPHABET.length; i++) {
  BASE58_MAP.set(BASE58_ALPHABET[i], i);
}

export function encodeBase58Bytes(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;

  let num = 0n;
  for (let i = zeros; i < bytes.length; i++) {
    num = (num << 8n) | BigInt(bytes[i]);
  }

  let encoded = '';
  while (num > 0n) {
    const rem = Number(num % 58n);
    num /= 58n;
    encoded = BASE58_ALPHABET[rem] + encoded;
  }
  return '1'.repeat(zeros) + encoded;
}

export function decodeBase58ToBytes(str: string): Uint8Array {
  const clean = str.trim();
  if (!clean) return new Uint8Array(0);

  let zeros = 0;
  while (zeros < clean.length && clean[zeros] === '1') zeros++;

  let num = 0n;
  for (let i = zeros; i < clean.length; i++) {
    const val = BASE58_MAP.get(clean[i]);
    if (val === undefined) {
      throw new Error(`Invalid Base58 character "${clean[i]}" at position ${i}.`);
    }
    num = num * 58n + BigInt(val);
  }

  const out: number[] = [];
  while (num > 0n) {
    out.push(Number(num & 0xffn));
    num >>= 8n;
  }
  out.reverse();

  const result = new Uint8Array(zeros + out.length);
  result.set(out, zeros);
  return result;
}

function inputToBytes(input: string): Uint8Array {
  if (/^0x[0-9a-fA-F]*$/.test(input) && input.length >= 2 && input.length % 2 === 0) {
    return ethers.getBytes(input);
  }
  return new TextEncoder().encode(input);
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function decodeBase64(b64: string): Uint8Array {
  const normalized = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

function resolveChain(chainArg?: string, fallbackChainId = '0x1'): string {
  if (chainArg) {
    const match = resolveEvmChainAlias(chainArg);
    if (match) return match.chainId;
  }
  return fallbackChainId;
}

export function formatCryptoHelp(): string {
  return `Crypto Research & Cryptography Workbench CLI:
  [Market & On-Chain]
    crypto market [BTC ETH SOL ...]       Live spot USD prices, 24h change & market cap
    crypto gas                            Live gas Gwei (7 EVM chains) + BTC sat/vB fees
    crypto mempool                        Live Bitcoin block tip, mempool vsize & fee tiers
    crypto chains                         List 7 EVM networks with live block heights & chain IDs
    crypto address <addr> [chain]         Deep BTC / EVM / SOL address, UTXO, nonce & code profiler
    crypto ens <name.eth|0x_addr>         Live Ethereum mainnet ENS forward / reverse lookup
    crypto token <erc20_0x> [chain]       Inspect ERC-20 name, symbol, decimals & totalSupply
    crypto allowance <tok> <own> <spd>    Check live ERC-20 spending allowance (flags unlimited)
    crypto tx <hash> [chain]              Inspect live Bitcoin TXID or EVM transaction receipt
    crypto block <ref> [chain]            Inspect live EVM or Bitcoin ('btc') block header
    crypto portfolio [0x_addr]            Multi-chain EVM balance + ERC-20 holdings matrix
    crypto tokens [0x_addr] [erc20]       Scan preset or custom ERC-20 contract balances

  [Hashing & Encoding]
    crypto hash <alg> <text|0xhex>        Digest: sha256 | sha512 | sha1 | keccak256 | ripemd160
    crypto hmac <sha256|sha512> <k> <m>   Compute Web Crypto HMAC digest
    crypto keccak <text_or_0xhex>         Compute Ethereum Keccak-256 digest
    crypto base64 <encode|decode> <data>  UTF-8 <-> Base64 encode or decode
    crypto hex <encode|decode> <data>     UTF-8 <-> 0x Hex encode or decode
    crypto base58 <encode|decode> <data>  Base58 encode (text/0xhex) or decode to hex/text
    crypto jwt <token>                    Decode JWT header, payload JSON & exp/iat timestamps

  [Keys, Entropy & Signatures]
    crypto rand [bytes=32] [hex|base64]   Generate cryptographically secure random bytes
    crypto uuid                           Generate RFC 4122 random UUID v4
    crypto entropy <passphrase_or_key>    Calculate Shannon entropy bits & crack resistance
    crypto keypair                        Generate a fresh EVM secp256k1 keypair & BIP-39 phrase
    crypto derive <mnemonic|privkey> [n]  Derive EVM address(es) from mnemonic or private key
    crypto bip39 "<seed words>"           Analyze mnemonic entropy, SHA-256 ID & HD paths
    crypto sign-local <privkey> "<msg>"   Sign EIP-191 personal_sign message locally
    crypto verify "<msg>" <sig> [0xaddr]  Recover & verify EIP-191 message signer address

  [EVM, ABI & Contracts]
    crypto checksum <0x_address>          Validate or convert address to EIP-55 checksum
    crypto units <val> <unit>             Convert wei/gwei/eth, sat/mbtc/btc, or lamports/sol
    crypto sig "<fn(types)>"              Compute Keccak-256 4-byte selector & event topic0
    crypto 4byte <0x_sel_or_calldata>     Look up known 4-byte ABI selector or decode calldata
    crypto encode "<fn(types)>" [args...] ABI-encode smart contract calldata via ethers Interface
    crypto decode <0x_calldata>           Decode EVM 4-byte function selector & 32-byte words
    crypto rlp <0x_hex|json_array>       RLP decode hex payload or encode JSON array/string
    crypto create <deployer_0x> <nonce>   Compute deterministic EVM CREATE contract address
    crypto create2 <dep> <salt> <init>    Compute deterministic EVM CREATE2 contract address
    crypto namehash <domain.eth>          Compute EIP-137 ENS namehash`;
}

export async function runExpandedCryptoSubcommand(
  sub: string,
  rest: string[],
  defaultChainId = '0x1',
  connectedAddress?: string
): Promise<{ handled: boolean; output: string; isError?: boolean }> {
  // ---- Market & On-Chain ----
  if (sub === 'mempool') {
    try {
      const m = await fetchBitcoinMempoolOverview();
      const mbVsize = (m.mempoolVsizeBytes / 1_000_000).toFixed(2);
      return {
        handled: true,
        output: [
          `Bitcoin Live Mempool & Tip Status (mempool.space):`,
          `  Block Height  : #${m.blockHeight}`,
          `  Tip Hash      : ${m.bestBlockHash}`,
          `  Unconfirmed   : ${m.mempoolCount.toLocaleString('en-US')} tx(s) · ${mbVsize} MB vsize`,
          `  Total Fees    : ${m.mempoolTotalFeeBtc} BTC waiting in mempool`,
          `  Fee Estimates : Fastest ${m.fees.fastestFee} sat/vB · 30m ${m.fees.halfHourFee} sat/vB · 1h ${m.fees.hourFee} sat/vB · Eco ${m.fees.economyFee} sat/vB · Min ${m.fees.minimumFee} sat/vB`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto mempool: ${err instanceof Error ? err.message : 'Mempool API unavailable.'}`
      };
    }
  }

  if (sub === 'chains' || sub === 'networks') {
    const chains = Object.values(EVM_SUPPORTED_CHAINS);
    const rows = await Promise.all(
      chains.map(async (c) => {
        const decId = parseInt(c.chainId, 16);
        let height = 'offline';
        try {
          const hex = await callEvmRpc<string>('eth_blockNumber', [], c.chainId);
          height = `#${BigInt(hex).toString()}`;
        } catch {
          // Keep offline label
        }
        return `${c.name.padEnd(18)}${`${decId} (${c.chainId})`.padEnd(20)}${c.symbol.padEnd(7)}${height.padEnd(14)}${c.explorerUrl}`;
      })
    );
    return {
      handled: true,
      output: [
        'Supported EVM Networks (Live Block Heights):',
        'Network           Chain ID (Hex)      Sym    Head Block    Explorer',
        '-------------------------------------------------------------------------------',
        ...rows
      ].join('\n')
    };
  }

  if (sub === 'ens') {
    const query = (rest[0] || '').trim();
    if (!query) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto ens <name.eth | 0x_address>'
      };
    }
    const rpcs = getEvmRpcUrlsForChain('0x1');
    let lastErr: unknown;
    for (const url of rpcs) {
      try {
        const provider = new ethers.JsonRpcProvider(url, 1, { staticNetwork: true });
        if (/^0x[0-9a-fA-F]{40}$/.test(query)) {
          const name = await provider.lookupAddress(query);
          const cs = toEip55ChecksumAddress(query).checksum;
          return {
            handled: true,
            output: [
              `ENS Reverse Lookup (Ethereum Mainnet):`,
              `  Address : ${cs}`,
              `  ENS Name: ${name || '(no primary ENS record configured)'}`
            ].join('\n')
          };
        }
        const resolved = await provider.resolveName(query);
        const node = ethers.namehash(query);
        return {
          handled: true,
          output: [
            `ENS Forward Lookup (Ethereum Mainnet):`,
            `  Name     : ${query}`,
            `  Address  : ${resolved || '(not resolved)'}`,
            `  Namehash : ${node}`
          ].join('\n')
        };
      } catch (err) {
        lastErr = err;
      }
    }
    return {
      handled: true,
      isError: true,
      output: `crypto ens: ${lastErr instanceof Error ? lastErr.message : 'ENS lookup failed.'}`
    };
  }

  if (sub === 'token' || sub === 'erc20-info') {
    const tokenAddr = (rest[0] || '').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(tokenAddr)) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto token <erc20_0x_address> [chain]'
      };
    }
    const cid = resolveChain(rest[1], defaultChainId);
    const meta = getEvmChainMeta(cid);
    const iface = new ethers.Interface([
      'function name() view returns (string)',
      'function symbol() view returns (string)',
      'function decimals() view returns (uint8)',
      'function totalSupply() view returns (uint256)'
    ]);
    const readCall = async (fn: string): Promise<string | null> => {
      try {
        const res = await callEvmRpc<string>(
          'eth_call',
          [{ to: tokenAddr, data: iface.encodeFunctionData(fn) }, 'latest'],
          cid
        );
        return res && res !== '0x' ? res : null;
      } catch {
        return null;
      }
    };

    try {
      const [insp, nameHex, symHex, decHex, supplyHex] = await Promise.all([
        fetchEvmAddressInspection(tokenAddr, cid),
        readCall('name'),
        readCall('symbol'),
        readCall('decimals'),
        readCall('totalSupply')
      ]);

      let name = '(unavailable)';
      let symbol = '(unavailable)';
      let decimals = 18;
      let totalSupply = '(unavailable)';

      if (nameHex) {
        try {
          name = String(iface.decodeFunctionResult('name', nameHex)[0]);
        } catch {
          // Non-standard bytes32 token name (e.g. MKR)
          try {
            name = ethers.decodeBytes32String(nameHex);
          } catch {}
        }
      }
      if (symHex) {
        try {
          symbol = String(iface.decodeFunctionResult('symbol', symHex)[0]);
        } catch {
          try {
            symbol = ethers.decodeBytes32String(symHex);
          } catch {}
        }
      }
      if (decHex) {
        try {
          decimals = Number(iface.decodeFunctionResult('decimals', decHex)[0]);
        } catch {}
      }
      if (supplyHex) {
        try {
          const raw = BigInt(iface.decodeFunctionResult('totalSupply', supplyHex)[0]);
          totalSupply = `${formatBigIntUnits(raw, decimals, 4)} ${symbol === '(unavailable)' ? '' : symbol}`.trim();
        } catch {}
      }

      return {
        handled: true,
        output: [
          `ERC-20 Token Profile (${meta.name}):`,
          `  Contract    : ${insp.checksumAddress}`,
          `  Type        : ${insp.accountType} (${insp.codeSizeBytes} bytecode bytes)`,
          `  Name        : ${name}`,
          `  Symbol      : ${symbol}`,
          `  Decimals    : ${decimals}`,
          `  Total Supply: ${totalSupply}`,
          `  Explorer    : ${meta.explorerUrl}/token/${insp.checksumAddress}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto token: ${err instanceof Error ? err.message : 'Token lookup failed.'}`
      };
    }
  }

  if (sub === 'allowance') {
    const tokenAddr = (rest[0] || '').trim();
    const ownerAddr = (rest[1] || connectedAddress || '').trim();
    const spenderAddr = (rest[2] || '').trim();
    if (
      !/^0x[0-9a-fA-F]{40}$/.test(tokenAddr) ||
      !/^0x[0-9a-fA-F]{40}$/.test(ownerAddr) ||
      !/^0x[0-9a-fA-F]{40}$/.test(spenderAddr)
    ) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto allowance <token_0x> <owner_0x> <spender_0x> [chain]'
      };
    }
    const cid = resolveChain(rest[3], defaultChainId);
    const meta = getEvmChainMeta(cid);
    const iface = new ethers.Interface([
      'function allowance(address owner, address spender) view returns (uint256)',
      'function decimals() view returns (uint8)',
      'function symbol() view returns (string)'
    ]);
    try {
      const [allowHex, decHex, symHex] = await Promise.all([
        callEvmRpc<string>(
          'eth_call',
          [{ to: tokenAddr, data: iface.encodeFunctionData('allowance', [ownerAddr, spenderAddr]) }, 'latest'],
          cid
        ),
        callEvmRpc<string>(
          'eth_call',
          [{ to: tokenAddr, data: iface.encodeFunctionData('decimals') }, 'latest'],
          cid
        ).catch(() => '0x'),
        callEvmRpc<string>(
          'eth_call',
          [{ to: tokenAddr, data: iface.encodeFunctionData('symbol') }, 'latest'],
          cid
        ).catch(() => '0x')
      ]);

      const raw = BigInt(iface.decodeFunctionResult('allowance', allowHex)[0]);
      let decimals = 18;
      let symbol = 'tokens';
      try {
        if (decHex && decHex !== '0x') decimals = Number(iface.decodeFunctionResult('decimals', decHex)[0]);
      } catch {}
      try {
        if (symHex && symHex !== '0x') symbol = String(iface.decodeFunctionResult('symbol', symHex)[0]);
      } catch {}

      const isUnlimited = raw >= ethers.MaxUint256 / 2n;
      return {
        handled: true,
        output: [
          `ERC-20 Allowance (${meta.name}):`,
          `  Token     : ${toEip55ChecksumAddress(tokenAddr).checksum} (${symbol})`,
          `  Owner     : ${toEip55ChecksumAddress(ownerAddr).checksum}`,
          `  Spender   : ${toEip55ChecksumAddress(spenderAddr).checksum}`,
          `  Allowance : ${isUnlimited ? 'UNLIMITED (MaxUint256)' : `${formatBigIntUnits(raw, decimals, 6)} ${symbol}`}`,
          `  Raw uint  : ${raw.toString()}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto allowance: ${err instanceof Error ? err.message : 'Allowance lookup failed.'}`
      };
    }
  }

  // ---- Hashing & Encoding ----
  if (sub === 'hash' || sub === 'digest') {
    const alg = (rest[0] || '').toLowerCase();
    const payload = rest.slice(1).join(' ');
    if (!alg || rest.length < 2) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto hash <sha256|sha512|sha1|keccak256|ripemd160> <text_or_0xhex>'
      };
    }
    const bytes = inputToBytes(payload);
    try {
      let digest: string;
      if (alg === 'sha256' || alg === 'sha-256') {
        digest = ethers.sha256(bytes);
      } else if (alg === 'sha512' || alg === 'sha-512') {
        digest = ethers.sha512(bytes);
      } else if (alg === 'keccak' || alg === 'keccak256') {
        digest = keccak256Hex(bytes);
      } else if (alg === 'ripemd160' || alg === 'rmd160') {
        digest = ethers.ripemd160(bytes);
      } else if (alg === 'sha1' || alg === 'sha-1') {
        if (typeof crypto === 'undefined' || !crypto.subtle) {
          throw new Error('Web Crypto subtle API unavailable for SHA-1.');
        }
        const buf = await crypto.subtle.digest('SHA-1', bytes as BufferSource);
        digest = bytesToHex(new Uint8Array(buf), true);
      } else {
        return {
          handled: true,
          isError: true,
          output: `Unsupported algorithm "${alg}". Use: sha256, sha512, sha1, keccak256, or ripemd160.`
        };
      }
      return {
        handled: true,
        output: `${alg.toUpperCase()} : ${digest}\nBytes  : ${bytes.length}`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto hash: ${err instanceof Error ? err.message : 'Hashing failed.'}`
      };
    }
  }

  if (sub === 'hmac') {
    const alg = (rest[0] || '').toLowerCase();
    const keyStr = rest[1] || '';
    const msgStr = rest.slice(2).join(' ');
    if (!alg || rest.length < 3) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto hmac <sha256|sha512> <key> <message>'
      };
    }
    const subtleAlg = alg === 'sha512' || alg === 'sha-512' ? 'SHA-512' : alg === 'sha256' || alg === 'sha-256' ? 'SHA-256' : null;
    if (!subtleAlg) {
      return { handled: true, isError: true, output: 'Usage: crypto hmac <sha256|sha512> <key> <message>' };
    }
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      return { handled: true, isError: true, output: 'Web Crypto API unavailable in this environment.' };
    }
    try {
      const cryptoKey = await crypto.subtle.importKey(
        'raw',
        inputToBytes(keyStr) as BufferSource,
        { name: 'HMAC', hash: subtleAlg },
        false,
        ['sign']
      );
      const sig = await crypto.subtle.sign('HMAC', cryptoKey, inputToBytes(msgStr) as BufferSource);
      return {
        handled: true,
        output: `HMAC-${subtleAlg} : ${bytesToHex(new Uint8Array(sig), true)}`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto hmac: ${err instanceof Error ? err.message : 'HMAC failed.'}`
      };
    }
  }

  if (sub === 'base64' || sub === 'b64') {
    const action = (rest[0] || '').toLowerCase();
    const data = rest.slice(1).join(' ');
    if (!['encode', 'enc', 'e', 'decode', 'dec', 'd'].includes(action) || rest.length < 2) {
      return { handled: true, isError: true, output: 'Usage: crypto base64 <encode|decode> <data>' };
    }
    try {
      if (action === 'encode' || action === 'enc' || action === 'e') {
        return { handled: true, output: encodeBase64(inputToBytes(data)) };
      }
      const bytes = decodeBase64(data);
      const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      return {
        handled: true,
        output: `${utf8}\n# hex: ${bytesToHex(bytes, true)} (${bytes.length} bytes)`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto base64: ${err instanceof Error ? err.message : 'Invalid Base64 input.'}`
      };
    }
  }

  if (sub === 'hex') {
    const action = (rest[0] || '').toLowerCase();
    const data = rest.slice(1).join(' ');
    if (!['encode', 'enc', 'e', 'decode', 'dec', 'd'].includes(action) || rest.length < 2) {
      return { handled: true, isError: true, output: 'Usage: crypto hex <encode|decode> <data>' };
    }
    try {
      if (action === 'encode' || action === 'enc' || action === 'e') {
        return { handled: true, output: bytesToHex(new TextEncoder().encode(data), true) };
      }
      const clean = data.trim().startsWith('0x') ? data.trim() : `0x${data.trim()}`;
      const bytes = ethers.getBytes(clean);
      return {
        handled: true,
        output: new TextDecoder('utf-8', { fatal: false }).decode(bytes)
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto hex: ${err instanceof Error ? err.message : 'Invalid hex input.'}`
      };
    }
  }

  if (sub === 'base58' || sub === 'b58') {
    const action = (rest[0] || '').toLowerCase();
    const data = rest.slice(1).join(' ');
    if (!['encode', 'enc', 'e', 'decode', 'dec', 'd'].includes(action) || rest.length < 2) {
      return { handled: true, isError: true, output: 'Usage: crypto base58 <encode|decode> <data>' };
    }
    try {
      if (action === 'encode' || action === 'enc' || action === 'e') {
        return { handled: true, output: encodeBase58Bytes(inputToBytes(data)) };
      }
      const bytes = decodeBase58ToBytes(data);
      const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const printable = /^[\x20-\x7e]*$/.test(utf8);
      return {
        handled: true,
        output: `Hex    : ${bytesToHex(bytes, true)} (${bytes.length} bytes)${printable ? `\nUTF-8  : ${utf8}` : ''}`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto base58: ${err instanceof Error ? err.message : 'Invalid Base58 input.'}`
      };
    }
  }

  if (sub === 'jwt') {
    const token = (rest[0] || '').trim();
    const parts = token.split('.');
    if (parts.length < 2) {
      return { handled: true, isError: true, output: 'Usage: crypto jwt <header.payload.signature>' };
    }
    try {
      const dec = new TextDecoder('utf-8');
      const header = JSON.parse(dec.decode(decodeBase64(parts[0])));
      const payload = JSON.parse(dec.decode(decodeBase64(parts[1]))) as Record<string, unknown>;
      const notes: string[] = [];
      if (typeof payload.iat === 'number') {
        notes.push(`Issued At (iat) : ${new Date(payload.iat * 1000).toISOString()}`);
      }
      if (typeof payload.exp === 'number') {
        const expired = payload.exp * 1000 < Date.now();
        notes.push(
          `Expires   (exp) : ${new Date(payload.exp * 1000).toISOString()}${expired ? ' [EXPIRED]' : ' [ACTIVE]'}`
        );
      }
      if (typeof payload.nbf === 'number') {
        notes.push(`NotBefore (nbf) : ${new Date(payload.nbf * 1000).toISOString()}`);
      }
      return {
        handled: true,
        output: [
          'JWT Header:',
          JSON.stringify(header, null, 2),
          '',
          'JWT Payload:',
          JSON.stringify(payload, null, 2),
          ...(notes.length > 0 ? ['', ...notes] : []),
          '',
          `Signature Part  : ${parts[2] ? `${parts[2].length} chars (not cryptographically verified)` : '(unsigned)'}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto jwt: ${err instanceof Error ? err.message : 'Invalid JWT format.'}`
      };
    }
  }

  // ---- Keys, Entropy & Signatures ----
  if (sub === 'rand' || sub === 'random') {
    const rawBytes = rest[0] ? parseInt(rest[0], 10) : 32;
    const fmt = (rest[1] || 'hex').toLowerCase();
    if (!Number.isFinite(rawBytes) || rawBytes < 1 || rawBytes > 1024) {
      return { handled: true, isError: true, output: 'Usage: crypto rand [1..1024] [hex|base64]' };
    }
    const buf = new Uint8Array(rawBytes);
    crypto.getRandomValues(buf);
    return {
      handled: true,
      output: fmt === 'base64' || fmt === 'b64' ? encodeBase64(buf) : bytesToHex(buf, true)
    };
  }

  if (sub === 'uuid') {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : (() => {
            const b = new Uint8Array(16);
            crypto.getRandomValues(b);
            b[6] = (b[6] & 0x0f) | 0x40;
            b[8] = (b[8] & 0x3f) | 0x80;
            const h = bytesToHex(b, false);
            return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
          })();
    return { handled: true, output: id };
  }

  if (sub === 'entropy') {
    const input = rest.join(' ');
    if (!input) {
      return { handled: true, isError: true, output: 'Usage: crypto entropy <passphrase_or_key>' };
    }
    let pool = 0;
    const classes: string[] = [];
    if (/[a-z]/.test(input)) { pool += 26; classes.push('lower'); }
    if (/[A-Z]/.test(input)) { pool += 26; classes.push('upper'); }
    if (/[0-9]/.test(input)) { pool += 10; classes.push('digits'); }
    if (/[^a-zA-Z0-9]/.test(input)) { pool += 32; classes.push('symbols'); }
    const poolEntropy = pool > 0 ? input.length * Math.log2(pool) : 0;

    // Shannon entropy per character
    const freq = new Map<string, number>();
    for (const ch of input) freq.set(ch, (freq.get(ch) || 0) + 1);
    let shannonPerChar = 0;
    for (const count of freq.values()) {
      const p = count / input.length;
      shannonPerChar -= p * Math.log2(p);
    }
    const shannonTotal = shannonPerChar * input.length;
    const rating =
      poolEntropy >= 128 ? 'Cryptographic (Very Strong)' :
      poolEntropy >= 80 ? 'Strong' :
      poolEntropy >= 60 ? 'Moderate' :
      poolEntropy >= 40 ? 'Weak' : 'Very Weak';

    return {
      handled: true,
      output: [
        `Entropy Analysis (${input.length} chars):`,
        `  Character Pool  : ${pool} (${classes.join('+') || 'empty'})`,
        `  Pool Entropy    : ${poolEntropy.toFixed(1)} bits`,
        `  Shannon Entropy : ${shannonTotal.toFixed(1)} bits (${shannonPerChar.toFixed(2)} bits/char)`,
        `  Strength Rating : ${rating}`
      ].join('\n')
    };
  }

  if (sub === 'keypair' || sub === 'keygen') {
    const wallet = ethers.Wallet.createRandom();
    return {
      handled: true,
      output: [
        'Generated Fresh EVM Keypair (secp256k1 · Local Only):',
        `  Address     : ${wallet.address}`,
        `  Private Key : ${wallet.privateKey}`,
        `  Public Key  : ${wallet.signingKey.publicKey}`,
        `  Compressed  : ${wallet.signingKey.compressedPublicKey}`,
        `  Mnemonic    : ${wallet.mnemonic?.phrase || '(none)'}`,
        `  HD Path     : ${wallet.path || "m/44'/60'/0'/0/0"}`,
        '',
        '  WARNING: Store private keys & mnemonics offline. Never share or commit them.'
      ].join('\n')
    };
  }

  if (sub === 'derive') {
    if (rest.length === 0) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto derive <0x_privkey | "12/24 word mnemonic"> [count_or_hd_path]'
      };
    }
    try {
      const first = rest[0].trim();
      const maybeHexKey = /^(?:0x)?[0-9a-fA-F]{64}$/.test(first);
      if (maybeHexKey) {
        const pk = first.startsWith('0x') ? first : `0x${first}`;
        const w = new ethers.Wallet(pk);
        return {
          handled: true,
          output: [
            'Derived EVM Account from Private Key:',
            `  Address     : ${w.address}`,
            `  Public Key  : ${w.signingKey.publicKey}`,
            `  Compressed  : ${w.signingKey.compressedPublicKey}`
          ].join('\n')
        };
      }

      const last = rest[rest.length - 1];
      let count = 3;
      let explicitPath: string | null = null;
      let phraseTokens = rest;

      if (rest.length > 1 && /^m\/\d+'?/.test(last)) {
        explicitPath = last;
        phraseTokens = rest.slice(0, -1);
      } else if (rest.length > 1 && /^\d+$/.test(last)) {
        count = Math.min(10, Math.max(1, parseInt(last, 10)));
        phraseTokens = rest.slice(0, -1);
      }

      const phrase = phraseTokens.join(' ').trim();
      const mnemonic = ethers.Mnemonic.fromPhrase(phrase);
      if (explicitPath) {
        const derived = ethers.HDNodeWallet.fromMnemonic(mnemonic, explicitPath);
        return {
          handled: true,
          output: [
            `Derived HD Account (${explicitPath}):`,
            `  Address     : ${derived.address}`,
            `  Private Key : ${derived.privateKey}`,
            `  Public Key  : ${derived.signingKey.compressedPublicKey}`
          ].join('\n')
        };
      }

      const lines = [`Derived First ${count} EVM Accounts (BIP-44 m/44'/60'/0'/0/i):`];
      for (let i = 0; i < count; i++) {
        const p = `m/44'/60'/0'/0/${i}`;
        const d = ethers.HDNodeWallet.fromMnemonic(mnemonic, p);
        lines.push(`  [${i}] ${p} -> ${d.address}`);
      }
      return { handled: true, output: lines.join('\n') };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto derive: ${err instanceof Error ? err.message : 'Invalid key or mnemonic.'}`
      };
    }
  }

  if (sub === 'sign-local') {
    const pkRaw = (rest[0] || '').trim();
    const message = rest.slice(1).join(' ');
    if (!/^(?:0x)?[0-9a-fA-F]{64}$/.test(pkRaw) || rest.length < 2) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto sign-local <0x_64_hex_privkey> "<message>"'
      };
    }
    try {
      const pk = pkRaw.startsWith('0x') ? pkRaw : `0x${pkRaw}`;
      const wallet = new ethers.Wallet(pk);
      const signature = await wallet.signMessage(message);
      return {
        handled: true,
        output: [
          'EIP-191 Local Signature (personal_sign):',
          `  Signer    : ${wallet.address}`,
          `  Message   : ${message}`,
          `  Signature : ${signature}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto sign-local: ${err instanceof Error ? err.message : 'Signing failed.'}`
      };
    }
  }

  if (sub === 'verify' || sub === 'recover') {
    const message = rest[0] || '';
    const sig = (rest[1] || '').trim();
    const expected = (rest[2] || '').trim();
    if (rest.length < 2 || !sig) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto verify "<message>" <0x_signature> [expected_0x_address]'
      };
    }
    try {
      const recovered = ethers.verifyMessage(message, sig);
      const lines = [
        'EIP-191 Signature Verification:',
        `  Message   : ${message}`,
        `  Recovered : ${recovered}`
      ];
      if (expected) {
        const matches = recovered.toLowerCase() === expected.toLowerCase();
        lines.push(
          `  Expected  : ${expected}`,
          `  Match     : ${matches ? 'VALID (signer matches expected address)' : 'MISMATCH (different signer)'}`
        );
      }
      return { handled: true, output: lines.join('\n') };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto verify: ${err instanceof Error ? err.message : 'Invalid signature.'}`
      };
    }
  }

  // ---- EVM, ABI & Contracts ----
  if (sub === '4byte') {
    const raw = (rest[0] || '').trim().toLowerCase();
    if (!raw) {
      return { handled: true, isError: true, output: 'Usage: crypto 4byte <0x_4byte_selector>' };
    }
    const sel = raw.startsWith('0x') ? raw.slice(0, 10) : `0x${raw.slice(0, 8)}`;
    const match = KNOWN_4BYTE_SELECTORS[sel];
    return {
      handled: true,
      output: match ? `${sel} -> ${match}` : `${sel} -> Unknown 4-byte selector in local registry`
    };
  }

  if (sub === 'encode' || sub === 'abi-encode') {
    const sig = (rest[0] || '').trim();
    if (!sig || !sig.includes('(') || !sig.includes(')')) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto encode "<fn(types)>" [arg1 arg2 ...]'
      };
    }
    try {
      const fullSig = sig.startsWith('function ') ? sig : `function ${sig}`;
      const iface = new ethers.Interface([fullSig]);
      const fn = iface.fragments[0] as ethers.FunctionFragment;
      const rawArgs = rest.slice(1).map((arg, idx) => {
        const paramType = fn.inputs[idx]?.type || '';
        if (paramType.startsWith('uint') || paramType.startsWith('int')) {
          if (/^\d+\.\d+$/.test(arg)) {
            const parsed = parseDecimalUnitsToBigInt(arg, 18);
            return parsed !== null ? parsed : BigInt(arg);
          }
          return BigInt(arg);
        }
        if (paramType === 'bool') {
          return arg.toLowerCase() === 'true' || arg === '1';
        }
        if (paramType.endsWith('[]') || paramType.startsWith('tuple')) {
          return JSON.parse(arg);
        }
        return arg;
      });
      const encoded = iface.encodeFunctionData(fn, rawArgs);
      return {
        handled: true,
        output: [
          `ABI Encoded Calldata (${fn.format('sighash')}):`,
          `  Selector : ${encoded.slice(0, 10)}`,
          `  Calldata : ${encoded}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto encode: ${err instanceof Error ? err.message : 'Encoding failed.'}`
      };
    }
  }

  if (sub === 'rlp') {
    const payload = rest.join(' ').trim();
    if (!payload) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto rlp <0x_rlp_hex | \'["0x01","0x02"]\'>'
      };
    }
    try {
      if (/^0x[0-9a-fA-F]+$/.test(payload)) {
        const decoded = ethers.decodeRlp(payload);
        return { handled: true, output: JSON.stringify(decoded, null, 2) };
      }
      const parsed = JSON.parse(payload);
      const encoded = ethers.encodeRlp(parsed);
      return { handled: true, output: encoded };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto rlp: ${err instanceof Error ? err.message : 'RLP encode/decode failed.'}`
      };
    }
  }

  if (sub === 'create') {
    const from = (rest[0] || connectedAddress || '').trim();
    const nonceStr = (rest[1] || '').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(from) || !/^\d+$/.test(nonceStr)) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto create <deployer_0x_address> <nonce>'
      };
    }
    try {
      const addr = ethers.getCreateAddress({ from, nonce: BigInt(nonceStr) });
      return {
        handled: true,
        output: `CREATE Address : ${addr}\nDeployer       : ${toEip55ChecksumAddress(from).checksum}\nNonce          : ${nonceStr}`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto create: ${err instanceof Error ? err.message : 'CREATE calculation failed.'}`
      };
    }
  }

  if (sub === 'create2') {
    const from = (rest[0] || '').trim();
    const saltRaw = (rest[1] || '').trim();
    const initRaw = (rest[2] || '').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(from) || !saltRaw || !initRaw) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto create2 <deployer_0x> <salt_0x32_or_text> <initcode_0x_or_hash>'
      };
    }
    try {
      const salt = /^0x[0-9a-fA-F]{64}$/.test(saltRaw)
        ? saltRaw
        : ethers.zeroPadBytes(ethers.toBeArray(ethers.id(saltRaw)), 32);
      const initCodeHash = /^0x[0-9a-fA-F]{64}$/.test(initRaw)
        ? initRaw
        : keccak256Hex(initRaw);
      const addr = ethers.getCreate2Address(from, salt, initCodeHash);
      return {
        handled: true,
        output: [
          `CREATE2 Address : ${addr}`,
          `Deployer        : ${toEip55ChecksumAddress(from).checksum}`,
          `Salt (bytes32)  : ${salt}`,
          `InitCodeHash    : ${initCodeHash}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto create2: ${err instanceof Error ? err.message : 'CREATE2 calculation failed.'}`
      };
    }
  }

  if (sub === 'namehash') {
    const domain = (rest[0] || '').trim();
    if (!domain) {
      return { handled: true, isError: true, output: 'Usage: crypto namehash <name.eth>' };
    }
    try {
      return {
        handled: true,
        output: `Domain   : ${domain}\nNamehash : ${ethers.namehash(domain)}`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto namehash: ${err instanceof Error ? err.message : 'Invalid ENS name.'}`
      };
    }
  }

  return { handled: false, output: '' };
}
