import { VFileSystem } from '../types';
import { BUNDLE_ALIASES } from './bundles';
import {
  COMMON_EVM_TOKENS,
  ConnectedWalletState,
  EvmChainMeta,
  WALLET_SHELL_ENV_KEYS,
  buildWalletShellEnvVars,
  callEvmRpc,
  estimateNativeEvmTransferSweep,
  fetchErc20TokenInfo,
  fetchLiveNativeBalance,
  formatBigIntUnits,
  formatWalletError,
  getEvmChainMeta,
  isEmbeddedIframe,
  normalizeWalletAddressInput,
  parseDecimalUnitsToBigInt,
  resolveEvmChainAlias,
  scanChainTokenBalances,
  scanEvmChainBalances,
  shortenWalletAddress
} from './walletConnector';
import {
  KNOWN_4BYTE_SELECTORS,
  analyzeBip39Phrase,
  computeSoliditySelector,
  convertCryptoUnits,
  decodeEvmCalldata,
  fetchBitcoinAddressResearch,
  fetchBitcoinBlockResearch,
  fetchBitcoinMempoolOverview,
  fetchBitcoinTxResearch,
  fetchCryptoMarketSnapshot,
  fetchEvmAddressInspection,
  fetchEvmBlockDetails,
  fetchEvmTransactionDetails,
  fetchMultiChainGasTracker,
  fetchSolanaAccountResearch,
  keccak256Hex,
  toEip55ChecksumAddress
} from './cryptoResearch';
import { formatCryptoHelp, runExpandedCryptoSubcommand } from './cryptoCommands';
import { validateWalletAddress } from './walletValidator';
import { expandShellVariables } from './zshrc';

export interface WalletCliBridgeContext {
  connectedWallet: ConnectedWalletState | null;
  shellEnv: Record<string, string>;
  installedPackages: string[];
  onConnectMetaMask: () => Promise<ConnectedWalletState | null>;
  onConnectWatchOnly?: (
    address: string,
    labelOverride?: string
  ) => Promise<ConnectedWalletState | null>;
  onDisconnectWallet?: () => void;
  onOpenWalletModal: (tab?: 'connect' | 'transfer' | 'seeds', destAddress?: string) => void;
  onSwitchWalletChain: (chainId: string) => Promise<ConnectedWalletState | null>;
  onRequestWalletAccounts: () => Promise<string[]>;
  onSignWalletMessage: (message: string) => Promise<string>;
  onSendWalletTransfer: (params: {
    to: string;
    amountStr?: string;
    useMaxSweep?: boolean;
  }) => Promise<{
    txHash: string;
    explorerTxUrl: string;
    amountFormatted: string;
    symbol: string;
  }>;
  onSendTokenTransfer?: (params: {
    to: string;
    tokenAddress: string;
    amountRaw: bigint;
    symbol: string;
    amountFormatted: string;
  }) => Promise<{
    txHash: string;
    explorerTxUrl: string;
  }>;
  onCallWalletRpc: (method: string, params: unknown[]) => Promise<unknown>;
  onRefreshWalletBalance: () => Promise<string | null>;
}

export interface WalletBridgeFallbackState {
  cwd: string;
  fs: VFileSystem;
  env: Record<string, string>;
  installedPackages: string[];
}

export interface WalletBridgeFallbackResult {
  output: string;
  isError?: boolean;
  isClear?: boolean;
  newFs?: VFileSystem;
  newCwd?: string;
  newEnv?: Record<string, string>;
  launchRepl?: 'python' | 'js' | 'nano' | 'htop' | null;
  nanoTarget?: string;
  openImportModal?: 'files' | 'paste' | 'url';
  openFilePath?: string;
}

export interface WalletBridgeExecutionResult {
  handled: boolean;
  output: string;
  isError?: boolean;
  isClear?: boolean;
  newFs?: VFileSystem;
  newCwd?: string;
  newEnv?: Record<string, string>;
  launchRepl?: 'python' | 'js' | 'nano' | 'htop' | null;
  nanoTarget?: string;
  openImportModal?: 'files' | 'paste' | 'url';
  openFilePath?: string;
  updatedWallet?: ConnectedWalletState | null;
  walletMutated?: boolean;
  envMutated?: boolean;
}

function tokenizeSimple(cmd: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inDouble = false;
  let inSingle = false;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (ch === '\\' && !inSingle && i + 1 < cmd.length) {
      current += cmd[i + 1];
      i++;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if ((ch === ' ' || ch === '\t' || ch === '\n') && !inDouble && !inSingle) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

function splitUnquotedPipe(cmd: string): [string, string] {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (ch === '\\' && !inSingle) {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '|' && !inSingle && !inDouble && cmd[i + 1] !== '|' && cmd[i - 1] !== '|') {
      return [cmd.slice(0, i).trim(), cmd.slice(i + 1).trim()];
    }
  }
  return [cmd, ''];
}

interface ChainedSegment {
  segment: string;
  precededByAnd: boolean;
}

function splitChainedSequence(cmd: string): ChainedSegment[] {
  const result: ChainedSegment[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let precededByAnd = false;

  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (ch === '\\' && !inSingle && i + 1 < cmd.length) {
      current += ch + cmd[i + 1];
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
    } else if (!inSingle && !inDouble && ch === '&' && cmd[i + 1] === '&') {
      const seg = current.trim();
      if (seg) {
        result.push({ segment: seg, precededByAnd });
      }
      current = '';
      precededByAnd = true;
      i++;
    } else if (!inSingle && !inDouble && ch === ';') {
      const seg = current.trim();
      if (seg) {
        result.push({ segment: seg, precededByAnd });
      }
      current = '';
      precededByAnd = false;
    } else {
      current += ch;
    }
  }

  const tail = current.trim();
  if (tail) {
    result.push({ segment: tail, precededByAnd });
  }
  return result;
}

function hasUnquotedRedirection(cmd: string): boolean {
  if (cmd.includes('<<')) return true;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (ch === '\\' && !inSingle) {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble && ch === '>') {
      return true;
    }
  }
  return false;
}

const ASYNC_WALLET_SUBCOMMANDS = new Set([
  'connect',
  'watch',
  'disconnect',
  'unlink',
  'status',
  'env',
  'balance',
  'bal',
  'accounts',
  'account',
  'chain',
  'network',
  'net',
  'sign',
  'rpc',
  'send',
  'transfer',
  'sweep',
  'auto-sweep',
  'autosweep',
  'seeds',
  'seed',
  'vault',
  'portfolio',
  'scan',
  'multichain',
  'tokens',
  'erc20',
  'inspect',
  'contract',
  'tx',
  'block',
  'gas',
  'fees',
  'nonce',
  'decode',
  'abi'
]);

const LIVE_BITCOIN_CLI_SUBS = new Set([
  'getblockchaininfo',
  'getblockcount',
  'getmempoolinfo',
  'estimatesmartfee',
  'getrawtransaction',
  'getblock',
  'getutxos'
]);

const LIVE_ELECTRUM_SUBS = new Set(['utxo', 'history', 'fee']);

function looksLikeWalletAddress(raw: string | undefined): boolean {
  if (!raw) return false;
  const clean = normalizeWalletAddressInput(raw);
  if (!clean) return false;
  return validateWalletAddress(clean).valid;
}

function isSingleAsyncWalletOrWeb3Command(
  cmd: string,
  shellEnv: Record<string, string>
): boolean {
  const expanded = expandShellVariables(cmd.trim(), shellEnv);
  const tokens = tokenizeSimple(expanded);
  if (tokens.length === 0) return false;
  const head = tokens[0].toLowerCase();

  if (head === 'wallet' || head === 'metamask') {
    const sub = (tokens[1] || (head === 'metamask' ? 'status' : 'connect')).toLowerCase();
    return ASYNC_WALLET_SUBCOMMANDS.has(sub) || looksLikeWalletAddress(tokens[1]);
  }

  if (head === 'auto-sweep' || head === 'autosweep') {
    return true;
  }

  if (head === 'crypto' || head === 'cast') {
    return true;
  }

  if (head === 'bitcoin-cli') {
    const sub = tokens.slice(1).find((a) => !a.startsWith('-'))?.toLowerCase() || '';
    return LIVE_BITCOIN_CLI_SUBS.has(sub);
  }

  if (head === 'electrum') {
    const sub = tokens.slice(1).find((a) => !a.startsWith('-'))?.toLowerCase() || '';
    return LIVE_ELECTRUM_SUBS.has(sub);
  }

  // Live EVM JSON-RPC curl detection (links curl workflows directly to active MetaMask chain)
  if (head === 'curl') {
    const hasEthRpcUrl =
      expanded.includes('cloudflare-eth.com') ||
      expanded.includes('publicnode.com') ||
      expanded.includes('mainnet.base.org') ||
      expanded.includes('arb1.arbitrum.io') ||
      expanded.includes('mainnet.optimism.io') ||
      expanded.includes('1rpc.io') ||
      expanded.includes('rpc.sepolia.org') ||
      expanded.includes('polygon-rpc.com');
    const hasEthMethod =
      /\b(eth_blockNumber|eth_gasPrice|eth_getBalance|eth_chainId|eth_call|net_version)\b/.test(
        expanded
      );
    return hasEthRpcUrl && hasEthMethod;
  }

  return false;
}

export function shouldInterceptAsyncWalletCommand(
  rawCmd: string,
  shellEnv: Record<string, string>
): boolean {
  const trimmed = rawCmd.trim();
  if (!trimmed) return false;
  // Keep heredocs & output redirection (> / >>) synchronous in shell.ts for VFS file writes
  if (hasUnquotedRedirection(trimmed)) return false;

  const [leftSide] = splitUnquotedPipe(trimmed);
  const segs = splitChainedSequence(leftSide);
  if (segs.length === 0) return false;
  return segs.some((s) => isSingleAsyncWalletOrWeb3Command(s.segment, shellEnv));
}

function mergeWalletVarsIntoEnv(
  baseEnv: Record<string, string>,
  wallet: ConnectedWalletState | null
): Record<string, string> {
  const next = { ...baseEnv };
  WALLET_SHELL_ENV_KEYS.forEach((k) => {
    delete next[k];
  });
  if (wallet) {
    Object.assign(next, buildWalletShellEnvVars(wallet));
  }
  return next;
}

async function executeSingleAsyncWalletCommand(
  segment: string,
  ctx: WalletCliBridgeContext
): Promise<WalletBridgeExecutionResult> {
  const expanded = expandShellVariables(segment.trim(), ctx.shellEnv);
  const tokens = tokenizeSimple(expanded);
  const head = (tokens[0] || '').toLowerCase();

  // 1. Live EVM JSON-RPC via curl (uses connected MetaMask provider/chain when available)
  if (head === 'curl') {
    const dataMatch =
      expanded.match(/--data(?:-raw)?\s+['"]?(\{[\s\S]*?\})['"]?(?:\s|$)/) ||
      expanded.match(/-d\s+['"]?(\{[\s\S]*?\})['"]?(?:\s|$)/);
    let rpcMethod = '';
    let rpcParams: unknown[] = [];
    if (dataMatch) {
      try {
        const parsed = JSON.parse(dataMatch[1]) as { method?: string; params?: unknown[] };
        rpcMethod = parsed.method || '';
        rpcParams = Array.isArray(parsed.params) ? parsed.params : [];
      } catch {
        // Fallback if quotes got stripped
      }
    }
    if (!rpcMethod) {
      const m = expanded.match(
        /\b(eth_blockNumber|eth_gasPrice|eth_getBalance|eth_chainId|eth_call|net_version)\b/
      );
      rpcMethod = m ? m[1] : '';
    }
    if (!rpcMethod) {
      return { handled: false, output: '' };
    }

    try {
      const activeChainId =
        ctx.connectedWallet?.ecosystem === 'evm'
          ? ctx.connectedWallet.chainId || '0x1'
          : ctx.shellEnv.WALLET_CHAIN_ID || '0x1';
      const result =
        ctx.connectedWallet?.ecosystem === 'evm' && !ctx.connectedWallet.isWatchOnly
          ? await ctx.onCallWalletRpc(rpcMethod, rpcParams)
          : await callEvmRpc(rpcMethod, rpcParams, activeChainId);
      const chainMeta = getEvmChainMeta(activeChainId);
      return {
        handled: true,
        output: JSON.stringify(
          {
            jsonrpc: '2.0',
            id: 1,
            network: `${chainMeta.name} (${chainMeta.chainId})`,
            source:
              ctx.connectedWallet?.ecosystem === 'evm'
                ? ctx.connectedWallet.providerName
                : 'Public EVM RPC',
            method: rpcMethod,
            result
          },
          null,
          2
        )
      };
    } catch {
      // Fall back gracefully to simulated shell.ts curl when offline / blocked
      return { handled: false, output: '' };
    }
  }

  // 2. Unified `crypto` research CLI
  if (head === 'crypto') {
    return executeCryptoResearchCommand(tokens.slice(1), ctx);
  }

  // 3. Foundry-style `cast` EVM CLI
  if (head === 'cast') {
    return executeCastCommand(tokens.slice(1), ctx);
  }

  // 4. Live mempool.space backing for `bitcoin-cli`
  if (head === 'bitcoin-cli') {
    if (!ctx.installedPackages.includes('bitcoin-cli')) {
      return {
        handled: true,
        isError: true,
        output: 'sh: bitcoin-cli: not found (Try: apk add bitcoin-cli or apk add cryptocurrency)'
      };
    }
    const subcmd = tokens.slice(1).find((a) => !a.startsWith('-'))?.toLowerCase() || '';
    const subIdx = tokens.findIndex((t, i) => i > 0 && t.toLowerCase() === subcmd);
    const subArgs = subIdx >= 0 ? tokens.slice(subIdx + 1) : [];

    try {
      if (subcmd === 'getblockcount') {
        const overview = await fetchBitcoinMempoolOverview();
        return { handled: true, output: String(overview.blockHeight) };
      }
      if (subcmd === 'getblockchaininfo') {
        const overview = await fetchBitcoinMempoolOverview();
        return {
          handled: true,
          output: JSON.stringify(
            {
              chain: 'main',
              blocks: overview.blockHeight,
              headers: overview.blockHeight,
              bestblockhash: overview.bestBlockHash,
              source: 'mempool.space (live)',
              pruned: false
            },
            null,
            2
          )
        };
      }
      if (subcmd === 'getmempoolinfo') {
        const overview = await fetchBitcoinMempoolOverview();
        return {
          handled: true,
          output: JSON.stringify(
            {
              loaded: true,
              size: overview.mempoolCount,
              bytes: overview.mempoolVsizeBytes,
              total_fee_btc: overview.mempoolTotalFeeBtc,
              fastest_sat_vb: overview.fees.fastestFee,
              half_hour_sat_vb: overview.fees.halfHourFee,
              hour_sat_vb: overview.fees.hourFee,
              minimum_sat_vb: overview.fees.minimumFee
            },
            null,
            2
          )
        };
      }
      if (subcmd === 'estimatesmartfee') {
        const targetBlocks = Number(subArgs[0]) || 6;
        const overview = await fetchBitcoinMempoolOverview();
        const satVb =
          targetBlocks <= 2
            ? overview.fees.fastestFee
            : targetBlocks <= 4
            ? overview.fees.halfHourFee
            : overview.fees.hourFee;
        const btcPerKb = Number(((satVb * 1000) / 100_000_000).toFixed(8));
        return {
          handled: true,
          output: JSON.stringify(
            {
              feerate_btc_kvb: btcPerKb,
              sat_per_vbyte: satVb,
              blocks: targetBlocks,
              source: 'mempool.space (live)'
            },
            null,
            2
          )
        };
      }
      if (subcmd === 'getrawtransaction') {
        const txid = subArgs[0] || '';
        if (!/^[0-9a-fA-F]{64}$/.test(txid)) {
          return {
            handled: true,
            isError: true,
            output: 'bitcoin-cli getrawtransaction <64-hex-txid>'
          };
        }
        const tx = await fetchBitcoinTxResearch(txid);
        return {
          handled: true,
          output: JSON.stringify(
            {
              txid: tx.txid,
              confirmed: tx.status.confirmed,
              block_height: tx.status.block_height ?? null,
              size_bytes: tx.size,
              vsize: Math.ceil(tx.weight / 4),
              fee_sats: tx.fee,
              fee_rate_sat_vb: Number((tx.fee / Math.max(1, tx.weight / 4)).toFixed(2)),
              inputs: tx.vin.length,
              outputs: tx.vout.length,
              total_out_btc: (
                tx.vout.reduce((acc, o) => acc + (o.value || 0), 0) / 100_000_000
              ).toFixed(8)
            },
            null,
            2
          )
        };
      }
      if (subcmd === 'getblock') {
        const ref = subArgs[0] || '';
        if (!ref) {
          return {
            handled: true,
            isError: true,
            output: 'bitcoin-cli getblock <block_hash_or_height>'
          };
        }
        const blk = await fetchBitcoinBlockResearch(ref);
        return {
          handled: true,
          output: JSON.stringify(
            {
              hash: blk.id,
              height: blk.height,
              time: new Date(blk.timestamp * 1000).toISOString(),
              nTx: blk.tx_count,
              size: blk.size,
              weight: blk.weight,
              merkleroot: blk.merkle_root,
              difficulty: blk.difficulty,
              nonce: blk.nonce
            },
            null,
            2
          )
        };
      }
      if (subcmd === 'getutxos') {
        const addr = subArgs[0] || '';
        const check = validateWalletAddress(addr);
        if (!check.valid || check.network !== 'bitcoin') {
          return {
            handled: true,
            isError: true,
            output: 'Usage: bitcoin-cli getutxos <btc_address>'
          };
        }
        const report = await fetchBitcoinAddressResearch(addr);
        return {
          handled: true,
          output: JSON.stringify(
            {
              address: report.address,
              confirmed_btc: (report.confirmedSats / 100_000_000).toFixed(8),
              pending_btc: (report.pendingSats / 100_000_000).toFixed(8),
              utxo_count: report.utxos.length,
              utxos: report.utxos
            },
            null,
            2
          )
        };
      }
    } catch {
      // Fallback gracefully to offline shell.ts when mempool.space is unreachable
      return { handled: false, output: '' };
    }
    return { handled: false, output: '' };
  }

  // 5. Live mempool.space backing for `electrum` research commands
  if (head === 'electrum') {
    if (!ctx.installedPackages.includes('electrum')) {
      return {
        handled: true,
        isError: true,
        output: 'sh: electrum: not found (Try: apk add electrum or apk add cryptocurrency)'
      };
    }
    const subcmd = tokens.slice(1).find((a) => !a.startsWith('-'))?.toLowerCase() || '';
    const subIdx = tokens.findIndex((t, i) => i > 0 && t.toLowerCase() === subcmd);
    const subArgs = subIdx >= 0 ? tokens.slice(subIdx + 1) : [];

    try {
      if (subcmd === 'fee') {
        const overview = await fetchBitcoinMempoolOverview();
        return {
          handled: true,
          output: JSON.stringify(overview.fees, null, 2)
        };
      }
      if (subcmd === 'utxo' || subcmd === 'history') {
        const addr = subArgs[0] || '';
        const check = validateWalletAddress(addr);
        if (!check.valid || check.network !== 'bitcoin') {
          return {
            handled: true,
            isError: true,
            output: `Usage: electrum ${subcmd} <btc_address>`
          };
        }
        const report = await fetchBitcoinAddressResearch(addr);
        return {
          handled: true,
          output:
            subcmd === 'utxo'
              ? JSON.stringify(
                  {
                    address: report.address,
                    confirmed_sats: report.confirmedSats,
                    utxos: report.utxos
                  },
                  null,
                  2
                )
              : JSON.stringify(
                  {
                    address: report.address,
                    tx_count: report.txCount,
                    recent_txs: report.recentTxs
                  },
                  null,
                  2
                )
        };
      }
    } catch {
      return { handled: false, output: '' };
    }
    return { handled: false, output: '' };
  }

  const isBareAutoSweep = head === 'auto-sweep' || head === 'autosweep';
  if (head !== 'wallet' && head !== 'metamask' && !isBareAutoSweep) {
    return { handled: false, output: '' };
  }

  const sub = isBareAutoSweep
    ? 'auto-sweep'
    : (tokens[1] || (head === 'metamask' ? 'status' : 'connect')).toLowerCase();
  const args = isBareAutoSweep ? tokens.slice(1) : tokens.slice(2);

  if (sub === 'status') {
    if (!ctx.connectedWallet) {
      const envWallet = ctx.shellEnv.WALLET;
      if (envWallet) {
        return {
          handled: true,
          output: [
            `Provider : ${ctx.shellEnv.WALLET_PROVIDER || 'Shell $WALLET Variable'}`,
            `Network  : ${ctx.shellEnv.WALLET_CHAIN || 'EVM'}${
              ctx.shellEnv.WALLET_CHAIN_ID ? ` (${ctx.shellEnv.WALLET_CHAIN_ID})` : ''
            }`,
            `Address  : ${envWallet}`,
            `Balance  : ${
              ctx.shellEnv.WALLET_BALANCE
                ? `${ctx.shellEnv.WALLET_BALANCE} ${ctx.shellEnv.WALLET_SYMBOL || ''}`.trim()
                : 'run "wallet balance" to query live RPC'
            }`,
            `Shell Env: $WALLET exported`
          ].join('\n')
        };
      }
      return {
        handled: true,
        output:
          'No MetaMask or Web3 wallet connected yet.\nRun "wallet connect", "wallet connect 0x...", or click "Connect Wallet".'
      };
    }
    return {
      handled: true,
      output: [
        `Provider : ${ctx.connectedWallet.providerName}${
          ctx.connectedWallet.isWatchOnly ? ' (Read-only)' : ''
        }`,
        `Network  : ${ctx.connectedWallet.chainLabel}${
          ctx.connectedWallet.chainId ? ` (${ctx.connectedWallet.chainId})` : ''
        }`,
        `Address  : ${ctx.connectedWallet.address}`,
        `Balance  : ${
          ctx.connectedWallet.balanceFormatted !== null
            ? `${ctx.connectedWallet.balanceFormatted} ${ctx.connectedWallet.nativeSymbol}`
            : ctx.connectedWallet.balanceLoading
            ? 'refreshing...'
            : 'unavailable'
        }`,
        `Shell Env: $WALLET & $METAMASK_ADDRESS linked`
      ].join('\n')
    };
  }

  if (sub === 'env') {
    const mergedEnv = ctx.connectedWallet
      ? mergeWalletVarsIntoEnv(ctx.shellEnv, ctx.connectedWallet)
      : ctx.shellEnv;
    const lines = WALLET_SHELL_ENV_KEYS.filter((k) => Boolean(mergedEnv[k])).map(
      (k) => `  ${k.padEnd(18)}= ${mergedEnv[k]}`
    );
    if (lines.length === 0) {
      return {
        handled: true,
        output:
          'No wallet linked to shell environment yet.\nRun "wallet connect" or "wallet connect <0x_address>" to link $WALLET and $METAMASK_ADDRESS.'
      };
    }
    return {
      handled: true,
      output: `Linked Wallet Shell Variables:\n${lines.join('\n')}`
    };
  }

  if (sub === 'disconnect' || sub === 'unlink') {
    ctx.onDisconnectWallet?.();
    const cleanedEnv = mergeWalletVarsIntoEnv(ctx.shellEnv, null);
    return {
      handled: true,
      output: '[DISCONNECTED] Unlinked active wallet and cleared $WALLET shell variables.',
      updatedWallet: null,
      walletMutated: true,
      newEnv: cleanedEnv,
      envMutated: true
    };
  }

  const rawSub = tokens[1];
  const isAddressShorthand =
    Boolean(rawSub) &&
    !ASYNC_WALLET_SUBCOMMANDS.has(rawSub.toLowerCase()) &&
    looksLikeWalletAddress(rawSub);

  if (isAddressShorthand || sub === 'watch' || (sub === 'connect' && args[0] && !args[0].startsWith('-'))) {
    const targetRaw = isAddressShorthand ? rawSub : args[0];
    const targetAddr = normalizeWalletAddressInput(targetRaw || '');
    if (!targetAddr) {
      return {
        handled: true,
        isError: true,
        output: `Usage: wallet ${isAddressShorthand ? 'connect' : sub} <0x_or_btc_or_sol_address> [label]`
      };
    }
    const labelArg = (isAddressShorthand ? tokens.slice(2) : args.slice(1)).join(' ').trim() || undefined;
    if (ctx.onConnectWatchOnly) {
      try {
        const watched = await ctx.onConnectWatchOnly(targetAddr, labelArg);
        if (!watched) {
          return {
            handled: true,
            isError: true,
            output: `wallet ${isAddressShorthand ? 'connect' : sub}: invalid address "${targetRaw}"`
          };
        }
        return {
          handled: true,
          updatedWallet: watched,
          walletMutated: true,
          newEnv: mergeWalletVarsIntoEnv(ctx.shellEnv, watched),
          envMutated: true,
          output: [
            `${
              watched.isWatchOnly ? '[LINKED WATCH-ONLY]' : '[CONNECTED LIVE]'
            } ${watched.providerName} -> ${watched.chainLabel}`,
            `Address  : ${watched.address}`,
            `Balance  : ${
              watched.balanceFormatted !== null
                ? `${watched.balanceFormatted} ${watched.nativeSymbol}`
                : 'fetching...'
            }`,
            `Shell Env: $WALLET & $METAMASK_ADDRESS linked to terminal`
          ].join('\n')
        };
      } catch (err) {
        return {
          handled: true,
          isError: true,
          output: `wallet ${isAddressShorthand ? 'connect' : sub}: ${formatWalletError(err, 'Invalid address.')}`
        };
      }
    }
  }

  if (sub === 'connect') {
    const forceReconnect = args.some((a) => a === '--force' || a === '--reconnect' || a === '-f');
    if (ctx.connectedWallet && !forceReconnect) {
      return {
        handled: true,
        updatedWallet: ctx.connectedWallet,
        walletMutated: true,
        newEnv: mergeWalletVarsIntoEnv(ctx.shellEnv, ctx.connectedWallet),
        envMutated: true,
        output: [
          `[ALREADY CONNECTED] ${ctx.connectedWallet.providerName}${
            ctx.connectedWallet.isWatchOnly ? ' (Watch-Only)' : ''
          } -> ${ctx.connectedWallet.chainLabel} (${ctx.connectedWallet.chainId || 'evm'})`,
          `Address    : ${ctx.connectedWallet.address}`,
          `Balance    : ${
            ctx.connectedWallet.balanceFormatted !== null
              ? `${ctx.connectedWallet.balanceFormatted} ${ctx.connectedWallet.nativeSymbol}`
              : 'refreshing...'
          }`,
          `Shell Env  : $WALLET & $METAMASK_ADDRESS linked to terminal`,
          `Tip        : Run "wallet connect --force" to pair a different wallet.`
        ].join('\n')
      };
    }
    try {
      const wallet = await ctx.onConnectMetaMask();
      if (!wallet) {
        const iframeHint = isEmbeddedIframe()
          ? 'Started MetaMask Connect (QR / Mobile) pairing in the wallet modal.\nScan the QR code with the MetaMask Mobile app, click "Open in New Tab" for the browser extension, or run:\n  wallet connect <0x_your_address>  (links Watch-Only immediately)'
          : 'Started MetaMask Connect (QR / Mobile) pairing in the wallet modal.\nScan the QR code with MetaMask Mobile, or run: wallet connect <0x_your_address>';
        return {
          handled: true,
          output: `Opened Connect Wallet & MetaMask Hub.\n${iframeHint}`
        };
      }
      return {
        handled: true,
        updatedWallet: wallet,
        walletMutated: true,
        newEnv: mergeWalletVarsIntoEnv(ctx.shellEnv, wallet),
        envMutated: true,
        output: [
          `[CONNECTED] ${wallet.providerName} -> ${wallet.chainLabel} (${wallet.chainId || 'evm'})`,
          `Address    : ${wallet.address}`,
          `Balance    : ${
            wallet.balanceFormatted !== null
              ? `${wallet.balanceFormatted} ${wallet.nativeSymbol}`
              : 'refreshing...'
          }`,
          `Shell Env  : $WALLET & $METAMASK_ADDRESS linked to terminal`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet connect: ${formatWalletError(err, 'Authorization declined.')}`
      };
    }
  }

  if (sub === 'balance' || sub === 'bal') {
    const rawExplicit = args[0] || (!ctx.connectedWallet ? ctx.shellEnv.WALLET : undefined);
    const explicitTarget = rawExplicit ? normalizeWalletAddressInput(rawExplicit) : undefined;
    if (explicitTarget) {
      const check = validateWalletAddress(explicitTarget);
      if (!check.valid) {
        return {
          handled: true,
          isError: true,
          output: `wallet balance: invalid address "${rawExplicit}" (${check.reason})`
        };
      }
      const eco =
        check.network === 'ethereum'
          ? 'evm'
          : check.network === 'solana'
          ? 'solana'
          : 'bitcoin';
      const activeChainId =
        eco === 'evm' && ctx.connectedWallet?.ecosystem === 'evm'
          ? ctx.connectedWallet.chainId || '0x1'
          : ctx.shellEnv.WALLET_CHAIN_ID || '0x1';
      try {
        const bal = await fetchLiveNativeBalance(eco, check.address, undefined, activeChainId);
        if (bal.formatted === null) {
          return {
            handled: true,
            isError: true,
            output: `wallet balance (${check.networkLabel}): ${bal.error || 'RPC unavailable'}`
          };
        }
        const sym =
          eco === 'solana'
            ? 'SOL'
            : eco === 'bitcoin'
            ? 'BTC'
            : getEvmChainMeta(activeChainId).symbol;
        return {
          handled: true,
          output: `[LIVE BALANCE] ${check.address}\nNetwork: ${
            eco === 'evm' ? getEvmChainMeta(activeChainId).name : check.networkLabel
          }\nBalance: ${bal.formatted} ${sym}`
        };
      } catch (err) {
        return {
          handled: true,
          isError: true,
          output: `wallet balance (${check.networkLabel}): ${formatWalletError(err, 'RPC unavailable')}`
        };
      }
    }

    if (!ctx.connectedWallet) {
      return {
        handled: true,
        isError: true,
        output:
          'wallet balance: no wallet connected yet. Run "wallet connect 0x..." or "wallet balance 0x..."'
      };
    }

    try {
      const refreshed = await ctx.onRefreshWalletBalance();
      const updatedWallet: ConnectedWalletState = {
        ...ctx.connectedWallet,
        balanceFormatted: refreshed ?? ctx.connectedWallet.balanceFormatted,
        balanceLoading: false
      };
      return {
        handled: true,
        updatedWallet,
        walletMutated: true,
        newEnv: mergeWalletVarsIntoEnv(ctx.shellEnv, updatedWallet),
        envMutated: true,
        output: [
          `[LIVE BALANCE] ${ctx.connectedWallet.providerName}`,
          `Address : ${ctx.connectedWallet.address}`,
          `Network : ${ctx.connectedWallet.chainLabel}`,
          `Balance : ${
            refreshed ?? ctx.connectedWallet.balanceFormatted ?? 'unavailable'
          } ${ctx.connectedWallet.nativeSymbol}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet balance: ${formatWalletError(err, 'Failed to refresh live balance.')}`
      };
    }
  }

  if (sub === 'accounts' || sub === 'account') {
    if (!ctx.connectedWallet) {
      return {
        handled: true,
        isError: true,
        output: 'wallet accounts: no wallet connected yet. Run "wallet connect" first.'
      };
    }
    const action = (args[0] || '').toLowerCase();
    if (action === 'switch' || action === 'select' || action === 'pick') {
      try {
        const accounts = await ctx.onRequestWalletAccounts();
        if (accounts.length === 0) {
          return {
            handled: true,
            isError: true,
            output: 'wallet accounts: no accounts were authorized in MetaMask.'
          };
        }
        const nextPrimary = accounts[0];
        const updatedWallet: ConnectedWalletState = {
          ...ctx.connectedWallet,
          address: nextPrimary,
          accounts
        };
        return {
          handled: true,
          updatedWallet,
          walletMutated: true,
          newEnv: mergeWalletVarsIntoEnv(ctx.shellEnv, updatedWallet),
          envMutated: true,
          output: `MetaMask account selection updated (${accounts.length} account${
            accounts.length === 1 ? '' : 's'
          } authorized):\n${accounts
            .map((a, i) => `  [${i}] ${a}${i === 0 ? ' (active -> $WALLET)' : ''}`)
            .join('\n')}`
        };
      } catch (err) {
        return {
          handled: true,
          isError: true,
          output: `wallet accounts: ${formatWalletError(err, 'Account switch canceled.')}`
        };
      }
    }

    const list = ctx.connectedWallet.accounts?.length
      ? ctx.connectedWallet.accounts
      : [ctx.connectedWallet.address];
    return {
      handled: true,
      output: [
        `Authorized ${ctx.connectedWallet.providerName} Accounts (${list.length}):`,
        ...list.map(
          (addr, i) =>
            `  [${i}] ${addr}${
              addr.toLowerCase() === ctx.connectedWallet?.address.toLowerCase()
                ? '  *active ($WALLET)'
                : ''
            }`
        ),
        '',
        'Tip: Run "wallet accounts switch" to authorize/switch accounts in MetaMask.'
      ].join('\n')
    };
  }

  if (sub === 'chain' || sub === 'network' || sub === 'net') {
    if (!ctx.connectedWallet || ctx.connectedWallet.ecosystem !== 'evm') {
      return {
        handled: true,
        isError: true,
        output: 'wallet chain: connect MetaMask or watch an EVM 0x address first (wallet connect 0x...).'
      };
    }
    const targetArg = args[0];
    if (!targetArg) {
      const current = getEvmChainMeta(ctx.connectedWallet.chainId);
      return {
        handled: true,
        output: [
          `Active Chain: ${current.name} (${current.chainId}, ${current.symbol})`,
          `RPC Endpoint: ${current.rpcUrl}`,
          '',
          'Switch with: wallet chain <mainnet|base|arbitrum|optimism|polygon|bsc|sepolia>'
        ].join('\n')
      };
    }
    const meta: EvmChainMeta | null = resolveEvmChainAlias(targetArg);
    if (!meta) {
      return {
        handled: true,
        isError: true,
        output: `wallet chain: unknown network "${targetArg}". Try mainnet, base, arbitrum, optimism, polygon, bsc, or sepolia.`
      };
    }
    try {
      const updated = await ctx.onSwitchWalletChain(meta.chainId);
      const effectiveWallet = updated || {
        ...ctx.connectedWallet,
        chainId: meta.chainId,
        chainLabel: meta.name,
        nativeSymbol: meta.symbol
      };
      return {
        handled: true,
        updatedWallet: effectiveWallet,
        walletMutated: true,
        newEnv: mergeWalletVarsIntoEnv(ctx.shellEnv, effectiveWallet),
        envMutated: true,
        output: `[CHAIN SWITCHED] ${effectiveWallet.chainLabel} (${meta.chainId}, ${meta.symbol})\nRPC Endpoint  : ${meta.rpcUrl}\nShell Env     : $EVM_RPC_URL & $WALLET_CHAIN updated`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet chain: ${err instanceof Error ? err.message : 'Failed to switch network.'}`
      };
    }
  }

  if (sub === 'sign') {
    if (!ctx.connectedWallet) {
      return {
        handled: true,
        isError: true,
        output: 'wallet sign: connect MetaMask or a browser wallet first.'
      };
    }
    if (ctx.connectedWallet.isWatchOnly) {
      return {
        handled: true,
        isError: true,
        output:
          'wallet sign: active wallet is Watch-Only. Create/import an In-App Signer or connect MetaMask in Connect Wallet to sign messages.'
      };
    }
    const message =
      args.join(' ').trim() || `iSH Terminal verification (${new Date().toISOString()})`;
    try {
      const sig = await ctx.onSignWalletMessage(message);
      return {
        handled: true,
        output: [
          `[SIGNED] ${ctx.connectedWallet.providerName} (${shortenWalletAddress(ctx.connectedWallet.address, 6, 4)})`,
          `Message  : ${message}`,
          `Signature: ${sig}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet sign: ${err instanceof Error ? err.message : 'Signature declined.'}`
      };
    }
  }

  if (sub === 'rpc') {
    const method = args[0] || 'eth_blockNumber';
    let params: unknown[] = [];
    const fallbackAddr =
      (ctx.connectedWallet?.ecosystem === 'evm' ? ctx.connectedWallet.address : undefined) ||
      ctx.shellEnv.WALLET ||
      ctx.shellEnv.METAMASK_ADDRESS ||
      ctx.shellEnv.ETH_ADDRESS;

    if (args[1]) {
      const rawParams = args.slice(1).join(' ').trim();
      if (rawParams.startsWith('[')) {
        try {
          const parsed = JSON.parse(rawParams);
          params = Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          return {
            handled: true,
            isError: true,
            output: `wallet rpc: invalid JSON params array "${rawParams}". Example: wallet rpc eth_getBalance '["$WALLET","latest"]'`
          };
        }
      } else if (/^0x[0-9a-fA-F]{40}$/.test(args[1]) && method === 'eth_getBalance') {
        params = [args[1], args[2] || 'latest'];
      } else {
        try {
          const parsed = JSON.parse(rawParams);
          params = Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          params = args.slice(1);
        }
      }
    } else if (method === 'eth_getBalance' && fallbackAddr) {
      params = [fallbackAddr, 'latest'];
    }

    const activeChainId =
      ctx.connectedWallet?.ecosystem === 'evm'
        ? ctx.connectedWallet.chainId || '0x1'
        : ctx.shellEnv.WALLET_CHAIN_ID || '0x1';
    const meta = getEvmChainMeta(activeChainId);

    try {
      const result =
        ctx.connectedWallet?.ecosystem === 'evm' && !ctx.connectedWallet.isWatchOnly
          ? await ctx.onCallWalletRpc(method, params)
          : await callEvmRpc(method, params, activeChainId);

      let decodedNote = '';
      if (typeof result === 'string' && /^0x[0-9a-f]+$/i.test(result)) {
        if (method === 'eth_blockNumber') {
          decodedNote = `\n# Block #${BigInt(result).toString()}`;
        } else if (method === 'eth_gasPrice') {
          const wei = BigInt(result);
          const gwei = Number(wei) / 1e9;
          decodedNote = `\n# ~${gwei.toFixed(3)} Gwei`;
        } else if (method === 'eth_getBalance') {
          const wei = BigInt(result);
          const whole = wei / 10n ** 18n;
          const frac = ((wei % 10n ** 18n) / 10n ** 12n).toString().padStart(6, '0');
          decodedNote = `\n# ${whole.toString()}.${frac} ${meta.symbol}`;
        }
      }

      return {
        handled: true,
        output: `${JSON.stringify(
          {
            network: meta.name,
            chainId: meta.chainId,
            method,
            result
          },
          null,
          2
        )}${decodedNote}`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet rpc (${method}): ${err instanceof Error ? err.message : 'RPC call failed'}`
      };
    }
  }

  if (sub === 'seeds' || sub === 'seed' || sub === 'vault') {
    ctx.onOpenWalletModal('seeds');
    return {
      handled: true,
      output: 'Opening Seed Phrase Search & Local Vault...'
    };
  }

  if (sub === 'auto-sweep' || sub === 'autosweep') {
    const isDryRun = args.some((a) => a === '--dry-run' || a === '-n' || a === 'plan');
    const cleanArgs = args.filter((a) => a !== '--dry-run' && a !== '-n' && a !== 'plan');
    const dest = normalizeWalletAddressInput(cleanArgs[0] || '');

    if (!dest) {
      ctx.onOpenWalletModal('transfer');
      return {
        handled: true,
        output: [
          'Usage: wallet auto-sweep <0x_destination> [--dry-run]',
          'Runs full sequence: scan ERC-20 tokens → transfer tokens first → re-estimate gas → send max native balance.',
          'Opened Wallet Transfer Funds panel so you can also run 1-click Auto-Sweep All.'
        ].join('\n')
      };
    }

    const check = validateWalletAddress(dest);
    if (!check.valid || check.network !== 'ethereum') {
      return {
        handled: true,
        isError: true,
        output: `wallet auto-sweep: invalid EVM destination "${dest}" (${check.valid ? `detected ${check.networkLabel}` : check.reason})`
      };
    }

    if (!ctx.connectedWallet || ctx.connectedWallet.ecosystem !== 'evm' || ctx.connectedWallet.isWatchOnly) {
      ctx.onOpenWalletModal('transfer', check.address);
      return {
        handled: true,
        isError: true,
        output:
          'wallet auto-sweep: connect a live MetaMask wallet or In-App Signer first. Opened Transfer Funds panel.'
      };
    }

    if (check.address.toLowerCase() === ctx.connectedWallet.address.toLowerCase()) {
      return {
        handled: true,
        isError: true,
        output: 'wallet auto-sweep: destination matches your active source wallet.'
      };
    }

    const chainId = ctx.connectedWallet.chainId || '0x1';
    let tokensResult: Awaited<ReturnType<typeof scanChainTokenBalances>> = [];
    let estResult: Awaited<ReturnType<typeof estimateNativeEvmTransferSweep>>;
    try {
      [tokensResult, estResult] = await Promise.all([
        scanChainTokenBalances(chainId, ctx.connectedWallet.address).catch(() => []),
        estimateNativeEvmTransferSweep(ctx.connectedWallet.address, check.address, chainId)
      ]);
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet auto-sweep: ${formatWalletError(err, 'Unable to inspect balances and estimate gas.')}`
      };
    }

    const heldTokens = tokensResult.filter((t) => t.balanceRaw > 0n);

    if (isDryRun) {
      const planLines = [
        `Auto-Sweep Plan (${ctx.connectedWallet.chainLabel}) [DRY RUN]`,
        `  From    : ${ctx.connectedWallet.address}`,
        `  To      : ${check.address}`,
        `  Tokens  : ${heldTokens.length > 0 ? heldTokens.map((t) => `${t.balanceFormatted} ${t.symbol}`).join(', ') : '(none detected)'}`,
        `  Native  : ${estResult.balanceFormatted} ${estResult.symbol} (est. max sweep: ${estResult.maxSendableFormatted} ${estResult.symbol}, gas ~${estResult.estimatedFeeFormatted} ${estResult.symbol})`,
        '',
        'Execution Order:'
      ];
      heldTokens.forEach((t, i) => {
        planLines.push(`  ${i + 1}. Sweep ${t.balanceFormatted} ${t.symbol} (ERC-20)`);
      });
      planLines.push(
        `  ${heldTokens.length + 1}. Re-estimate gas & sweep remaining ${estResult.symbol}`,
        '',
        `Run "wallet auto-sweep ${check.address}" to execute.`
      );
      return { handled: true, output: planLines.join('\n') };
    }

    const receiptLines: string[] = [
      `Auto-Sweep Execution (${ctx.connectedWallet.providerName} · ${ctx.connectedWallet.chainLabel})`,
      `  From: ${ctx.connectedWallet.address}`,
      `  To  : ${check.address}`,
      ''
    ];
    let sentCount = 0;

    // 1. Transfer ERC-20 tokens first while native gas is still held
    if (heldTokens.length > 0) {
      if (!ctx.onSendTokenTransfer) {
        ctx.onOpenWalletModal('transfer', check.address);
        return {
          handled: true,
          isError: true,
          output: `Found ${heldTokens.length} ERC-20 token(s) to sweep first. Opened Transfer Funds panel for Auto-Sweep All.`
        };
      }
      for (const tok of heldTokens) {
        try {
          const res = await ctx.onSendTokenTransfer({
            to: check.address,
            tokenAddress: tok.address,
            amountRaw: tok.balanceRaw,
            symbol: tok.symbol,
            amountFormatted: tok.balanceFormatted
          });
          sentCount += 1;
          receiptLines.push(
            `  [OK] ${tok.balanceFormatted} ${tok.symbol} -> ${res.txHash}`,
            `       ${res.explorerTxUrl}`
          );
        } catch (err) {
          receiptLines.push(
            `  [STOPPED] ${tok.symbol}: ${formatWalletError(err, 'Rejected or failed.')}`
          );
          return {
            handled: true,
            isError: true,
            output: receiptLines.join('\n')
          };
        }
      }
    } else {
      receiptLines.push('  [SKIP] No preset ERC-20 token balances detected.');
    }

    // 2. Re-estimate gas fresh after token sweeps
    const freshEst = await estimateNativeEvmTransferSweep(
      ctx.connectedWallet.address,
      check.address,
      chainId
    ).catch(() => estResult);

    if (freshEst.maxSendableWei <= 0n) {
      receiptLines.push(
        `  [SKIP] Native ${freshEst.symbol}: balance (${freshEst.balanceFormatted}) does not exceed gas buffer (${freshEst.estimatedFeeFormatted}).`
      );
      return {
        handled: true,
        isError: sentCount === 0,
        output: receiptLines.join('\n')
      };
    }

    // 3. Execute final native max sweep
    try {
      const nativeRes = await ctx.onSendWalletTransfer({
        to: check.address,
        amountStr: freshEst.maxSendableFormatted,
        useMaxSweep: true
      });
      sentCount += 1;
      receiptLines.push(
        `  [OK] ${nativeRes.amountFormatted} ${nativeRes.symbol} (Max Sweep) -> ${nativeRes.txHash}`,
        `       ${nativeRes.explorerTxUrl}`,
        '',
        `Completed ${sentCount} transaction(s) in sequence (ERC-20 → Native).`
      );
      return {
        handled: true,
        output: receiptLines.join('\n')
      };
    } catch (err) {
      receiptLines.push(
        `  [STOPPED] Native ${freshEst.symbol}: ${formatWalletError(err, 'Rejected or failed.')}`
      );
      return {
        handled: true,
        isError: true,
        output: receiptLines.join('\n')
      };
    }
  }

  if (sub === 'send' || sub === 'transfer' || sub === 'sweep') {
    const dest = normalizeWalletAddressInput(args[0] || '');
    const amountArg = (args[1] || '').trim();

    if (!dest) {
      ctx.onOpenWalletModal('transfer');
      return {
        handled: true,
        output: 'Opening Wallet Transfer Funds panel...'
      };
    }

    const check = validateWalletAddress(dest);
    if (!check.valid) {
      return {
        handled: true,
        isError: true,
        output: `wallet ${sub}: invalid destination "${dest}" (${check.reason})`
      };
    }

    if (check.network === 'bitcoin') {
      ctx.onOpenWalletModal('transfer', check.address);
      return {
        handled: true,
        output: `Bitcoin destination validated (${check.address}). Opened Transfer Funds Electrum BTC helper.`
      };
    }

    if (!amountArg && sub === 'transfer') {
      ctx.onOpenWalletModal('transfer', check.address);
      return {
        handled: true,
        output: `Opening Wallet Transfer Funds panel (destination: ${check.address})...`
      };
    }

    if (!ctx.connectedWallet || ctx.connectedWallet.ecosystem !== 'evm' || ctx.connectedWallet.isWatchOnly) {
      ctx.onOpenWalletModal('transfer', check.address);
      return {
        handled: true,
        isError: true,
        output:
          'wallet send: live In-App Signer or MetaMask extension required to sign & send. Opened Transfer Funds panel.'
      };
    }

    const isSweep =
      amountArg.toLowerCase() === 'max' ||
      amountArg.toLowerCase() === 'all' ||
      amountArg === '!';

    if (!amountArg) {
      try {
        const est = await estimateNativeEvmTransferSweep(
          ctx.connectedWallet.address,
          check.address,
          ctx.connectedWallet.chainId || '0x1'
        );
        return {
          handled: true,
          output: [
            `Transfer Pre-Flight (${ctx.connectedWallet.chainLabel}):`,
            `  From       : ${ctx.connectedWallet.address}`,
            `  To         : ${check.address}`,
            `  Balance    : ${est.balanceFormatted} ${est.symbol}`,
            `  Est. Gas   : ~${est.estimatedFeeFormatted} ${est.symbol} (${est.gasPriceGwei} Gwei)`,
            `  Max Sweep  : ${est.maxSendableFormatted} ${est.symbol}`,
            `Run "wallet send ${check.address} max" or "wallet send ${check.address} 0.01" to execute in MetaMask.`
          ].join('\n')
        };
      } catch (err) {
        return {
          handled: true,
          isError: true,
          output: `wallet ${sub}: ${formatWalletError(err, 'Unable to estimate transfer gas.')}`
        };
      }
    }

    try {
      const res = await ctx.onSendWalletTransfer({
        to: check.address,
        amountStr: isSweep ? undefined : amountArg,
        useMaxSweep: isSweep
      });
      return {
        handled: true,
        output: [
          `[TX SENT] ${ctx.connectedWallet.providerName} (${ctx.connectedWallet.chainLabel})`,
          `  From    : ${ctx.connectedWallet.address}`,
          `  To      : ${check.address}`,
          `  Amount  : ${res.amountFormatted} ${res.symbol}${isSweep ? ' (Max Sweep)' : ''}`,
          `  TxHash  : ${res.txHash}`,
          `  Explorer: ${res.explorerTxUrl}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet ${sub}: ${formatWalletError(err, 'Transaction rejected or failed.')}`
      };
    }
  }

  // Wallet On-Chain Research Subcommands
  if (sub === 'portfolio' || sub === 'scan' || sub === 'multichain') {
    const targetAddr = resolveEvmTargetAddress(args[0], ctx);
    if (!targetAddr) {
      return {
        handled: true,
        isError: true,
        output: `wallet ${sub}: connect a wallet or pass an EVM address (e.g. wallet ${sub} 0x...).`
      };
    }
    try {
      const activeChain = getEvmChainMeta(ctx.connectedWallet?.chainId || '0x1').chainId;
      const [chains, tokens] = await Promise.all([
        scanEvmChainBalances(targetAddr),
        scanChainTokenBalances(activeChain, targetAddr)
      ]);
      const lines = [
        `Multi-Chain Portfolio Scan: ${toEip55ChecksumAddress(targetAddr).checksum}`,
        'Network             Symbol      Balance',
        '---------------------------------------------',
        ...chains.map(
          (c) =>
            `${c.chainName.padEnd(20)}${c.symbol.padEnd(12)}${c.balanceFormatted}${
              c.chainId.toLowerCase() === activeChain.toLowerCase() ? '  *active' : ''
            }`
        )
      ];
      if (tokens.length > 0) {
        lines.push('', `ERC-20 Tokens Found on ${getEvmChainMeta(activeChain).name}:`);
        tokens.forEach((t) =>
          lines.push(`  ${t.symbol.padEnd(10)} ${t.balanceFormatted.padEnd(18)} (${t.address})`)
        );
      }
      return { handled: true, output: lines.join('\n') };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet ${sub}: ${err instanceof Error ? err.message : 'Multi-chain scan failed.'}`
      };
    }
  }

  if (sub === 'tokens' || sub === 'erc20') {
    const targetOwner = resolveEvmTargetAddress(args[0], ctx);
    if (!targetOwner) {
      return {
        handled: true,
        isError: true,
        output: 'wallet tokens: connect MetaMask or specify owner address (wallet tokens 0x...).'
      };
    }
    const activeChain = ctx.connectedWallet?.chainId || ctx.shellEnv.WALLET_CHAIN_ID || '0x1';
    const meta = getEvmChainMeta(activeChain);
    try {
      const tokenArg = normalizeWalletAddressInput(args[1] || '');
      if (tokenArg && /^0x[0-9a-fA-F]{40}$/.test(tokenArg)) {
        const info = await fetchErc20TokenInfo(meta.chainId, tokenArg, targetOwner);
        return {
          handled: true,
          output: [
            `ERC-20 Token (${meta.name}):`,
            `  Symbol   : ${info.symbol} (decimals: ${info.decimals})`,
            `  Contract : ${info.address}`,
            `  Owner    : ${targetOwner}`,
            `  Balance  : ${info.balanceFormatted} ${info.symbol}`
          ].join('\n')
        };
      }
      const found = await scanChainTokenBalances(meta.chainId, targetOwner);
      const presets = COMMON_EVM_TOKENS[meta.chainId.toLowerCase()] || [];
      if (found.length === 0) {
        return {
          handled: true,
          output: `No non-zero preset ERC-20 balances (${presets
            .map((p) => p.symbol)
            .join(', ') || 'none configured'}) on ${meta.name} for ${targetOwner}.`
        };
      }
      return {
        handled: true,
        output: [
          `ERC-20 Holdings on ${meta.name} (${targetOwner}):`,
          ...found.map((t) => `  ${t.symbol.padEnd(10)} ${t.balanceFormatted}  (${t.address})`)
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet tokens: ${err instanceof Error ? err.message : 'Token lookup failed.'}`
      };
    }
  }

  if (sub === 'inspect' || sub === 'contract' || sub === 'nonce') {
    const targetAddr = resolveEvmTargetAddress(args[0], ctx);
    if (!targetAddr) {
      return {
        handled: true,
        isError: true,
        output: `wallet ${sub}: specify a 0x... address or link a wallet first.`
      };
    }
    const activeChain = ctx.connectedWallet?.chainId || ctx.shellEnv.WALLET_CHAIN_ID || '0x1';
    try {
      const rep = await fetchEvmAddressInspection(targetAddr, activeChain);
      if (sub === 'nonce') {
        const pendingCount = Math.max(0, rep.pendingNonce - rep.confirmedNonce);
        return {
          handled: true,
          output: [
            `Nonce Status (${rep.chainName}): ${rep.checksumAddress}`,
            `  Confirmed Nonce : ${rep.confirmedNonce}`,
            `  Pending Nonce   : ${rep.pendingNonce}${
              pendingCount > 0 ? ` (${pendingCount} queued tx)` : ' (queue clear)'
            }`
          ].join('\n')
        };
      }
      return {
        handled: true,
        output: [
          `EVM Address Forensics (${rep.chainName}):`,
          `  Address   : ${rep.checksumAddress} (${rep.checksumValid ? 'EIP-55 valid' : 'non-checksummed hex'})`,
          `  Type      : ${rep.accountType}${
            rep.codeSizeBytes > 0 ? ` (${rep.codeSizeBytes} bytecode bytes)` : ''
          }`,
          `  Balance   : ${rep.balanceFormatted} ${rep.symbol}`,
          `  Nonce     : ${rep.confirmedNonce} confirmed / ${rep.pendingNonce} pending`,
          `  Explorer  : ${rep.explorerUrl}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet ${sub}: ${err instanceof Error ? err.message : 'Inspection failed.'}`
      };
    }
  }

  if (sub === 'tx') {
    const txHash = (args[0] || '').trim();
    if (!txHash) {
      return { handled: true, isError: true, output: 'Usage: wallet tx <0x_tx_hash_or_btc_txid>' };
    }
    try {
      if (/^[0-9a-fA-F]{64}$/.test(txHash)) {
        const btcTx = await fetchBitcoinTxResearch(txHash);
        const totalOut = (
          btcTx.vout.reduce((acc, o) => acc + (o.value || 0), 0) / 100_000_000
        ).toFixed(8);
        return {
          handled: true,
          output: [
            `Bitcoin Transaction: ${btcTx.txid}`,
            `  Status    : ${
              btcTx.status.confirmed
                ? `Confirmed in block #${btcTx.status.block_height}`
                : 'Unconfirmed (Mempool)'
            }`,
            `  Size      : ${btcTx.size} bytes (${Math.ceil(btcTx.weight / 4)} vB)`,
            `  Fee       : ${btcTx.fee} sats (${(btcTx.fee / Math.max(1, btcTx.weight / 4)).toFixed(
              1
            )} sat/vB)`,
            `  IOs       : ${btcTx.vin.length} input(s) -> ${btcTx.vout.length} output(s) (${totalOut} BTC)`
          ].join('\n')
        };
      }
      if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
        return {
          handled: true,
          isError: true,
          output: 'Invalid tx hash: expected 0x + 64 hex (EVM) or 64 hex (Bitcoin TXID).'
        };
      }
      const chainMeta = args[1]
        ? resolveEvmChainAlias(args[1]) || getEvmChainMeta(ctx.connectedWallet?.chainId || '0x1')
        : getEvmChainMeta(ctx.connectedWallet?.chainId || '0x1');
      const rep = await fetchEvmTransactionDetails(txHash, chainMeta.chainId);
      return {
        handled: true,
        output: [
          `EVM Transaction (${rep.chainName}): ${rep.hash}`,
          `  Status    : ${rep.status}${
            rep.blockNumber !== null
              ? ` (Block #${rep.blockNumber}, ${rep.confirmations} confs)`
              : ''
          }`,
          `  From      : ${rep.from}`,
          `  To        : ${rep.to || '(Contract Creation)'}`,
          `  Value     : ${rep.valueFormatted} ${rep.symbol}`,
          `  Gas Used  : ${rep.gasUsed !== null ? rep.gasUsed.toString() : 'pending'} / ${rep.gasLimit.toString()} (${rep.effectiveGasPriceGwei} Gwei)`,
          `  Tx Fee    : ${rep.txFeeFormatted ? `${rep.txFeeFormatted} ${rep.symbol}` : 'pending'}`,
          `  Calldata  : ${rep.inputBytes} bytes${
            rep.methodSelector
              ? ` · selector ${rep.methodSelector}${
                  rep.methodSignature ? ` (${rep.methodSignature})` : ''
                }`
              : ''
          }`,
          `  Explorer  : ${rep.explorerUrl}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet tx: ${err instanceof Error ? err.message : 'Transaction lookup failed.'}`
      };
    }
  }

  if (sub === 'block') {
    const blockArg = args[0] || 'latest';
    const chainMeta = args[1]
      ? resolveEvmChainAlias(args[1]) || getEvmChainMeta(ctx.connectedWallet?.chainId || '0x1')
      : getEvmChainMeta(ctx.connectedWallet?.chainId || '0x1');
    try {
      const rep = await fetchEvmBlockDetails(blockArg, chainMeta.chainId);
      return {
        handled: true,
        output: [
          `Block #${rep.number} (${rep.chainName})`,
          `  Hash        : ${rep.hash}`,
          `  Timestamp   : ${rep.timestampIso}`,
          `  Transactions: ${rep.txCount}`,
          `  Gas Used    : ${rep.gasUsed.toString()} / ${rep.gasLimit.toString()} (${rep.utilizationPct})`,
          `  Base Fee    : ${rep.baseFeeGwei !== null ? `${rep.baseFeeGwei} Gwei` : 'n/a'}`,
          `  Fee Recip.  : ${rep.miner}`,
          `  Explorer    : ${rep.explorerUrl}`
        ].join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet block: ${err instanceof Error ? err.message : 'Block lookup failed.'}`
      };
    }
  }

  if (sub === 'gas' || sub === 'fees') {
    try {
      const report = await fetchMultiChainGasTracker();
      const lines = [
        'Live Cross-Chain Gas & Fee Tracker:',
        'Network              Gas Price         Std 21k Transfer',
        '--------------------------------------------------------',
        ...report.evm.map(
          (r) =>
            `${r.name.padEnd(21)}${(r.gasPriceGwei === 'offline'
              ? 'offline'
              : `${r.gasPriceGwei} Gwei`
            ).padEnd(18)}${r.standardTransferCost}`
        )
      ];
      if (report.btcFees) {
        lines.push(
          '',
          `Bitcoin Mempool Fees: Fastest ${report.btcFees.fastestFee} sat/vB · 30m ${report.btcFees.halfHourFee} sat/vB · 1h ${report.btcFees.hourFee} sat/vB · Min ${report.btcFees.minimumFee} sat/vB`
        );
      }
      return { handled: true, output: lines.join('\n') };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet gas: ${err instanceof Error ? err.message : 'Gas tracker failed.'}`
      };
    }
  }

  if (sub === 'decode' || sub === 'abi') {
    const rawHex = args[0] || '';
    if (!rawHex) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: wallet decode <0x_calldata>'
      };
    }
    try {
      const dec = decodeEvmCalldata(rawHex);
      const lines = [
        `ABI Calldata Decode:`,
        `  Selector  : ${dec.selector}`,
        `  Signature : ${dec.signature || 'Unknown selector (raw 32-byte words below)'}`
      ];
      dec.words.forEach((w) => {
        lines.push(
          `  arg[${w.index}]    : ${w.asAddress ? `address ${w.asAddress}` : `uint256 ${w.asUint256}`} (${w.hex})`
        );
      });
      return { handled: true, output: lines.join('\n') };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `wallet decode: ${err instanceof Error ? err.message : 'Decode failed.'}`
      };
    }
  }

  return { handled: false, output: '' };
}

function resolveEvmTargetAddress(
  explicit: string | undefined,
  ctx: WalletCliBridgeContext
): string | null {
  const clean = normalizeWalletAddressInput(explicit || '');
  if (clean) {
    return /^0x[0-9a-fA-F]{40}$/.test(clean) ? clean : null;
  }
  const active =
    ctx.connectedWallet?.ecosystem === 'evm'
      ? ctx.connectedWallet.address
      : ctx.shellEnv.METAMASK_ADDRESS || ctx.shellEnv.ETH_ADDRESS || ctx.shellEnv.WALLET;
  return active && /^0x[0-9a-fA-F]{40}$/.test(active) ? active : null;
}

async function executeCryptoResearchCommand(
  args: string[],
  ctx: WalletCliBridgeContext
): Promise<WalletBridgeExecutionResult> {
  const sub = (args[0] || 'help').toLowerCase();
  const rest = args.slice(1);

  if (sub === 'help' || sub === '--help' || sub === '-h') {
    return {
      handled: true,
      output: formatCryptoHelp()
    };
  }

  if (sub === 'market' || sub === 'price' || sub === 'prices') {
    try {
      const snap = await fetchCryptoMarketSnapshot(rest.length > 0 ? rest : undefined);
      const fmtMoney = (n: number | null) => {
        if (n === null) return '—';
        if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
        if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
        return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
      };
      const lines = [
        `Live Crypto Market Intelligence (${snap.source}):`,
        'Asset   Symbol   Price (USD)        24h        Market Cap',
        '------------------------------------------------------------',
        ...snap.entries.map((e) => {
          const priceStr =
            e.priceUsd >= 1
              ? `$${e.priceUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : `$${e.priceUsd.toFixed(4)}`;
          const chgStr =
            e.change24hPct !== null
              ? `${e.change24hPct >= 0 ? '+' : ''}${e.change24hPct.toFixed(2)}%`
              : '—';
          return `${e.name.padEnd(10).slice(0, 10)}${e.symbol.padEnd(7)}${priceStr.padEnd(19)}${chgStr.padEnd(11)}${fmtMoney(e.marketCapUsd)}`;
        })
      ];
      return { handled: true, output: lines.join('\n') };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto market: ${err instanceof Error ? err.message : 'Market API unavailable.'}`
      };
    }
  }

  if (sub === 'gas' || sub === 'fees') {
    return executeSingleAsyncWalletCommand('wallet gas', ctx);
  }

  if (sub === 'portfolio' || sub === 'scan') {
    return executeSingleAsyncWalletCommand(
      `wallet portfolio ${rest[0] || ''}`.trim(),
      ctx
    );
  }

  if (sub === 'tokens' || sub === 'erc20') {
    return executeSingleAsyncWalletCommand(
      `wallet tokens ${rest.join(' ')}`.trim(),
      ctx
    );
  }

  if (sub === 'decode' || sub === 'abi') {
    return executeSingleAsyncWalletCommand(
      `wallet decode ${rest.join(' ')}`.trim(),
      ctx
    );
  }

  if (sub === 'tx') {
    return executeSingleAsyncWalletCommand(
      `wallet tx ${rest.join(' ')}`.trim(),
      ctx
    );
  }

  if (sub === 'block') {
    const first = (rest[0] || 'latest').toLowerCase();
    if (first === 'btc' || first === 'bitcoin') {
      try {
        const ref = rest[1] || String((await fetchBitcoinMempoolOverview()).blockHeight);
        const blk = await fetchBitcoinBlockResearch(ref);
        return {
          handled: true,
          output: [
            `Bitcoin Block #${blk.height}`,
            `  Hash       : ${blk.id}`,
            `  Timestamp  : ${new Date(blk.timestamp * 1000).toISOString()}`,
            `  Tx Count   : ${blk.tx_count}`,
            `  Size/Weight: ${blk.size} bytes / ${blk.weight} WU`,
            `  Merkle Root: ${blk.merkle_root}`
          ].join('\n')
        };
      } catch (err) {
        return {
          handled: true,
          isError: true,
          output: `crypto block btc: ${err instanceof Error ? err.message : 'Bitcoin block lookup failed.'}`
        };
      }
    }
    return executeSingleAsyncWalletCommand(
      `wallet block ${rest.join(' ')}`.trim(),
      ctx
    );
  }

  if (sub === 'address' || sub === 'addr') {
    const rawTarget = rest[0] || ctx.connectedWallet?.address || ctx.shellEnv.WALLET || '';
    const target = normalizeWalletAddressInput(rawTarget);
    if (!target) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto address <btc|eth|sol_address> [evm_chain]'
      };
    }
    const validation = validateWalletAddress(target);
    if (!validation.valid) {
      return {
        handled: true,
        isError: true,
        output: `crypto address: invalid address "${target}" (${validation.reason})`
      };
    }
    try {
      if (validation.network === 'ethereum') {
        const chainMeta = rest[1]
          ? resolveEvmChainAlias(rest[1]) || getEvmChainMeta(ctx.connectedWallet?.chainId || '0x1')
          : getEvmChainMeta(ctx.connectedWallet?.chainId || '0x1');
        const [insp, chains] = await Promise.all([
          fetchEvmAddressInspection(target, chainMeta.chainId),
          scanEvmChainBalances(target)
        ]);
        const nonZeroChains = chains.filter((c) => {
          try {
            return BigInt(c.balanceWeiStr) > 0n;
          } catch {
            return false;
          }
        });
        return {
          handled: true,
          output: [
            `Address Intelligence (${validation.format}): ${insp.checksumAddress}`,
            `  Checksum   : ${insp.checksumValid ? 'EIP-55 Valid' : 'Lowercase / Non-checksummed'}`,
            `  Type       : ${insp.accountType}${
              insp.codeSizeBytes > 0 ? ` (${insp.codeSizeBytes} bytes bytecode)` : ''
            }`,
            `  Active Net : ${insp.chainName} -> ${insp.balanceFormatted} ${insp.symbol} (nonce ${insp.confirmedNonce}/${insp.pendingNonce})`,
            `  Funded Nets: ${
              nonZeroChains.length > 0
                ? nonZeroChains
                    .map((c) => `${c.chainName} (${c.balanceFormatted} ${c.symbol})`)
                    .join(', ')
                : '0 across scanned chains'
            }`,
            `  Explorer   : ${insp.explorerUrl}`
          ].join('\n')
        };
      }

      if (validation.network === 'bitcoin') {
        const btc = await fetchBitcoinAddressResearch(target);
        return {
          handled: true,
          output: [
            `Bitcoin Address Intelligence (${validation.format}): ${btc.address}`,
            `  Confirmed : ${(btc.confirmedSats / 100_000_000).toFixed(8)} BTC (${btc.confirmedSats} sats)`,
            `  Pending   : ${(btc.pendingSats / 100_000_000).toFixed(8)} BTC`,
            `  History   : ${btc.txCount} tx(s) · Received ${(btc.totalFundedSats / 100_000_000).toFixed(8)} BTC · Spent ${(btc.totalSpentSats / 100_000_000).toFixed(8)} BTC`,
            `  UTXOs     : ${btc.utxos.length}${
              btc.utxos.length > 0
                ? ` (top: ${btc.utxos[0].valueSats} sats @ ${btc.utxos[0].txid.slice(0, 12)}…:${btc.utxos[0].vout})`
                : ''
            }`
          ].join('\n')
        };
      }

      if (validation.network === 'solana') {
        const sol = await fetchSolanaAccountResearch(target);
        return {
          handled: true,
          output: [
            `Solana Account Intelligence (${validation.format}): ${sol.address}`,
            `  Current Slot: #${sol.slot}`,
            `  Balance     : ${sol.solFormatted} SOL (${sol.lamports} lamports)`,
            `  Owner Prog  : ${sol.ownerProgram}`,
            `  Executable  : ${sol.executable ? 'Yes (Program Account)' : 'No (Data/Wallet Account)'} (${sol.dataBytes} bytes)`,
            `  Recent Txs  : ${
              sol.recentSignatures.length > 0
                ? sol.recentSignatures
                    .map((s) => `${s.signature.slice(0, 14)}… (${s.status}, slot ${s.slot})`)
                    .join('; ')
                : 'none'
            }`
          ].join('\n')
        };
      }

      return {
        handled: true,
        output: `Validated ${validation.networkLabel} (${validation.format}): ${validation.address}\n${validation.reason}`
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto address: ${err instanceof Error ? err.message : 'Address lookup failed.'}`
      };
    }
  }

  if (sub === 'sig' || sub === 'selector') {
    const signature = rest.join(' ').trim();
    if (!signature) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto sig "transfer(address,uint256)"'
      };
    }
    const res = computeSoliditySelector(signature);
    return {
      handled: true,
      output: [
        `Signature   : ${res.signature}`,
        `4-Byte Sel  : ${res.selector}`,
        `Keccak-256  : ${res.keccak}`
      ].join('\n')
    };
  }

  if (sub === 'keccak' || sub === 'keccak256') {
    const payload = rest.join(' ');
    return {
      handled: true,
      output: keccak256Hex(payload)
    };
  }

  if (sub === 'checksum' || sub === 'eip55') {
    const addr = rest[0] || ctx.connectedWallet?.address || '';
    const cs = toEip55ChecksumAddress(addr);
    if (!cs.isValidHex) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto checksum <0x_40_hex_address>'
      };
    }
    return {
      handled: true,
      output: [
        `EIP-55 Checksum : ${cs.checksum}`,
        `Input Status    : ${
          !cs.wasChecksummed
            ? 'Unchecksummed lowercase/uppercase input -> converted'
            : cs.checksumMatches
            ? 'VALID mixed-case EIP-55 checksum'
            : 'WARNING: input mixed-case checksum MISMATCH'
        }`
      ].join('\n')
    };
  }

  if (sub === 'units' || sub === 'unit' || sub === 'convert') {
    const amount = rest[0] || '';
    const unit = rest[1] || '';
    if (!amount || !unit) {
      return {
        handled: true,
        isError: true,
        output: 'Usage: crypto units <amount> <wei|gwei|eth|sat|mbtc|btc|lamports|sol>'
      };
    }
    try {
      const rows = convertCryptoUnits(amount, unit);
      return {
        handled: true,
        output: rows.map((r) => `  ${r.unit.padEnd(18)}: ${r.value}`).join('\n')
      };
    } catch (err) {
      return {
        handled: true,
        isError: true,
        output: `crypto units: ${err instanceof Error ? err.message : 'Conversion error.'}`
      };
    }
  }

  if (sub === 'bip39' || sub === 'hd' || sub === 'mnemonic') {
    const phrase =
      rest.join(' ').trim() ||
      'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const report = await analyzeBip39Phrase(phrase);
    return {
      handled: true,
      output: [
        `BIP-39 / BIP-32 Mnemonic Analysis (${report.wordCount} words):`,
        `  Valid Word Count : ${report.validWordCount ? 'Yes' : 'No (standard is 12, 15, 18, 21, or 24)'}`,
        `  Entropy / Cksum  : ${report.entropyBits} bits entropy + ${report.checksumBits} bits SHA-256 checksum = ${report.totalBits} bits`,
        `  SHA-256 ID       : ${report.sha256Fingerprint}`,
        `  PBKDF2-SHA512    : ${report.pbkdf2SeedPreviewHex}`,
        '  Standard Derivation Paths:',
        ...report.derivationPaths.map(
          (p) => `    ${p.standard.padEnd(22)} ${p.coin.padEnd(18)} ${p.path}`
        )
      ].join('\n')
    };
  }

  const defaultChainId =
    ctx.connectedWallet?.ecosystem === 'evm'
      ? ctx.connectedWallet.chainId || '0x1'
      : ctx.shellEnv.WALLET_CHAIN_ID || '0x1';
  const connectedAddress =
    ctx.connectedWallet?.ecosystem === 'evm'
      ? ctx.connectedWallet.address
      : ctx.shellEnv.METAMASK_ADDRESS || ctx.shellEnv.ETH_ADDRESS;
  const expanded = await runExpandedCryptoSubcommand(sub, rest, defaultChainId, connectedAddress);
  if (expanded.handled) {
    return expanded;
  }

  return {
    handled: true,
    isError: true,
    output: `crypto: unknown subcommand "${sub}". Run "crypto --help" for all crypto commands.`
  };
}

async function executeCastCommand(
  args: string[],
  ctx: WalletCliBridgeContext
): Promise<WalletBridgeExecutionResult> {
  const sub = (args[0] || 'help').toLowerCase();
  const rest = args.slice(1);

  if (sub === 'help' || sub === '--help' || sub === '-h') {
    return {
      handled: true,
      output: `cast (Foundry-Compatible Web3 EVM CLI):
  cast block-number [chain]       Print latest canonical block height
  cast gas-price [chain]          Print live gas price in Wei & Gwei
  cast chain-id                   Print active MetaMask / EVM chain ID
  cast balance [0x_addr] [chain]  Query ETH/native balance
  cast nonce [0x_addr] [chain]    Query confirmed & pending nonce
  cast code <0x_addr> [chain]     Check bytecode size (EOA vs Contract)
  cast call <to> <sig|0xdata> [arg]  Call read-only smart contract view function
  cast tx <0x_hash> [chain]       Inspect transaction & receipt
  cast block [ref] [chain]        Inspect block header & baseFeePerGas
  cast keccak <text|0x_hex>       Compute Keccak-256 hash
  cast sig "<fn(types)>"          Compute 4-byte Solidity function selector
  cast 4byte <0x_selector>        Look up known 4-byte ABI signature
  cast checksum <0x_address>      Convert address to EIP-55 checksum
  cast to-wei <amount> [eth|gwei] Convert ETH or Gwei to Wei
  cast from-wei <wei>             Convert Wei to ETH & Gwei`
    };
  }

  const pickChainId = (chainArg?: string) => {
    if (chainArg) {
      const m = resolveEvmChainAlias(chainArg);
      if (m) return m.chainId;
    }
    return ctx.connectedWallet?.ecosystem === 'evm'
      ? ctx.connectedWallet.chainId || '0x1'
      : ctx.shellEnv.WALLET_CHAIN_ID || '0x1';
  };

  try {
    if (sub === 'chain-id' || sub === 'chain') {
      const cid = pickChainId(rest[0]);
      const meta = getEvmChainMeta(cid);
      return {
        handled: true,
        output: `${parseInt(meta.chainId, 16)} (${meta.chainId} · ${meta.name})`
      };
    }

    if (sub === 'block-number' || sub === 'bn') {
      const cid = pickChainId(rest[0]);
      const hex = await callEvmRpc<string>('eth_blockNumber', [], cid);
      return { handled: true, output: BigInt(hex).toString() };
    }

    if (sub === 'gas-price' || sub === 'gp') {
      const cid = pickChainId(rest[0]);
      const hex = await callEvmRpc<string>('eth_gasPrice', [], cid);
      const wei = BigInt(hex);
      return {
        handled: true,
        output: `${wei.toString()} wei (${formatBigIntUnits(wei, 9, 4)} gwei)`
      };
    }

    if (sub === 'balance' || sub === 'bal') {
      const target = resolveEvmTargetAddress(rest[0], ctx);
      if (!target) {
        return { handled: true, isError: true, output: 'Usage: cast balance <0x_address> [chain]' };
      }
      const cid = pickChainId(rest[1]);
      const bal = await fetchLiveNativeBalance('evm', target, undefined, cid);
      const meta = getEvmChainMeta(cid);
      return {
        handled: true,
        output: `${bal.formatted ?? '0.0000'} ${meta.symbol} (${bal.wei?.toString() ?? '0'} wei)`
      };
    }

    if (sub === 'nonce') {
      const target = resolveEvmTargetAddress(rest[0], ctx);
      if (!target) {
        return { handled: true, isError: true, output: 'Usage: cast nonce <0x_address> [chain]' };
      }
      const rep = await fetchEvmAddressInspection(target, pickChainId(rest[1]));
      return {
        handled: true,
        output: `${rep.confirmedNonce} (pending: ${rep.pendingNonce})`
      };
    }

    if (sub === 'code') {
      const target = resolveEvmTargetAddress(rest[0], ctx);
      if (!target) {
        return { handled: true, isError: true, output: 'Usage: cast code <0x_address> [chain]' };
      }
      const rep = await fetchEvmAddressInspection(target, pickChainId(rest[1]));
      return {
        handled: true,
        output: `${rep.accountType} · ${rep.codeSizeBytes} bytecode bytes on ${rep.chainName}`
      };
    }

    if (sub === 'call') {
      const to = (rest[0] || '').trim();
      const sigOrHex = (rest[1] || '').trim();
      if (!/^0x[0-9a-fA-F]{40}$/.test(to) || !sigOrHex) {
        return {
          handled: true,
          isError: true,
          output: 'Usage: cast call <contract_0x> <"fn(args)"|0x_calldata> [arg_address_or_uint]'
        };
      }
      let dataHex = sigOrHex;
      if (!sigOrHex.startsWith('0x')) {
        const selector = computeSoliditySelector(sigOrHex).selector;
        const encodedArgs = rest
          .slice(2)
          .filter((a) => !resolveEvmChainAlias(a))
          .map((arg) => {
            const a = arg.trim();
            if (/^0x[0-9a-fA-F]{40}$/.test(a)) {
              return a.slice(2).toLowerCase().padStart(64, '0');
            }
            if (/^\d+$/.test(a)) {
              return BigInt(a).toString(16).padStart(64, '0');
            }
            return a.replace(/^0x/, '').padStart(64, '0');
          })
          .join('');
        dataHex = `${selector}${encodedArgs}`;
      }
      const maybeChain = rest.slice(2).find((a) => Boolean(resolveEvmChainAlias(a)));
      const cid = pickChainId(maybeChain);
      const rawRes = await callEvmRpc<string>('eth_call', [{ to, data: dataHex }, 'latest'], cid);
      let decodedHint = '';
      if (/^0x[0-9a-fA-F]{64}$/.test(rawRes)) {
        const big = BigInt(rawRes);
        decodedHint = `\n# uint256 = ${big.toString()}`;
      }
      return { handled: true, output: `${rawRes}${decodedHint}` };
    }

    if (sub === 'tx') {
      return executeSingleAsyncWalletCommand(`wallet tx ${rest.join(' ')}`.trim(), ctx);
    }

    if (sub === 'block') {
      return executeSingleAsyncWalletCommand(`wallet block ${rest.join(' ')}`.trim(), ctx);
    }

    if (sub === 'keccak' || sub === 'keccak256') {
      return { handled: true, output: keccak256Hex(rest.join(' ')) };
    }

    if (sub === 'sig') {
      if (!rest.length) {
        return { handled: true, isError: true, output: 'Usage: cast sig "transfer(address,uint256)"' };
      }
      const r = computeSoliditySelector(rest.join(' '));
      return { handled: true, output: `${r.selector}  (${r.keccak})` };
    }

    if (sub === '4byte' || sub === '4byte-decode') {
      const raw = (rest[0] || '').trim().toLowerCase();
      if (!raw) {
        return { handled: true, isError: true, output: 'Usage: cast 4byte <0x_4byte_or_calldata>' };
      }
      if (raw.length > 10) {
        return executeSingleAsyncWalletCommand(`wallet decode ${raw}`, ctx);
      }
      const sel = raw.startsWith('0x') ? raw.slice(0, 10) : `0x${raw.slice(0, 8)}`;
      const match = KNOWN_4BYTE_SELECTORS[sel];
      return {
        handled: true,
        output: match
          ? `${sel} -> ${match}`
          : `${sel} -> Unknown 4-byte selector in local registry`
      };
    }

    if (sub === 'checksum' || sub === 'to-check-sum-address') {
      return executeCryptoResearchCommand(['checksum', ...rest], ctx);
    }

    if (sub === 'to-wei' || sub === 'tw') {
      const amt = rest[0] || '1';
      const unit = rest[1] || 'eth';
      const big = parseDecimalUnitsToBigInt(
        amt,
        unit.toLowerCase() === 'gwei' ? 9 : 18
      );
      if (big === null) {
        return { handled: true, isError: true, output: 'Usage: cast to-wei <amount> [eth|gwei]' };
      }
      return { handled: true, output: big.toString() };
    }

    if (sub === 'from-wei' || sub === 'fw') {
      const weiStr = (rest[0] || '').trim();
      if (!/^\d+$/.test(weiStr) && !/^0x[0-9a-fA-F]+$/.test(weiStr)) {
        return { handled: true, isError: true, output: 'Usage: cast from-wei <wei_dec_or_hex>' };
      }
      const wei = BigInt(weiStr);
      return {
        handled: true,
        output: `${formatBigIntUnits(wei, 18, 12)} ETH (${formatBigIntUnits(wei, 9, 4)} Gwei)`
      };
    }
  } catch (err) {
    return {
      handled: true,
      isError: true,
      output: `cast ${sub}: ${err instanceof Error ? err.message : 'Command failed.'}`
    };
  }

  return {
    handled: true,
    isError: true,
    output: `cast: unknown subcommand "${sub}". Run "cast --help" for usage.`
  };
}

export async function executeAsyncWalletCommand(
  rawCmd: string,
  ctx: WalletCliBridgeContext,
  syncFallback: (
    cmd: string,
    state: WalletBridgeFallbackState
  ) => WalletBridgeFallbackResult,
  initialState?: Partial<Pick<WalletBridgeFallbackState, 'cwd' | 'fs'>>
): Promise<WalletBridgeExecutionResult> {
  const trimmed = rawCmd.trim();
  const [leftSide, rightSide] = splitUnquotedPipe(trimmed);
  const segments = splitChainedSequence(leftSide);

  const outputs: string[] = [];
  let workingWallet: ConnectedWalletState | null = ctx.connectedWallet;
  let workingEnv: Record<string, string> = { ...ctx.shellEnv };
  let workingFs: VFileSystem | undefined = initialState?.fs;
  let workingCwd = initialState?.cwd || '/home/root';
  const workingPkgs = [...ctx.installedPackages];
  let fsMutated = false;
  let cwdMutated = false;
  let envMutated = false;
  let walletMutated = false;
  let cleared = false;
  let anyError = false;
  let pendingLaunchRepl: 'python' | 'js' | 'nano' | 'htop' | undefined;
  let pendingNanoTarget: string | undefined;
  let pendingImportModal: 'files' | 'paste' | 'url' | undefined;
  let pendingOpenFilePath: string | undefined;

  for (const item of segments) {
    if (item.precededByAnd && anyError) {
      break;
    }

    const segCtx: WalletCliBridgeContext = {
      ...ctx,
      connectedWallet: workingWallet,
      shellEnv: workingEnv,
      installedPackages: workingPkgs
    };

    let res: WalletBridgeExecutionResult;
    if (isSingleAsyncWalletOrWeb3Command(item.segment, workingEnv)) {
      res = await executeSingleAsyncWalletCommand(item.segment, segCtx);
      if (res.walletMutated) {
        workingWallet = res.updatedWallet ?? null;
        walletMutated = true;
      }
      if (res.envMutated && res.newEnv) {
        workingEnv = res.newEnv;
        envMutated = true;
      }
      if (!res.handled && workingFs) {
        const fb = syncFallback(item.segment, {
          cwd: workingCwd,
          fs: workingFs,
          env: workingEnv,
          installedPackages: workingPkgs
        });
        if (fb.newEnv) {
          workingEnv = fb.newEnv;
          envMutated = true;
        }
        if (fb.newFs) {
          workingFs = fb.newFs;
          fsMutated = true;
        }
        if (fb.newCwd) {
          workingCwd = fb.newCwd;
          cwdMutated = true;
        }
        if (fb.isClear) cleared = true;
        if (fb.launchRepl) {
          pendingLaunchRepl = fb.launchRepl;
          pendingNanoTarget = fb.nanoTarget;
        }
        if (fb.openImportModal) pendingImportModal = fb.openImportModal;
        if (fb.openFilePath) pendingOpenFilePath = fb.openFilePath;
        res = { handled: true, output: fb.output, isError: fb.isError };
      }
    } else if (workingFs) {
      const fb = syncFallback(item.segment, {
        cwd: workingCwd,
        fs: workingFs,
        env: workingEnv,
        installedPackages: workingPkgs
      });
      if (fb.newEnv) {
        workingEnv = fb.newEnv;
        envMutated = true;
      }
      if (fb.newFs) {
        workingFs = fb.newFs;
        fsMutated = true;
      }
      if (fb.newCwd) {
        workingCwd = fb.newCwd;
        cwdMutated = true;
      }
      if (fb.isClear) cleared = true;
      if (fb.launchRepl) {
        pendingLaunchRepl = fb.launchRepl;
        pendingNanoTarget = fb.nanoTarget;
      }
      if (fb.openImportModal) pendingImportModal = fb.openImportModal;
      if (fb.openFilePath) pendingOpenFilePath = fb.openFilePath;
      res = { handled: true, output: fb.output, isError: fb.isError };
    } else {
      res = { handled: true, output: '' };
    }

    if (!res.isError) {
      const segTrim = item.segment.trim();
      const addMatches = segTrim.match(/apk\s+add\s+([^&|;]+)/g);
      if (addMatches) {
        addMatches.forEach((m) => {
          m.trim()
            .split(/\s+/)
            .slice(2)
            .filter((p) => !p.startsWith('-'))
            .forEach((pkg) => {
              const expandedPkgs = BUNDLE_ALIASES[pkg.toLowerCase()] || [pkg];
              expandedPkgs.forEach((ep) => {
                if (!workingPkgs.includes(ep)) workingPkgs.push(ep);
              });
            });
        });
      }
      const delMatches = segTrim.match(/apk\s+del\s+([^&|;]+)/g);
      if (delMatches) {
        delMatches.forEach((m) => {
          m.trim()
            .split(/\s+/)
            .slice(2)
            .filter((p) => !p.startsWith('-'))
            .forEach((pkg) => {
              const idx = workingPkgs.indexOf(pkg);
              if (idx >= 0) workingPkgs.splice(idx, 1);
            });
        });
      }
    }

    if (res.output) outputs.push(res.output);
    anyError = Boolean(res.isError);
  }

  let finalOutput = outputs.join('\n');

  if (rightSide && !anyError) {
    const rightTokens = tokenizeSimple(rightSide);
    const tool = (rightTokens[0] || '').toLowerCase();
    if (tool === 'jq') {
      if (!workingPkgs.includes('jq')) {
        return {
          handled: true,
          output: 'sh: jq: not found (Try: apk add jq or apk add devops)',
          isError: true,
          newEnv: envMutated ? workingEnv : undefined,
          newFs: fsMutated ? workingFs : undefined,
          newCwd: cwdMutated ? workingCwd : undefined,
          updatedWallet: workingWallet,
          walletMutated
        };
      }
      try {
        const parsed = JSON.parse(finalOutput.trim());
        finalOutput = JSON.stringify(parsed, null, 2);
      } catch {
        // Keep raw output if trailing comment lines exist
      }
    } else if (tool === 'grep') {
      const term = (rightTokens[1] || '').toLowerCase();
      finalOutput = finalOutput
        .split('\n')
        .filter((l) => l.toLowerCase().includes(term))
        .join('\n');
    } else if (tool === 'strings') {
      finalOutput = (finalOutput.match(/[A-Za-z0-9_./\-]{4,}/g) || []).slice(0, 30).join('\n');
    }
  }

  return {
    handled: true,
    output: finalOutput,
    isError: anyError,
    isClear: cleared,
    newFs: fsMutated ? workingFs : undefined,
    newCwd: cwdMutated ? workingCwd : undefined,
    newEnv: envMutated ? workingEnv : undefined,
    launchRepl: pendingLaunchRepl,
    nanoTarget: pendingNanoTarget,
    openImportModal: pendingImportModal,
    openFilePath: pendingOpenFilePath,
    updatedWallet: workingWallet,
    walletMutated,
    envMutated
  };
}
