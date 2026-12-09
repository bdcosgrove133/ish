import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { VFileSystem, TerminalTheme } from './types';
import { getPersistedFS, savePersistedFS, resolveAbsolutePath } from './utils/fs';
import {
  readDataTransferFiles,
  importBatchIntoFs,
  ImportedFileSummary
} from './utils/fileImport';
import { copyDataToClipboard, readDataFromClipboard } from './utils/clipboard';
import { useLiveSystemMetrics } from './utils/systemMetrics';
import { DEFAULT_SNIPPETS_PATH, ensureUserSnippetsFile } from './utils/snippets';
import { ensureZshrcFile } from './utils/zshrc';
import { TERMINAL_THEMES } from './components/Dashboard';
import Terminal from './components/Terminal';
import FileExplorer from './components/FileExplorer';
import FileImportModal from './components/FileImportModal';
import ConnectWalletModal from './components/ConnectWalletModal';
import Dashboard from './components/Dashboard';
import FooterSystemMonitor from './components/FooterSystemMonitor';
import {
  ConnectedWalletState,
  DiscoveredWalletProvider,
  Eip1193Provider,
  Erc20TokenBalanceInfo,
  EvmSweepEstimate,
  callEvmRpc,
  clearPersistedWalletConnection,
  connectWalletProvider,
  createWatchOnlyWalletState,
  discoverInjectedWallets,
  estimateNativeEvmTransferSweep,
  fetchErc20TokenInfo,
  fetchLiveNativeBalance,
  findAuthorizedEvmProviderQuietly,
  getEvmChainMeta,
  isMetaMaskProvider,
  loadPersistedWalletConnection,
  pickFundedEvmChain,
  requestEvmAccountsSelection,
  savePersistedWalletConnection,
  scanAuthorizedEvmAccountsBalances,
  scanChainTokenBalances,
  scanEvmChainBalances,
  sendErc20TokenTransfer,
  sendNativeEvmTransfer,
  shortenWalletAddress,
  signMessageWithConnectedWallet,
  switchEvmWalletChain
} from './utils/walletConnector';
import { emitTerminalValidationFeedback } from './utils/walletValidator';
import { 
  Terminal as TermIcon, 
  Folder, 
  Info, 
  X, 
  FileText, 
  Save, 
  BookOpen, 
  Github, 
  HelpCircle,
  Code,
  Trash2,
  Zap,
  Shield,
  Layers,
  ChevronRight,
  ShieldAlert,
  Maximize2,
  Minimize2,
  Copy,
  Clipboard,
  Check,
  Columns2,
  Monitor,
  Upload,
  CheckCircle2,
  Edit3,
  Wallet,
  Send
} from 'lucide-react';

export default function App() {
  const [cwd, setCwd] = useState<string>(() => {
    try {
      return localStorage.getItem('ish_web_cwd') || '/home/root';
    } catch {
      return '/home/root';
    }
  });
  const [fs, setFs] = useState<VFileSystem>({});
  const [installedPackages, setInstalledPackages] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('ish_web_packages');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return ['curl'];
  });
  const [theme, setTheme] = useState<TerminalTheme>(TERMINAL_THEMES[0]);
  const [fontSize, setFontSize] = useState(15);
  const systemMetrics = useLiveSystemMetrics(installedPackages.length, Object.keys(fs).length);

  useEffect(() => {
    try {
      localStorage.setItem('ish_web_packages', JSON.stringify(installedPackages));
    } catch {}
  }, [installedPackages]);

  useEffect(() => {
    try {
      localStorage.setItem('ish_web_cwd', cwd);
    } catch {}
  }, [cwd]);
  
  // Primary top-level navigation tabs: 'workflows' | 'bundles' | 'explorer' | 'roots' | 'metrics' | 'settings'
  const [activeTab, setActiveTab] = useState<'workflows' | 'bundles' | 'explorer' | 'roots' | 'metrics' | 'settings'>('workflows');

  // Responsive Screen Layout Mode & Desktop Resizable Split Width
  const [layoutMode, setLayoutMode] = useState<'split' | 'terminal' | 'tools'>('split');
  const [rightPaneWidth, setRightPaneWidth] = useState<number>(380);
  const [isResizing, setIsResizing] = useState(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  
  // Visual GUI Editor state & Copy/Paste transfer feedback
  const [editorFile, setEditorFile] = useState<string | null>(null);
  const [editorPath, setEditorPath] = useState<string | null>(null);
  const [editorContent, setEditorContent] = useState('');
  const [editorStatus, setEditorStatus] = useState<string | null>(null);
  const [editorCopied, setEditorCopied] = useState(false);
  const editorTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Quick File Import Hub & Global Drag-and-Drop states
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importModalTab, setImportModalTab] = useState<'files' | 'paste' | 'url'>('files');
  const [globalDragActive, setGlobalDragActive] = useState(false);
  const [globalImportBanner, setGlobalImportBanner] = useState<{
    destDir: string;
    imported: ImportedFileSummary[];
    errorNotice?: string;
  } | null>(null);
  const globalDragDepthRef = useRef(0);
  const latestFsRef = useRef<VFileSystem>(fs);
  latestFsRef.current = fs;

  // Modal dialog states
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isRootMenuOpen, setIsRootMenuOpen] = useState(false);
  const [isConfirmFormatOpen, setIsConfirmFormatOpen] = useState(false);

  // Real Wallet Connection & Seed Vault states
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [walletModalTab, setWalletModalTab] = useState<'connect' | 'transfer' | 'seeds'>('connect');
  const [walletTransferDestPrefill, setWalletTransferDestPrefill] = useState<string | undefined>(undefined);
  const [discoveredProviders, setDiscoveredProviders] = useState<DiscoveredWalletProvider[]>([]);
  const [discoveringWallets, setDiscoveringWallets] = useState(false);
  const [connectedWallet, setConnectedWallet] = useState<ConnectedWalletState | null>(null);
  const connectedWalletRef = useRef<ConnectedWalletState | null>(null);
  connectedWalletRef.current = connectedWallet;
  const [connectingProviderId, setConnectingProviderId] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [signingWallet, setSigningWallet] = useState(false);
  const activeRawProviderRef = useRef<unknown>(null);

  const updateConnectedWalletState = React.useCallback(
    (
      updater:
        | ConnectedWalletState
        | null
        | ((prev: ConnectedWalletState | null) => ConnectedWalletState | null)
    ): ConnectedWalletState | null => {
      const next =
        typeof updater === 'function' ? updater(connectedWalletRef.current) : updater;
      connectedWalletRef.current = next;
      setConnectedWallet(next);
      if (next) {
        savePersistedWalletConnection(next);
      } else {
        clearPersistedWalletConnection();
      }
      return next;
    },
    []
  );

  const openWalletModal = (tab: 'connect' | 'transfer' | 'seeds' = 'connect', destAddress?: string) => {
    setWalletTransferDestPrefill(destAddress);
    setWalletModalTab(tab);
    setIsWalletModalOpen(true);
  };

  // Track responsive breakpoint accurately for inline desktop pane width (WebKit fallback safe)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const updateMatch = () => setIsDesktop(mq.matches);
    updateMatch();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', updateMatch);
      return () => mq.removeEventListener('change', updateMatch);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(updateMatch);
      return () => mq.removeListener(updateMatch);
    }
  }, []);

  // Desktop draggable pane splitter logic
  useEffect(() => {
    if (!isResizing) return;
    const handlePointerMove = (e: MouseEvent) => {
      const targetWidth = window.innerWidth - e.clientX - 16;
      const clamped = Math.max(300, Math.min(760, targetWidth));
      setRightPaneWidth(clamped);
    };
    const handlePointerUp = () => setIsResizing(false);

    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerUp);
    return () => {
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseup', handlePointerUp);
    };
  }, [isResizing]);

  // Load initial VFS on mount and ensure default ~/.ish_snippets and ~/.zshrc files exist
  useEffect(() => {
    const loadedFs = getPersistedFS();
    const ensuredSnippets = ensureUserSnippetsFile(loadedFs);
    const ensuredZshrc = ensureZshrcFile(ensuredSnippets.fs);
    const hydratedFs = ensuredZshrc.fs;
    latestFsRef.current = hydratedFs;
    setFs(hydratedFs);
    setCwd((prevCwd) =>
      hydratedFs[prevCwd] && hydratedFs[prevCwd].type === 'dir'
        ? prevCwd
        : hydratedFs['/home/root']
        ? '/home/root'
        : '/'
    );
  }, []);

  // Listen for open root menu, open import hub, and open-file-in-editor custom events
  useEffect(() => {
    const handleOpenRootMenu = () => setIsRootMenuOpen(true);
    const handleOpenImportModal = (e: Event) => {
      const custom = e as CustomEvent<'files' | 'paste' | 'url' | undefined>;
      const tab = custom.detail;
      setImportModalTab(tab === 'paste' || tab === 'url' ? tab : 'files');
      setIsImportModalOpen(true);
    };
    const handleOpenFileByPath = (e: Event) => {
      const custom = e as CustomEvent<string>;
      const targetPath = custom.detail;
      if (!targetPath) return;
      const currentFs = latestFsRef.current;
      const ensured =
        targetPath === DEFAULT_SNIPPETS_PATH && !currentFs[DEFAULT_SNIPPETS_PATH]
          ? ensureUserSnippetsFile(currentFs, true)
          : { fs: currentFs, changed: false };
      if (ensured.changed) {
        latestFsRef.current = ensured.fs;
        setFs(ensured.fs);
      }
      const node = ensured.fs[targetPath];
      if (node && node.type === 'file') {
        setEditorFile(node.name);
        setEditorPath(node.path);
        setEditorContent(node.content || '');
        setActiveTab('explorer');
        setLayoutMode(prev => (prev === 'terminal' ? 'split' : prev));
      }
    };
    const handleTerminalFeedbackVisibility = () => {
      setLayoutMode(prev => (prev === 'tools' ? 'split' : prev));
    };
    const handleOpenWalletModalEvent = (e: Event) => {
      try {
        const custom = e as CustomEvent<{ tab?: string; destAddress?: string } | undefined>;
        const rawTab = custom.detail?.tab;
        const tab: 'connect' | 'transfer' | 'seeds' =
          rawTab === 'transfer' || rawTab === 'seeds' ? rawTab : 'connect';
        const destAddress =
          typeof custom.detail?.destAddress === 'string' && custom.detail.destAddress.trim()
            ? custom.detail.destAddress.trim()
            : undefined;
        setWalletTransferDestPrefill(destAddress);
        setWalletModalTab(tab);
        setIsWalletModalOpen(true);
      } catch {
        setWalletTransferDestPrefill(undefined);
        setWalletModalTab('connect');
        setIsWalletModalOpen(true);
      }
    };
    window.addEventListener('ish:open-root-menu', handleOpenRootMenu);
    window.addEventListener('ish:open-import-modal', handleOpenImportModal);
    window.addEventListener('ish:open-file-in-editor', handleOpenFileByPath);
    window.addEventListener('ish:terminal-feedback', handleTerminalFeedbackVisibility);
    window.addEventListener('ish:open-wallet-modal', handleOpenWalletModalEvent);
    return () => {
      window.removeEventListener('ish:open-root-menu', handleOpenRootMenu);
      window.removeEventListener('ish:open-import-modal', handleOpenImportModal);
      window.removeEventListener('ish:open-file-in-editor', handleOpenFileByPath);
      window.removeEventListener('ish:terminal-feedback', handleTerminalFeedbackVisibility);
      window.removeEventListener('ish:open-wallet-modal', handleOpenWalletModalEvent);
    };
  }, []);

  const refreshWalletDiscovery = React.useCallback(async () => {
    setDiscoveringWallets(true);
    try {
      const providers = await discoverInjectedWallets();
      setDiscoveredProviders(providers);
    } finally {
      setDiscoveringWallets(false);
    }
  }, []);

  const hydrateWalletBalance = React.useCallback(
    async (
      target: ConnectedWalletState,
      rawProv?: unknown,
      autoSwitchFundedWatchChain = false
    ): Promise<ConnectedWalletState | null> => {
      const evmProv =
        target.ecosystem === 'evm' && !target.isWatchOnly
          ? (rawProv as Eip1193Provider | undefined)
          : undefined;

      if (target.ecosystem !== 'evm') {
        const res = await fetchLiveNativeBalance(
          target.ecosystem,
          target.address,
          undefined,
          target.chainId
        );
        return updateConnectedWalletState((prev) => {
          if (!prev || prev.address.toLowerCase() !== target.address.toLowerCase()) return prev;
          return {
            ...prev,
            balanceFormatted: res.formatted ?? prev.balanceFormatted,
            balanceLoading: false,
            balanceError: res.error
          };
        });
      }

      const [res, chainBalances, accountBalances] = await Promise.all([
        fetchLiveNativeBalance('evm', target.address, evmProv, target.chainId),
        scanEvmChainBalances(target.address, evmProv, target.chainId),
        target.accounts && target.accounts.length > 1
          ? scanAuthorizedEvmAccountsBalances(target.accounts, target.chainId || '0x1', evmProv)
          : Promise.resolve(undefined)
      ]);

      let chosenChainId = target.chainId || '0x1';
      let chosenChainLabel = target.chainLabel;
      let chosenSymbol = target.nativeSymbol;
      let chosenFormatted = res.formatted;

      // If Watch-Only address defaults to Ethereum Mainnet (0x1) with 0 balance,
      // auto-select the highest-balance funded EVM network so funds don't show as 0.0000.
      if (
        autoSwitchFundedWatchChain &&
        target.isWatchOnly &&
        (!res.wei || res.wei === 0n)
      ) {
        const funded = pickFundedEvmChain(chainBalances);
        if (funded) {
          const meta = getEvmChainMeta(funded.chainId);
          chosenChainId = meta.chainId;
          chosenChainLabel = meta.name;
          chosenSymbol = meta.symbol;
          chosenFormatted = funded.balanceFormatted;
        }
      }

      return updateConnectedWalletState((prev) => {
        if (!prev || prev.address.toLowerCase() !== target.address.toLowerCase()) return prev;
        return {
          ...prev,
          chainId: chosenChainId,
          chainLabel: chosenChainLabel,
          nativeSymbol: chosenSymbol,
          balanceFormatted: chosenFormatted ?? prev.balanceFormatted,
          balanceLoading: false,
          balanceError: res.error,
          chainBalances: chainBalances.length > 0 ? chainBalances : prev.chainBalances,
          accountBalances: accountBalances ?? prev.accountBalances
        };
      });
    },
    [updateConnectedWalletState]
  );

  // Restore saved Watch-Only wallet or silently re-attach already authorized MetaMask session on mount
  useEffect(() => {
    let cancelled = false;
    const saved = loadPersistedWalletConnection();
    void (async () => {
      if (saved && saved.ecosystem === 'evm' && !saved.isWatchOnly) {
        const silentMatch = await findAuthorizedEvmProviderQuietly(saved.address);
        if (cancelled) return;
        if (silentMatch) {
          activeRawProviderRef.current = silentMatch.rawProvider;
          updateConnectedWalletState(silentMatch.wallet);
          void hydrateWalletBalance(silentMatch.wallet, silentMatch.rawProvider);
          return;
        }
      } else if (!saved) {
        const silentMatch = await findAuthorizedEvmProviderQuietly();
        if (cancelled) return;
        if (silentMatch) {
          activeRawProviderRef.current = silentMatch.rawProvider;
          updateConnectedWalletState(silentMatch.wallet);
          void hydrateWalletBalance(silentMatch.wallet, silentMatch.rawProvider);
          return;
        }
      }

      if (saved && !cancelled) {
        const meta = saved.ecosystem === 'evm' ? getEvmChainMeta(saved.chainId) : null;
        const restored: ConnectedWalletState = {
          ecosystem: saved.ecosystem,
          providerId: saved.providerId,
          providerName: saved.isWatchOnly
            ? saved.providerName
            : `${saved.providerName} (Watch)`,
          address: saved.address,
          accounts: [saved.address],
          chainId: meta ? meta.chainId : saved.chainId,
          chainLabel: meta ? meta.name : saved.chainLabel,
          nativeSymbol: meta ? meta.symbol : saved.nativeSymbol,
          balanceFormatted: null,
          balanceLoading: true,
          connectedAt: saved.connectedAt,
          isWatchOnly: true
        };
        activeRawProviderRef.current = null;
        updateConnectedWalletState(restored);
        void hydrateWalletBalance(restored, undefined, !saved.chainId || saved.chainId === '0x1');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hydrateWalletBalance, updateConnectedWalletState]);

  // Subscribe to real EIP-1193 / Solana wallet events while connected
  useEffect(() => {
    if (!connectedWallet || connectedWallet.isWatchOnly) return;
    const rawProv = activeRawProviderRef.current as {
      on?: (ev: string, fn: (...args: unknown[]) => void) => void;
      removeListener?: (ev: string, fn: (...args: unknown[]) => void) => void;
      off?: (ev: string, fn: (...args: unknown[]) => void) => void;
    } | null;
    if (!rawProv?.on) return;

    if (connectedWallet.ecosystem === 'evm') {
      const onAccountsChanged = (accountsArg: unknown) => {
        const accounts = Array.isArray(accountsArg)
          ? (accountsArg as string[]).filter(Boolean)
          : [];
        if (accounts.length === 0) {
          activeRawProviderRef.current = null;
          updateConnectedWalletState(null);
          return;
        }
        const nextAddr = accounts[0];
        const next = updateConnectedWalletState((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            address: nextAddr,
            accounts,
            balanceLoading: true,
            lastSignature: undefined
          };
        });
        if (next) {
          void hydrateWalletBalance(next, activeRawProviderRef.current);
        }
      };

      const onChainChanged = (chainArg: unknown) => {
        const chainHex = typeof chainArg === 'string' ? chainArg : '0x1';
        const meta = getEvmChainMeta(chainHex);
        const next = updateConnectedWalletState((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            chainId: meta.chainId,
            chainLabel: meta.name,
            nativeSymbol: meta.symbol,
            balanceLoading: true
          };
        });
        if (next) {
          void hydrateWalletBalance(next, activeRawProviderRef.current);
        }
      };

      const onDisconnect = () => {
        activeRawProviderRef.current = null;
        updateConnectedWalletState(null);
      };

      try {
        rawProv.on('accountsChanged', onAccountsChanged);
        rawProv.on('chainChanged', onChainChanged);
        rawProv.on('disconnect', onDisconnect);
      } catch {}

      return () => {
        try {
          rawProv.removeListener?.('accountsChanged', onAccountsChanged);
          rawProv.removeListener?.('chainChanged', onChainChanged);
          rawProv.removeListener?.('disconnect', onDisconnect);
        } catch {}
      };
    }

    if (connectedWallet.ecosystem === 'solana') {
      const onSolDisconnect = () => {
        activeRawProviderRef.current = null;
        updateConnectedWalletState(null);
      };
      const onAccountChanged = (pkArg: unknown) => {
        const pk = pkArg as { toBase58?: () => string; toString?: () => string } | null;
        const nextAddr = pk?.toBase58?.() || pk?.toString?.() || '';
        if (!nextAddr) {
          onSolDisconnect();
          return;
        }
        const next = updateConnectedWalletState((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            address: nextAddr,
            balanceLoading: true,
            lastSignature: undefined
          };
        });
        if (next) {
          void hydrateWalletBalance(next);
        }
      };

      try {
        rawProv.on('disconnect', onSolDisconnect);
        rawProv.on('accountChanged', onAccountChanged);
      } catch {}
      return () => {
        try {
          const detach = rawProv.removeListener || rawProv.off;
          detach?.call(rawProv, 'disconnect', onSolDisconnect);
          detach?.call(rawProv, 'accountChanged', onAccountChanged);
        } catch {}
      };
    }
  }, [
    connectedWallet?.providerId,
    connectedWallet?.ecosystem,
    connectedWallet?.isWatchOnly,
    hydrateWalletBalance,
    updateConnectedWalletState
  ]);

  const handleConnectWalletProvider = async (provider: DiscoveredWalletProvider) => {
    setWalletError(null);
    setConnectingProviderId(provider.id);
    try {
      const { wallet, rawProvider } = await connectWalletProvider(provider);
      activeRawProviderRef.current = rawProvider;
      updateConnectedWalletState(wallet);
      emitTerminalValidationFeedback(
        `wallet connect --provider "${wallet.providerName}"`,
        `[CONNECTED] ${wallet.providerName} (${wallet.chainLabel})\n            Address: ${wallet.address}`,
        false
      );
      if (wallet.balanceLoading) {
        await hydrateWalletBalance(wallet, rawProvider);
      }
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Wallet authorization rejected.');
    } finally {
      setConnectingProviderId(null);
    }
  };

  const handleConnectWatchOnlyWallet = async (address: string, labelOverride?: string) => {
    setWalletError(null);
    const created = createWatchOnlyWalletState(address, labelOverride);
    if (created.error || !created.wallet) {
      setWalletError(created.error || 'Invalid wallet address.');
      return;
    }
    activeRawProviderRef.current = null;
    updateConnectedWalletState(created.wallet);
    const hydrated = await hydrateWalletBalance(created.wallet, undefined, true);
    const finalWallet = hydrated || created.wallet;
    const balLine =
      finalWallet.balanceFormatted !== null
        ? `\n             Balance: ${finalWallet.balanceFormatted} ${finalWallet.nativeSymbol}`
        : '';
    emitTerminalValidationFeedback(
      `wallet watch "${finalWallet.address}"`,
      `[WATCH-ONLY] ${finalWallet.chainLabel}\n             Address: ${finalWallet.address}${balLine}`,
      false
    );
  };

  const handleSelectConnectedAccount = async (account: string) => {
    const active = connectedWalletRef.current;
    if (!active || !account || account === active.address) return;
    const updated: ConnectedWalletState = {
      ...active,
      address: account,
      balanceLoading: true,
      balanceError: undefined,
      lastSignature: undefined
    };
    updateConnectedWalletState(updated);
    await hydrateWalletBalance(updated, activeRawProviderRef.current);
  };

  const handleRequestMetaMaskAccounts = async () => {
    const active = connectedWalletRef.current;
    if (!active || active.isWatchOnly || active.ecosystem !== 'evm') {
      return;
    }
    setWalletError(null);
    try {
      const accounts = await requestEvmAccountsSelection(activeRawProviderRef.current);
      if (accounts.length === 0) return;
      const nextPrimary = accounts[0];
      const updated: ConnectedWalletState = {
        ...active,
        address: nextPrimary,
        accounts,
        balanceLoading: true,
        lastSignature: undefined
      };
      updateConnectedWalletState(updated);
      await hydrateWalletBalance(updated, activeRawProviderRef.current);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Account selection canceled.');
    }
  };

  const handleEstimateEvmSweep = React.useCallback(async (toAddress: string): Promise<EvmSweepEstimate> => {
    const active = connectedWalletRef.current;
    if (!active || active.ecosystem !== 'evm') {
      throw new Error('Connect an EVM wallet first to estimate transfer gas.');
    }
    return estimateNativeEvmTransferSweep(
      active.address,
      toAddress,
      active.chainId || '0x1',
      active.isWatchOnly ? undefined : activeRawProviderRef.current
    );
  }, []);

  const handleRefreshConnectedBalance = React.useCallback(async () => {
    const active = connectedWalletRef.current;
    if (!active) return;
    updateConnectedWalletState((prev) =>
      prev ? { ...prev, balanceLoading: true, balanceError: undefined } : null
    );
    await hydrateWalletBalance(active, activeRawProviderRef.current);
  }, [hydrateWalletBalance, updateConnectedWalletState]);

  const handleSendNativeTransfer = async (params: {
    to: string;
    amountStr?: string;
    useMaxSweep?: boolean;
  }) => {
    const active = connectedWalletRef.current;
    if (!active || active.ecosystem !== 'evm') {
      throw new Error('Connect MetaMask or an EVM wallet first.');
    }
    const res = await sendNativeEvmTransfer({
      rawProvider: activeRawProviderRef.current,
      from: active.address,
      to: params.to,
      chainId: active.chainId,
      amountStr: params.amountStr,
      useMaxSweep: params.useMaxSweep
    });
    emitTerminalValidationFeedback(
      `wallet transfer --to "${params.to.trim()}" --amount "${res.amountFormatted} ${res.symbol}"`,
      [
        `[TX SENT] ${active.providerName} (${active.chainLabel})`,
        `          From   : ${active.address}`,
        `          To     : ${params.to.trim()}`,
        `          Amount : ${res.amountFormatted} ${res.symbol}`,
        `          TxHash : ${res.txHash}`,
        `          Explorer: ${res.explorerTxUrl}`
      ].join('\n'),
      false
    );
    void handleRefreshConnectedBalance();
    return res;
  };

  const handleFetchErc20TokenInfo = async (
    tokenAddress: string,
    fallbackMeta?: { symbol?: string; decimals?: number }
  ): Promise<Erc20TokenBalanceInfo> => {
    const active = connectedWalletRef.current;
    if (!active || active.ecosystem !== 'evm') {
      throw new Error('Connect or watch an EVM address to inspect ERC-20 tokens.');
    }
    return fetchErc20TokenInfo(
      active.chainId || '0x1',
      tokenAddress,
      active.address,
      active.isWatchOnly ? undefined : activeRawProviderRef.current,
      fallbackMeta
    );
  };

  const handleScanChainTokens = React.useCallback(async (): Promise<Erc20TokenBalanceInfo[]> => {
    const active = connectedWalletRef.current;
    if (!active || active.ecosystem !== 'evm') return [];
    return scanChainTokenBalances(
      active.chainId || '0x1',
      active.address,
      active.isWatchOnly ? undefined : activeRawProviderRef.current
    );
  }, []);

  const handleSendTokenTransfer = async (params: {
    to: string;
    tokenAddress: string;
    amountRaw: bigint;
    symbol: string;
    amountFormatted: string;
  }) => {
    const active = connectedWalletRef.current;
    if (!active || active.ecosystem !== 'evm') {
      throw new Error('Connect MetaMask or an EVM wallet first.');
    }
    const res = await sendErc20TokenTransfer({
      rawProvider: activeRawProviderRef.current,
      from: active.address,
      to: params.to,
      tokenAddress: params.tokenAddress,
      amountRaw: params.amountRaw,
      chainId: active.chainId
    });
    emitTerminalValidationFeedback(
      `wallet sweep-token --token "${params.symbol}" --to "${params.to.trim()}"`,
      [
        `[TOKEN TX SENT] ${active.providerName} (${active.chainLabel})`,
        `                Token  : ${params.amountFormatted} ${params.symbol} (${params.tokenAddress})`,
        `                To     : ${params.to.trim()}`,
        `                TxHash : ${res.txHash}`,
        `                Explorer: ${res.explorerTxUrl}`
      ].join('\n'),
      false
    );
    return res;
  };

  const handleDisconnectWallet = React.useCallback(() => {
    activeRawProviderRef.current = null;
    setWalletError(null);
    updateConnectedWalletState(null);
  }, [updateConnectedWalletState]);

  const handleSwitchEvmNetwork = async (chainId: string) => {
    const active = connectedWalletRef.current;
    if (!active) return;
    setWalletError(null);
    try {
      if (!active.isWatchOnly && activeRawProviderRef.current) {
        await switchEvmWalletChain(activeRawProviderRef.current, chainId);
      }
      const meta = getEvmChainMeta(chainId);
      const nextWallet: ConnectedWalletState = {
        ...active,
        chainId: meta.chainId,
        chainLabel: meta.name,
        nativeSymbol: meta.symbol,
        balanceLoading: true
      };
      updateConnectedWalletState(nextWallet);
      await hydrateWalletBalance(nextWallet, activeRawProviderRef.current);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Failed to switch network.');
    }
  };

  const handleSignWalletMessage = async (message: string) => {
    const active = connectedWalletRef.current;
    if (!active) return;
    setWalletError(null);
    setSigningWallet(true);
    try {
      const signature = await signMessageWithConnectedWallet(
        active,
        activeRawProviderRef.current,
        message
      );
      updateConnectedWalletState((prev) =>
        prev ? { ...prev, lastSignature: { message, signature } } : null
      );
      emitTerminalValidationFeedback(
        `wallet sign "${message}"`,
        `[SIGNED] ${active.providerName} (${active.address})\n         Signature: ${signature}`,
        false
      );
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Message signing declined.');
    } finally {
      setSigningWallet(false);
    }
  };

  const handleLogWalletToTerminal = () => {
    const active = connectedWalletRef.current;
    if (!active) return;
    const bal =
      active.balanceFormatted !== null
        ? `${active.balanceFormatted} ${active.nativeSymbol}`
        : 'unavailable';
    emitTerminalValidationFeedback(
      'wallet status',
      [
        `Provider : ${active.providerName}${active.isWatchOnly ? ' (Read-only)' : ''}`,
        `Network  : ${active.chainLabel}`,
        `Address  : ${active.address}`,
        `Balance  : ${bal}`
      ].join('\n'),
      false
    );
  };

  const handleUseConnectedWalletInWorkflows = (address: string) => {
    openToolsTab('workflows');
    window.dispatchEvent(new CustomEvent('ish:use-wallet-in-workflows', { detail: address }));
  };

  // Async Terminal CLI bridge handlers (always read live connectedWalletRef.current)
  const handleConnectMetaMaskFromCli = async (): Promise<ConnectedWalletState | null> => {
    setWalletError(null);
    const providers = await discoverInjectedWallets();
    setDiscoveredProviders(providers);
    const preferred =
      providers.find((p) => isMetaMaskProvider(p)) ||
      providers.find((p) => p.ecosystem === 'evm');
    if (!preferred) {
      openWalletModal('connect');
      return null;
    }
    setConnectingProviderId(preferred.id);
    try {
      const { wallet, rawProvider } = await connectWalletProvider(preferred);
      activeRawProviderRef.current = rawProvider;
      updateConnectedWalletState(wallet);
      const hydrated = await hydrateWalletBalance(wallet, rawProvider);
      return hydrated || wallet;
    } finally {
      setConnectingProviderId(null);
    }
  };

  const handleConnectWatchOnlyFromCli = async (
    address: string,
    labelOverride?: string
  ): Promise<ConnectedWalletState | null> => {
    setWalletError(null);
    const created = createWatchOnlyWalletState(address, labelOverride);
    if (created.error || !created.wallet) {
      throw new Error(created.error || 'Invalid wallet address.');
    }
    activeRawProviderRef.current = null;
    updateConnectedWalletState(created.wallet);
    const hydrated = await hydrateWalletBalance(created.wallet, undefined, true);
    return hydrated || created.wallet;
  };

  const handleSwitchWalletChainFromCli = async (
    chainId: string
  ): Promise<ConnectedWalletState | null> => {
    const active = connectedWalletRef.current;
    if (!active) return null;
    setWalletError(null);
    if (!active.isWatchOnly && activeRawProviderRef.current) {
      await switchEvmWalletChain(activeRawProviderRef.current, chainId);
    }
    const meta = getEvmChainMeta(chainId);
    const evmProv =
      !active.isWatchOnly && activeRawProviderRef.current
        ? (activeRawProviderRef.current as Eip1193Provider | undefined)
        : undefined;
    const balRes = await fetchLiveNativeBalance('evm', active.address, evmProv, meta.chainId);
    const nextWallet: ConnectedWalletState = {
      ...active,
      chainId: meta.chainId,
      chainLabel: meta.name,
      nativeSymbol: meta.symbol,
      balanceFormatted: balRes.formatted,
      balanceLoading: false,
      balanceError: balRes.error
    };
    updateConnectedWalletState(nextWallet);
    return nextWallet;
  };

  const handleRequestWalletAccountsFromCli = async (): Promise<string[]> => {
    const active = connectedWalletRef.current;
    if (!active || active.isWatchOnly || active.ecosystem !== 'evm') {
      throw new Error('Live MetaMask / EVM connection required to switch accounts.');
    }
    const accounts = await requestEvmAccountsSelection(activeRawProviderRef.current);
    if (accounts.length === 0) return [];
    const updated: ConnectedWalletState = {
      ...active,
      address: accounts[0],
      accounts,
      balanceLoading: true,
      lastSignature: undefined
    };
    updateConnectedWalletState(updated);
    void hydrateWalletBalance(updated, activeRawProviderRef.current);
    return accounts;
  };

  const handleSignWalletMessageFromCli = async (message: string): Promise<string> => {
    const active = connectedWalletRef.current;
    if (!active) {
      throw new Error('Connect MetaMask or a browser wallet first.');
    }
    setSigningWallet(true);
    try {
      const signature = await signMessageWithConnectedWallet(
        active,
        activeRawProviderRef.current,
        message
      );
      updateConnectedWalletState((prev) =>
        prev ? { ...prev, lastSignature: { message, signature } } : null
      );
      return signature;
    } finally {
      setSigningWallet(false);
    }
  };

  const handleSendWalletTransferFromCli = async (params: {
    to: string;
    amountStr?: string;
    useMaxSweep?: boolean;
  }) => {
    const active = connectedWalletRef.current;
    if (!active || active.ecosystem !== 'evm') {
      throw new Error('Connect MetaMask or an EVM wallet first.');
    }
    const res = await sendNativeEvmTransfer({
      rawProvider: activeRawProviderRef.current,
      from: active.address,
      to: params.to,
      chainId: active.chainId,
      amountStr: params.amountStr,
      useMaxSweep: params.useMaxSweep
    });
    void handleRefreshConnectedBalance();
    return res;
  };

  const handleCallWalletRpcFromCli = async (method: string, params: unknown[]) => {
    const active = connectedWalletRef.current;
    const chainId = active?.ecosystem === 'evm' ? active.chainId || '0x1' : '0x1';
    const evmProv =
      active?.ecosystem === 'evm' && !active.isWatchOnly
        ? (activeRawProviderRef.current as Eip1193Provider | undefined)
        : undefined;
    return await callEvmRpc(method, params, chainId, evmProv);
  };

  const handleRefreshWalletBalanceFromCli = async (): Promise<string | null> => {
    const active = connectedWalletRef.current;
    if (!active) return null;
    const evmProv =
      active.ecosystem === 'evm' && !active.isWatchOnly
        ? (activeRawProviderRef.current as Eip1193Provider | undefined)
        : undefined;
    const res = await fetchLiveNativeBalance(
      active.ecosystem,
      active.address,
      evmProv,
      active.chainId
    );
    updateConnectedWalletState((prev) =>
      prev
        ? {
            ...prev,
            balanceFormatted: res.formatted ?? prev.balanceFormatted,
            balanceLoading: false,
            balanceError: res.error
          }
        : null
    );
    return res.formatted;
  };

  // Programmatic Terminal buffer clear signal (clears without typing 'clear')
  const [clearBufferSignal, setClearBufferSignal] = useState(0);
  const [justCleared, setJustCleared] = useState(false);

  const handleClearTerminalBuffer = () => {
    setClearBufferSignal(prev => prev + 1);
    window.dispatchEvent(new CustomEvent('ish:clear-terminal-buffer'));
    setJustCleared(true);
    setTimeout(() => setJustCleared(false), 1200);
  };

  // Direct, reliable custom event dispatch to Terminal (ensures output screen is visible)
  const handleExecuteCommand = (cmdStr: string) => {
    if (layoutMode === 'tools') {
      setLayoutMode('split');
    }
    window.dispatchEvent(new CustomEvent('ish:execute-command', { detail: cmdStr }));
  };

  const openToolsTab = (tab: 'workflows' | 'bundles' | 'explorer' | 'roots' | 'metrics' | 'settings') => {
    setActiveTab(tab);
    if (layoutMode === 'terminal') {
      setLayoutMode('split');
    }
  };

  const showEditorMessage = (msg: string) => {
    setEditorStatus(msg);
    setTimeout(() => setEditorStatus(prev => (prev === msg ? null : prev)), 2500);
  };

  const handleOpenFileInEditor = (filename: string, content: string, fullPath?: string) => {
    setEditorFile(filename);
    setEditorPath(fullPath || null);
    setEditorContent(content);
    setActiveTab('explorer');
    if (layoutMode === 'terminal') {
      setLayoutMode('split');
    }
  };

  const handleTransferToFile = (content: string, suggestedFilename = 'transferred_output.txt') => {
    setEditorFile(suggestedFilename);
    setEditorPath(null);
    setEditorContent(content);
    setActiveTab('explorer');
    if (layoutMode === 'terminal') {
      setLayoutMode('split');
    }
    showEditorMessage(`Loaded ${content.length} chars into editor`);
  };

  const openImportModal = (tab: 'files' | 'paste' | 'url' = 'files') => {
    setImportModalTab(tab);
    setIsImportModalOpen(true);
  };

  const isFileTransferEvent = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  const handleGlobalDragEnter = (e: React.DragEvent) => {
    if (isImportModalOpen || !isFileTransferEvent(e)) return;
    e.preventDefault();
    globalDragDepthRef.current += 1;
    setGlobalDragActive(true);
  };

  const handleGlobalDragOver = (e: React.DragEvent) => {
    if (isImportModalOpen || !isFileTransferEvent(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleGlobalDragLeave = (e: React.DragEvent) => {
    if (isImportModalOpen || !isFileTransferEvent(e)) return;
    e.preventDefault();
    globalDragDepthRef.current = Math.max(0, globalDragDepthRef.current - 1);
    if (globalDragDepthRef.current === 0) {
      setGlobalDragActive(false);
    }
  };

  const handleGlobalDrop = async (e: React.DragEvent) => {
    if (isImportModalOpen || !isFileTransferEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    globalDragDepthRef.current = 0;
    setGlobalDragActive(false);

    const { staged, errors: readErrors } = await readDataTransferFiles(e.dataTransfer);
    if (staged.length === 0) {
      if (readErrors.length > 0) {
        setGlobalImportBanner({
          destDir: cwd,
          imported: [],
          errorNotice: readErrors[0].error
        });
      }
      return;
    }

    const batch = importBatchIntoFs(latestFsRef.current, cwd, staged, 'overwrite');
    latestFsRef.current = batch.nextFs;
    setFs(batch.nextFs);

    const errMsg = readErrors[0]?.error || batch.errors[0]?.error;
    setGlobalImportBanner({
      destDir: cwd,
      imported: batch.imported,
      errorNotice: errMsg
    });
  };

  const handleCopyEditorContent = async () => {
    if (!editorContent) return;
    await copyDataToClipboard(editorContent, `File: ${editorPath || editorFile || 'editor'}`);
    setEditorCopied(true);
    showEditorMessage('Copied file contents to buffer');
    setTimeout(() => setEditorCopied(false), 1800);
  };

  const handlePasteIntoEditor = async () => {
    const res = await readDataFromClipboard();
    if (res.text !== null) {
      const textarea = editorTextareaRef.current;
      if (textarea && typeof textarea.selectionStart === 'number') {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const updated = editorContent.slice(0, start) + res.text + editorContent.slice(end);
        setEditorContent(updated);
      } else {
        setEditorContent(prev => prev + res.text);
      }
      showEditorMessage(res.source === 'system' ? 'Pasted from clipboard' : 'Pasted from transfer buffer');
    } else {
      editorTextareaRef.current?.focus();
      showEditorMessage('Press Ctrl+V or long-press Paste inside editor');
    }
  };

  const handleSaveEditorFile = () => {
    if (!editorFile) return;

    // Resolve exact target path cleanly
    const path = editorPath
      ? editorPath
      : resolveAbsolutePath(cwd, editorFile);
    const parentPath = path.split('/').slice(0, -1).join('/') || '/';
    const fileName = path.split('/').pop() || editorFile;

    const fileNode = fs[path];
    if (fileNode) {
      const updatedFs = {
        ...fs,
        [path]: {
          ...fileNode,
          content: editorContent,
          size: editorContent.length,
          modifiedAt: new Date().toISOString()
        }
      };
      setFs(updatedFs);
      savePersistedFS(updatedFs);
      showEditorMessage(`Saved '${path}'`);
    } else {
      const updatedNode = {
        name: fileName,
        type: 'file' as const,
        content: editorContent,
        parentPath,
        path,
        size: editorContent.length,
        createdAt: new Date().toISOString(),
        modifiedAt: new Date().toISOString()
      };
      const updatedFs = { ...fs, [path]: updatedNode };

      const parentDir = fs[parentPath];
      if (parentDir && parentDir.children && !parentDir.children.includes(fileName)) {
        updatedFs[parentPath] = {
          ...parentDir,
          children: [...parentDir.children, fileName],
          modifiedAt: new Date().toISOString()
        };
      }

      setEditorPath(path);
      setFs(updatedFs);
      savePersistedFS(updatedFs);
      showEditorMessage(`Created '${path}'`);
    }
  };

  const executeVfsReset = () => {
    localStorage.removeItem('ish_web_vfs');
    localStorage.removeItem('ish_web_packages');
    localStorage.removeItem('ish_web_cwd');
    localStorage.removeItem('ish_web_terminal_history');
    localStorage.removeItem('ish_web_cmd_history');
    window.location.reload();
  };

  return (
    <div
      className={`relative flex flex-col h-screen bg-neutral-950 text-neutral-100 font-sans overflow-hidden ${isResizing ? 'select-none cursor-col-resize' : ''}`}
      onDragEnter={handleGlobalDragEnter}
      onDragOver={handleGlobalDragOver}
      onDragLeave={handleGlobalDragLeave}
      onDrop={handleGlobalDrop}
    >
      {/* Header bar */}
      <header className="flex items-center justify-between px-3 sm:px-5 py-2 border-b border-neutral-900 bg-neutral-950/80 backdrop-blur select-none gap-2 shrink-0">
        <div className="flex items-center space-x-2.5 shrink-0">
          <div className="bg-indigo-600 p-1.5 sm:p-2 rounded-xl text-white shadow-lg shadow-indigo-500/20 flex items-center justify-center">
            <TermIcon size={17} className="animate-pulse" />
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <span className="font-bold text-sm tracking-tight bg-gradient-to-r from-neutral-100 to-neutral-400 bg-clip-text text-transparent">iSH Web Terminal</span>
              <span className="text-[10px] bg-indigo-950 text-indigo-300 font-bold px-1.5 py-0.5 rounded border border-indigo-900/30">Alpine v3.19</span>
            </div>
            <p className="text-[10px] text-neutral-400 hidden sm:block">Offensive Security & Alpine Linux Emulator</p>
          </div>
        </div>

        {/* Primary Action Controls & Quick Links */}
        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          {/* Connect Wallet Button */}
          <button
            id="header-connect-wallet-btn"
            type="button"
            onClick={() => openWalletModal('connect')}
            className={`h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg font-bold text-xs flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              connectedWallet
                ? 'bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 border border-emerald-500/70'
                : 'bg-neutral-900 hover:bg-neutral-800 text-emerald-300 border border-emerald-700/60 hover:border-emerald-500'
            }`}
            title={
              connectedWallet
                ? `Connected: ${connectedWallet.address} (${connectedWallet.chainLabel})`
                : 'Connect EVM, Solana, or Bitcoin browser wallet'
            }
          >
            <Wallet size={14} className="text-emerald-400 shrink-0" />
            <span className="font-mono tabular-nums">
              {connectedWallet
                ? `${shortenWalletAddress(connectedWallet.address, 5, 4)}${
                    connectedWallet.balanceFormatted !== null
                      ? ` · ${connectedWallet.balanceFormatted} ${connectedWallet.nativeSymbol}`
                      : ''
                  }`
                : 'Connect Wallet'}
            </span>
          </button>

          {/* Direct 1-Click Transfer Funds Button */}
          <button
            id="header-transfer-funds-btn"
            type="button"
            onClick={() => openWalletModal('transfer')}
            className="h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg font-bold text-xs flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0 bg-indigo-600/90 hover:bg-indigo-500 text-white border border-indigo-400/70"
            title="Transfer native tokens, ERC-20 tokens, or prepare Electrum BTC sweep"
          >
            <Send size={13} className="shrink-0" />
            <span>Transfer Funds</span>
          </button>

          {/* Quick File Import Hub Button */}
          <button
            id="header-import-btn"
            onClick={() => openImportModal('files')}
            className="h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg text-indigo-200 bg-indigo-950/70 hover:bg-indigo-600 hover:text-white border border-indigo-600/70 hover:border-indigo-400 font-bold text-xs flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer"
            title="Import files, folders, pasted text, or raw URLs into Alpine VFS"
          >
            <Upload size={14} className="text-indigo-300" />
            <span className="font-bold">Import</span>
          </button>

          {/* Quick Workflows Button */}
          <button 
            id="header-workflow-btn"
            onClick={() => openToolsTab('workflows')}
            className={`h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg font-bold text-xs flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer ${
              activeTab === 'workflows' && layoutMode !== 'terminal'
                ? 'bg-amber-600 text-white border border-amber-400 shadow-amber-950/60'
                : 'text-amber-300 bg-amber-950/60 hover:bg-amber-900/80 border border-amber-600/60 hover:border-amber-400'
            }`}
            title="Open Premade Security & Hacking Workflows"
          >
            <Zap size={14} className={activeTab === 'workflows' ? 'text-amber-100 fill-amber-100' : 'text-amber-400 fill-amber-400'} />
            <span className="font-bold">Workflows</span>
          </button>

          {/* Quick Root Menu Button */}
          <button 
            id="header-root-menu-btn"
            onClick={() => setIsRootMenuOpen(true)}
            className="h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900/90 border border-emerald-600/70 hover:border-emerald-400 font-bold text-xs flex items-center space-x-1.5 shadow-sm transition-all cursor-pointer"
            title="Open Root Environment, Superuser Privileges & Filesystem Menu"
          >
            <Shield size={14} className="text-emerald-400" />
            <span className="font-bold hidden xs:inline">Root Menu</span>
          </button>

          <button 
            onClick={() => setIsHelpOpen(true)}
            className="h-8 sm:h-9 p-1.5 sm:px-2.5 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-900 border border-neutral-800 transition-all text-xs flex items-center space-x-1 cursor-pointer"
            title="Help / FAQ Guide"
          >
            <HelpCircle size={14} />
            <span className="hidden md:inline">Guide</span>
          </button>

          <button 
            onClick={() => setIsAboutOpen(true)}
            className="h-8 sm:h-9 p-1.5 sm:px-2.5 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-900 border border-neutral-800 transition-all text-xs flex items-center space-x-1 cursor-pointer"
            title="About iSH Project"
          >
            <Info size={14} />
            <span className="hidden md:inline">About</span>
          </button>

          <button 
            onClick={() => setIsConfirmFormatOpen(true)}
            className="h-8 sm:h-9 px-2.5 py-1 rounded-lg text-rose-400 hover:text-rose-200 hover:bg-rose-950/40 transition-all text-[11px] font-semibold border border-rose-900/60 cursor-pointer"
            title="Format Root VFS"
          >
            Format
          </button>
        </div>
      </header>

      {/* Main Workspace layout */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden p-2 sm:p-2.5 gap-2 bg-[#0a0a0c]">
        {/* Mobile & Narrow Viewport Screen Mode Switcher */}
        <div
          className="lg:hidden grid grid-cols-3 gap-1.5 bg-neutral-900 p-1 rounded-xl border border-neutral-800 shrink-0 select-none"
          id="mobile-screen-switcher"
        >
          <button
            type="button"
            onClick={() => setLayoutMode('terminal')}
            className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
              layoutMode === 'terminal'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
            }`}
          >
            <Monitor size={13} />
            <span>Big Terminal</span>
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('split')}
            className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
              layoutMode === 'split'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
            }`}
          >
            <Columns2 size={13} />
            <span>Split Output</span>
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('tools')}
            className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
              layoutMode === 'tools'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
            }`}
          >
            <Folder size={13} />
            <span>Tools & Files</span>
          </button>
        </div>

        {/* Left Side Panel: Interactive Terminal (kept mounted so dispatched commands never drop) */}
        <div
          className={
            layoutMode === 'tools'
              ? 'hidden'
              : `flex flex-col overflow-hidden min-h-0 ${
                  layoutMode === 'terminal'
                    ? 'flex-1 h-full w-full'
                    : 'flex-[13] min-h-[260px] lg:flex-1 lg:min-w-[320px] lg:h-full'
                }`
          }
          id="left-terminal-pane"
        >
          <Terminal 
            cwd={cwd}
            setCwd={setCwd}
            fs={fs}
            setFs={setFs}
            installedPackages={installedPackages}
            setInstalledPackages={setInstalledPackages}
            theme={theme}
            fontSize={fontSize}
            setFontSize={setFontSize}
            clearBufferSignal={clearBufferSignal}
            isMaximized={layoutMode === 'terminal'}
            isTerminalVisible={layoutMode !== 'tools'}
            onToggleMaximize={() => setLayoutMode(prev => prev === 'terminal' ? 'split' : 'terminal')}
            onTransferToFile={handleTransferToFile}
            systemMetrics={systemMetrics}
            connectedWallet={connectedWallet}
            onOpenWalletModal={openWalletModal}
            onConnectMetaMask={handleConnectMetaMaskFromCli}
            onConnectWatchOnly={handleConnectWatchOnlyFromCli}
            onDisconnectWallet={handleDisconnectWallet}
            onSwitchWalletChain={handleSwitchWalletChainFromCli}
            onRequestWalletAccounts={handleRequestWalletAccountsFromCli}
            onSignWalletMessage={handleSignWalletMessageFromCli}
            onSendWalletTransfer={handleSendWalletTransferFromCli}
            onCallWalletRpc={handleCallWalletRpcFromCli}
            onRefreshWalletBalance={handleRefreshWalletBalanceFromCli}
          />
        </div>

        {/* Desktop Interactive Pane Resize Handle */}
        {isDesktop && layoutMode === 'split' && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize terminal and tool panels"
            onMouseDown={(e) => {
              e.preventDefault();
              setIsResizing(true);
            }}
            onDoubleClick={() => setRightPaneWidth(380)}
            title="Drag to resize terminal output width (double-click to reset)"
            className="hidden lg:flex w-2 shrink-0 items-center justify-center cursor-col-resize group select-none"
            id="workspace-pane-resizer"
          >
            <div className={`w-1 h-16 rounded-full transition-colors ${isResizing ? 'bg-indigo-400 h-28' : 'bg-neutral-800 group-hover:bg-indigo-500/80'}`} />
          </div>
        )}

        {/* Right Side Panel: Workflows, Bundles, File Explorer & Roots */}
        <div
          style={isDesktop && layoutMode === 'split' ? { width: `${rightPaneWidth}px` } : undefined}
          className={
            layoutMode === 'terminal'
              ? 'hidden'
              : `flex flex-col overflow-hidden min-h-0 ${
                  layoutMode === 'tools'
                    ? 'flex-1 h-full w-full'
                    : 'flex-[7] min-h-[150px] w-full lg:shrink-0 lg:h-full'
                }`
          }
          id="right-control-pane"
        >
            {/* Top-Level Navigation Strip + Expand Screen Toggle */}
            <div className="flex items-center gap-1.5 bg-neutral-900 p-1.5 rounded-xl border border-neutral-700/80 mb-2 select-none shadow-sm shrink-0">
              <div className="grid grid-cols-4 gap-1.5 flex-1">
                {/* 1. Workflows Tab */}
                <button
                  id="tab-btn-workflows"
                  onClick={() => setActiveTab('workflows')}
                  className={`py-2 px-1.5 rounded-lg text-xs font-bold flex flex-col sm:flex-row items-center justify-center space-y-0.5 sm:space-y-0 sm:space-x-1.5 transition-all cursor-pointer ${
                    activeTab === 'workflows' 
                      ? 'bg-amber-600 text-white shadow-md shadow-amber-950/60 ring-1 ring-amber-400/50' 
                      : 'bg-neutral-950/60 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
                  }`}
                >
                  <Zap size={14} className={activeTab === 'workflows' ? 'text-amber-100 fill-amber-100' : 'text-amber-400'} />
                  <span className="truncate">Workflows</span>
                </button>

                {/* 2. apk Bundles Tab */}
                <button
                  id="tab-btn-bundles"
                  onClick={() => setActiveTab('bundles')}
                  className={`py-2 px-1.5 rounded-lg text-xs font-bold flex flex-col sm:flex-row items-center justify-center space-y-0.5 sm:space-y-0 sm:space-x-1.5 transition-all cursor-pointer ${
                    activeTab === 'bundles' 
                      ? 'bg-rose-600 text-white shadow-md shadow-rose-950/60 ring-1 ring-rose-400/50' 
                      : 'bg-neutral-950/60 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
                  }`}
                >
                  <ShieldAlert size={14} className={activeTab === 'bundles' ? 'text-white' : 'text-rose-400'} />
                  <span className="truncate">apk Bundles</span>
                </button>

                {/* 3. File Explorer Tab */}
                <button
                  id="tab-btn-explorer"
                  onClick={() => setActiveTab('explorer')}
                  className={`py-2 px-1.5 rounded-lg text-xs font-bold flex flex-col sm:flex-row items-center justify-center space-y-0.5 sm:space-y-0 sm:space-x-1.5 transition-all cursor-pointer ${
                    activeTab === 'explorer' 
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30 ring-1 ring-indigo-400/50' 
                      : 'bg-neutral-950/60 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
                  }`}
                >
                  <Folder size={14} className={activeTab === 'explorer' ? 'text-white' : 'text-yellow-400'} />
                  <span className="truncate">Files {editorFile && '•'}</span>
                </button>

                {/* 4. Roots & System Tab */}
                <button
                  id="tab-btn-roots"
                  onClick={() => setActiveTab('roots')}
                  className={`py-2 px-1.5 rounded-lg text-xs font-bold flex flex-col sm:flex-row items-center justify-center space-y-0.5 sm:space-y-0 sm:space-x-1.5 transition-all cursor-pointer ${
                    activeTab === 'roots' 
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/60 ring-1 ring-emerald-400/50' 
                      : 'bg-neutral-950/60 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
                  }`}
                >
                  <Layers size={14} className={activeTab === 'roots' ? 'text-white' : 'text-emerald-400'} />
                  <span className="truncate">Roots & OS</span>
                </button>
              </div>

              {/* Expand / Split Toggle for Right Tools Panel */}
              <button
                type="button"
                id="right-pane-maximize-btn"
                onClick={() => setLayoutMode(prev => prev === 'tools' ? 'split' : 'tools')}
                className={`p-2 rounded-lg border text-xs font-bold flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  layoutMode === 'tools'
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-neutral-950 text-neutral-300 hover:text-white hover:bg-neutral-800 border-neutral-700/70'
                }`}
                title={layoutMode === 'tools' ? 'Restore Split View' : 'Expand Tools & Files Full Screen'}
              >
                {layoutMode === 'tools' ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            </div>

            {/* Active Tab View Body */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {activeTab === 'explorer' ? (
                <div className="flex flex-col h-full space-y-3">
                  {/* Visual GUI Code Editor (triggered by file explorer click or Transfer to Editor) */}
                  {editorFile && (
                    <motion.div 
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-neutral-900 border border-indigo-500/20 rounded-xl p-3 flex flex-col space-y-2.5 shrink-0"
                    >
                      <div className="flex items-center justify-between border-b border-neutral-800 pb-2 gap-2">
                        <div className="flex items-center space-x-2 text-xs font-semibold text-neutral-200 min-w-0">
                          <FileText size={14} className="text-indigo-400 shrink-0" />
                          <span className="truncate">Editing: {editorPath || editorFile}</span>
                        </div>
                        <div className="flex items-center space-x-2 shrink-0">
                          {editorStatus && (
                            <span className="text-[11px] bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 px-2 py-0.5 rounded font-medium">
                              {editorStatus}
                            </span>
                          )}
                          <button 
                            onClick={() => {
                              setEditorFile(null);
                              setEditorPath(null);
                            }}
                            className="text-neutral-400 hover:text-neutral-200 p-1 rounded hover:bg-neutral-800 cursor-pointer"
                            title="Close Editor"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>

                      <textarea
                        ref={editorTextareaRef}
                        value={editorContent}
                        onChange={(e) => setEditorContent(e.target.value)}
                        className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-3 font-mono text-xs sm:text-sm text-neutral-100 outline-none focus:border-indigo-500 h-[230px] sm:h-[260px] resize-y leading-relaxed"
                        placeholder="Write or paste text file contents..."
                        spellCheck={false}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center space-x-1.5">
                          <button
                            type="button"
                            id="editor-copy-btn"
                            onClick={handleCopyEditorContent}
                            className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold px-2.5 py-1.5 rounded-lg text-xs flex items-center space-x-1 border border-neutral-700 cursor-pointer"
                            title="Copy file contents to clipboard & transfer buffer"
                          >
                            {editorCopied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                            <span>{editorCopied ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            id="editor-paste-btn"
                            onClick={handlePasteIntoEditor}
                            className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold px-2.5 py-1.5 rounded-lg text-xs flex items-center space-x-1 border border-neutral-700 cursor-pointer"
                            title="Paste from clipboard or transfer buffer into editor"
                          >
                            <Clipboard size={13} />
                            <span>Paste</span>
                          </button>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => {
                              const runCmd = `cat << 'EOF' > ${editorPath || editorFile}\n${editorContent}\nEOF`;
                              handleExecuteCommand(runCmd);
                            }}
                            className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold px-3 py-1.5 rounded-lg text-xs flex items-center space-x-1.5 border border-neutral-700 cursor-pointer"
                            title="Pipes this code to the CLI shell directly"
                          >
                            <Code size={13} />
                            <span>Pipe to Terminal</span>
                          </button>
                          <button
                            onClick={handleSaveEditorFile}
                            className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-3 py-1.5 rounded-lg text-xs flex items-center space-x-1.5 cursor-pointer"
                          >
                            <Save size={13} />
                            <span>Save VFS File</span>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <FileExplorer 
                    cwd={cwd}
                    setCwd={setCwd}
                    fs={fs}
                    setFs={setFs}
                    onOpenFile={handleOpenFileInEditor}
                    onCloseEditor={() => {
                      setEditorFile(null);
                      setEditorPath(null);
                    }}
                    onOpenImportModal={(tab) => openImportModal(tab || 'files')}
                    onExecuteCommand={handleExecuteCommand}
                    onPrefillCommand={(cmd) => {
                      if (layoutMode === 'tools') {
                        setLayoutMode('split');
                      }
                      window.dispatchEvent(new CustomEvent('ish:prefill-command', { detail: cmd }));
                    }}
                    onOpenSeedVault={() => openWalletModal('seeds')}
                  />
                </div>
              ) : (
                <Dashboard 
                  cwd={cwd}
                  fs={fs}
                  setFs={setFs}
                  installedPackages={installedPackages}
                  setInstalledPackages={setInstalledPackages}
                  theme={theme}
                  setTheme={setTheme}
                  fontSize={fontSize}
                  setFontSize={setFontSize}
                  onExecuteCommand={handleExecuteCommand}
                  initialSubTab={activeTab}
                  onSubTabChange={(t) => setActiveTab(t)}
                  systemMetrics={systemMetrics}
                  connectedWallet={connectedWallet}
                  onOpenWalletModal={() => openWalletModal('connect')}
                  onOpenTransferModal={(dest) => openWalletModal('transfer', dest)}
                  onOpenSeedVault={() => openWalletModal('seeds')}
                />
              )}
            </div>
          </div>
      </main>

      {/* Bottom Status & Quick Action Bar */}
      <footer className="border-t border-neutral-800 bg-neutral-950 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-neutral-200 select-none shrink-0 shadow-lg" id="app-bottom-bar">
        {/* Left: Environment, CWD & Live CPU/Memory Telemetry */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 font-mono">
          <button 
            onClick={() => setIsRootMenuOpen(true)}
            className="flex items-center space-x-1.5 text-neutral-200 hover:text-emerald-300 bg-neutral-900/80 hover:bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-emerald-600/60 transition-all cursor-pointer"
            title="Click to open Root Menu & Environment Switcher"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-bold text-emerald-400 text-xs sm:text-sm">ish-alpine</span>
            <span className="text-neutral-400 font-medium text-xs">v3.19</span>
          </button>

          <span className="text-neutral-700">|</span>

          <button 
            onClick={() => setIsRootMenuOpen(true)}
            className="flex items-center space-x-1.5 text-neutral-200 hover:text-blue-300 bg-neutral-900/80 hover:bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-blue-600/60 transition-all cursor-pointer"
            title="Click to change active directory or manage rootfs"
          >
            <span className="text-neutral-400 font-sans text-xs">cwd:</span>
            <span className="text-blue-400 font-bold text-xs sm:text-sm truncate max-w-[100px] sm:max-w-none">{cwd}</span>
          </button>

          <span className="text-neutral-700 hidden md:inline">|</span>

          <span className="hidden md:inline text-neutral-300 font-bold bg-neutral-900 border border-neutral-700 px-2.5 py-1 rounded text-xs tabular-nums">
            {installedPackages.length} pkgs
          </span>

          <span className="text-neutral-700 hidden sm:inline">|</span>

          <FooterSystemMonitor
            metrics={systemMetrics}
            onRunCommand={handleExecuteCommand}
            onOpenMetrics={() => openToolsTab('metrics')}
          />
        </div>

        {/* Center: Keyboard Shortcuts Legend */}
        <div className="hidden 2xl:flex items-center space-x-2.5 text-xs text-neutral-300 font-medium">
          <span className="text-neutral-500">Shortcuts:</span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-800 text-white font-mono font-bold px-1.5 py-0.5 rounded border border-neutral-600 text-[11px]">↑ / ↓</kbd>
            <span>History</span>
          </span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-800 text-white font-mono font-bold px-1.5 py-0.5 rounded border border-neutral-600 text-[11px]">Tab</kbd>
            <span>Complete</span>
          </span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-800 text-white font-mono font-bold px-1.5 py-0.5 rounded border border-neutral-600 text-[11px]">Ctrl+C</kbd>
            <span>Cancel</span>
          </span>
        </div>

        {/* Right: Quick Action Triggers */}
        <div className="flex items-center space-x-1.5 sm:space-x-2">
          {/* Quick Full-Screen Terminal Toggle on Desktop/Tablet */}
          <button
            id="bottom-bar-expand-terminal-btn"
            onClick={() => setLayoutMode(prev => prev === 'terminal' ? 'split' : 'terminal')}
            className={`hidden sm:flex h-9 px-3 py-1.5 rounded-lg border font-bold text-xs sm:text-sm transition-all cursor-pointer items-center space-x-1.5 shadow-sm active:scale-95 ${
              layoutMode === 'terminal'
                ? 'bg-indigo-600 text-white border-indigo-400'
                : 'bg-neutral-900 hover:bg-neutral-800 text-indigo-300 hover:text-white border-indigo-700/60'
            }`}
            title={layoutMode === 'terminal' ? 'Restore Split View' : 'Maximize Terminal Results Screen'}
          >
            {layoutMode === 'terminal' ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span>{layoutMode === 'terminal' ? 'Split Screen' : 'Big Screen'}</span>
          </button>

          {/* Direct Workflow button in bottom status bar */}
          <button
            id="bottom-bar-workflows-btn"
            onClick={() => openToolsTab('workflows')}
            className={`h-9 px-3 py-1.5 rounded-lg border font-bold text-xs sm:text-sm transition-all cursor-pointer flex items-center space-x-1.5 shadow-sm active:scale-95 ${
              activeTab === 'workflows' && layoutMode !== 'terminal'
                ? 'bg-amber-600 text-white border-amber-400'
                : 'bg-amber-950/80 hover:bg-amber-900 text-amber-200 hover:text-white border-amber-600/80 hover:border-amber-400'
            }`}
            title="Open Hacking, Crypto & Forensics Workflows"
          >
            <Zap size={14} className="text-amber-400 fill-amber-400" />
            <span>Workflows</span>
          </button>

          {/* Direct Root Menu button in bottom status bar */}
          <button
            id="bottom-bar-root-menu-btn"
            onClick={() => setIsRootMenuOpen(true)}
            className="h-9 px-3 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 hover:text-white border border-emerald-600/80 hover:border-emerald-400 font-bold text-xs sm:text-sm transition-colors cursor-pointer flex items-center space-x-1.5 shadow-sm active:scale-95"
            title="Open Root Environment & Privilege Menu"
          >
            <Shield size={14} className="text-emerald-400" />
            <span className="hidden sm:inline">Root</span>
          </button>

          {/* Programmatic Clear Buffer button */}
          <button
            id="btn-clear-terminal-buffer"
            onClick={handleClearTerminalBuffer}
            className={`h-9 px-3 py-1.5 rounded-lg border font-bold text-xs sm:text-sm transition-all cursor-pointer flex items-center space-x-1.5 shadow-sm active:scale-95 ${
              justCleared 
                ? 'bg-emerald-950 text-emerald-300 border-emerald-500 shadow-emerald-900/30' 
                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 hover:text-white border-neutral-700 hover:border-neutral-500'
            }`}
            title="Programmatically clears terminal output buffer without typing 'clear'"
          >
            <Trash2 size={14} className={justCleared ? 'text-emerald-400' : 'text-rose-400'} />
            <span className="hidden xs:inline">{justCleared ? 'Cleared!' : 'Clear'}</span>
          </button>

          <button
            onClick={() => handleExecuteCommand('help')}
            className="h-9 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-100 hover:text-white border border-neutral-700 font-bold text-xs sm:text-sm transition-colors cursor-pointer shadow-sm flex items-center"
            title="Runs 'help' in terminal"
          >
            $ help
          </button>

          <button
            onClick={() => setIsHelpOpen(true)}
            className="h-9 px-3 py-1.5 rounded-lg bg-indigo-950 hover:bg-indigo-900 text-indigo-200 hover:text-white border border-indigo-700/80 font-bold text-xs sm:text-sm transition-colors cursor-pointer flex items-center space-x-1 shadow-sm"
          >
            <HelpCircle size={14} />
            <span className="hidden sm:inline">Guide</span>
          </button>
        </div>
      </footer>

      {/* Root Menu & Environment Switcher Modal */}
      <AnimatePresence>
        {isRootMenuOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-neutral-900 border border-neutral-700 rounded-2xl p-5 sm:p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl"
              id="root-menu-modal"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center space-x-2 text-emerald-400">
                  <Shield size={20} />
                  <h2 className="text-base font-bold text-neutral-100">Root Environment & Privileges Menu</h2>
                </div>
                <button 
                  onClick={() => setIsRootMenuOpen(false)} 
                  className="text-neutral-400 hover:text-neutral-200 p-1 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Superuser Status Banner */}
              <div className="bg-emerald-950/40 border border-emerald-600/50 rounded-xl p-3.5 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-900/60 border border-emerald-500/60 flex items-center justify-center text-emerald-300 font-mono font-bold text-base">
                    #
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-sm text-emerald-300">root (uid: 0, gid: 0)</span>
                      <span className="text-[10px] bg-emerald-900/80 text-emerald-200 font-bold px-1.5 py-0.5 rounded border border-emerald-600/40">SUPERUSER</span>
                    </div>
                    <p className="text-[11px] text-neutral-400 font-mono mt-0.5">Alpine Linux v3.19 | Shell: /bin/sh (busybox ash)</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    handleExecuteCommand('whoami && id');
                    setIsRootMenuOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-emerald-100 text-xs font-semibold border border-emerald-600/60 transition-colors cursor-pointer"
                  title="Verify root UID/GID in terminal"
                >
                  $ id
                </button>
              </div>

              {/* Fast CWD Navigation */}
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-300 block">
                  Quick Directory Jump (cd)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Root Home (/root)', path: '/root' },
                    { label: 'Default Home (~)', path: '/home/root' },
                    { label: 'System Root (/)', path: '/' },
                    { label: 'Configurations (/etc)', path: '/etc' }
                  ].map(dir => (
                    <button
                      key={dir.path}
                      onClick={() => {
                        setCwd(dir.path);
                        handleExecuteCommand(`cd ${dir.path} && pwd`);
                        setIsRootMenuOpen(false);
                      }}
                      className={`p-2.5 rounded-lg border text-left text-xs font-mono transition-all flex items-center justify-between cursor-pointer ${
                        cwd === dir.path 
                          ? 'bg-indigo-950/60 border-indigo-500 text-indigo-300 font-bold ring-1 ring-indigo-400/40' 
                          : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600 text-neutral-200 hover:bg-neutral-800'
                      }`}
                    >
                      <span className="truncate">{dir.label}</span>
                      <ChevronRight size={14} className="text-neutral-500 shrink-0 ml-1" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Root Filesystems & Environments */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                    Switch Root Filesystem Environment
                  </span>
                  <button
                    onClick={() => {
                      openToolsTab('roots');
                      setIsRootMenuOpen(false);
                    }}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold underline cursor-pointer"
                  >
                    Roots Manager →
                  </button>
                </div>
                <div className="space-y-2">
                  {[
                    { id: 'alpine319', name: 'Alpine Linux 3.19.1', desc: 'Default minimal base with busybox & apk' },
                    { id: 'alpine314', name: 'Alpine Linux 3.14.8', desc: 'Legacy compatible Alpine userland' },
                    { id: 'debian12', name: 'Debian 12 Bookworm', desc: 'Emulated Debian minimal userland' }
                  ].map(env => (
                    <div 
                      key={env.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-neutral-200">{env.name}</div>
                        <div className="text-[11px] text-neutral-400">{env.desc}</div>
                      </div>
                      <button
                        onClick={() => {
                          handleExecuteCommand(`echo "Switching active rootfs to ${env.name}..." && clear`);
                          setTimeout(() => {
                            if (env.id === 'debian12') {
                              handleExecuteCommand('echo "Welcome to Debian 12 inside iSH!" && uname -a');
                            } else {
                              handleExecuteCommand(`echo "Booted into ${env.name}" && neofetch`);
                            }
                          }, 300);
                          setIsRootMenuOpen(false);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors shrink-0 ml-2 cursor-pointer"
                      >
                        Boot Root
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Diagnostic Tools */}
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-300 block">
                  Root Diagnostics & Inspect Commands
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'uname -a', cmd: 'uname -a' },
                    { label: 'Disk (df -h)', cmd: 'df -h' },
                    { label: 'Processes (ps)', cmd: 'ps aux' },
                    { label: 'Mounts', cmd: 'mount' },
                    { label: 'OS Release', cmd: 'cat /etc/alpine-release' },
                    { label: 'Free RAM', cmd: 'free -m' }
                  ].map(tool => (
                    <button
                      key={tool.label}
                      onClick={() => {
                        handleExecuteCommand(tool.cmd);
                        setIsRootMenuOpen(false);
                      }}
                      className="p-2 rounded-lg bg-neutral-800/80 hover:bg-neutral-700 text-neutral-200 text-xs font-mono font-medium text-center border border-neutral-700 transition-colors cursor-pointer"
                    >
                      ${tool.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reset / Format Danger Zone */}
              <div className="border-t border-neutral-800 pt-3 flex items-center justify-between">
                <button
                  onClick={() => {
                    setIsRootMenuOpen(false);
                    setIsConfirmFormatOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg text-rose-400 bg-rose-950/60 hover:bg-rose-900 border border-rose-800/80 font-bold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Format Root VFS</span>
                </button>
                <button
                  onClick={() => setIsRootMenuOpen(false)}
                  className="px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Non-blocking Format Confirmation Modal */}
      <AnimatePresence>
        {isConfirmFormatOpen && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-neutral-900 border border-rose-800/60 rounded-2xl p-5 max-w-md w-full space-y-4 shadow-2xl"
              id="confirm-format-modal"
            >
              <div className="flex items-center space-x-2 text-rose-400">
                <Trash2 size={18} />
                <h2 className="text-base font-bold text-neutral-100">Format Root Filesystem?</h2>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                This will reset the entire virtual filesystem to default Alpine v3.19 state and erase any custom files stored in VFS.
              </p>
              <div className="flex justify-end space-x-2 pt-2 border-t border-neutral-800">
                <button
                  onClick={() => setIsConfirmFormatOpen(false)}
                  className="px-3.5 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={executeVfsReset}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Format VFS
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Guide Help Modal */}
      <AnimatePresence>
        {isHelpOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 max-w-2xl w-full max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl"
              id="help-guide-modal"
            >
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center space-x-2 text-indigo-400">
                  <BookOpen size={20} />
                  <h2 className="text-base font-bold text-neutral-100">iSH Terminal User Guide</h2>
                </div>
                <button onClick={() => setIsHelpOpen(false)} className="text-neutral-500 hover:text-neutral-300 p-1 rounded-lg hover:bg-neutral-800 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <div className="text-xs text-neutral-300 space-y-3 leading-relaxed">
                <h3 className="font-bold text-indigo-300 text-sm">Easy File &amp; Folder Importing</h3>
                <p>
                  Drag and drop single files, batches, or entire folders anywhere onto the workspace window—or click <strong className="text-white">Import</strong> in the top bar, Explorer, or Terminal titlebar (or type <strong className="text-indigo-300 font-mono">import</strong> in the shell) to batch upload, paste text snippets with auto-detected extensions, or fetch raw URLs / GitHub links.
                </p>

                <h3 className="font-bold text-indigo-300 text-sm">Global File Explorer Search</h3>
                <p>
                  Type in the search box inside <strong className="text-white">Files</strong> to highlight matching files and folders directly in the tree view, auto-expand matching branches, step between matches (<strong className="text-white">Enter / Shift+Enter</strong>), filter matching branches, or search inside file contents.
                </p>

                <h3 className="font-bold text-fuchsia-300 text-sm">User Snippets &amp; Command Macros</h3>
                <p>
                  Define bash aliases (<strong className="text-white font-mono">alias ll=&quot;ls -la&quot;</strong>) or parameterized macros (<strong className="text-white font-mono">mkcd() &#123; mkdir -p $1 &amp;&amp; cd $1; &#125;</strong>) in <strong className="text-fuchsia-300 font-mono">~/.ish_snippets</strong> or any pinned VFS file via the <strong className="text-white">User Snippets</strong> panel, <strong className="text-white font-mono">alias</strong>, or <strong className="text-white font-mono">snippets edit</strong>.
                </p>

                <h3 className="font-bold text-emerald-300 text-sm">Session Command &amp; Result Log (.log Export)</h3>
                <p>
                  Every command and result is saved automatically to <strong className="text-indigo-300 font-mono">/var/log/ish-session.log</strong>. Click <strong className="text-white">Log</strong> or <strong className="text-white">.log</strong> in the terminal titlebar to inspect or export your complete session <strong className="text-white">.log</strong> file.
                </p>

                <h3 className="font-bold text-indigo-300 text-sm">Larger Command Result Screens</h3>
                <p>
                  Tap <strong className="text-white">Expand</strong> on the terminal titlebar, <strong className="text-white">Big Screen</strong> in the bottom bar, or <strong className="text-white">Enlarge</strong> next to any command output to open it in a full-height high-readability viewer. Adjust font sizes using <strong className="text-white">A- / A+</strong> or drag the divider between panels on desktop.
                </p>

                <h3 className="font-bold text-emerald-300 text-sm">Copy &amp; Paste Data Transfer</h3>
                <p>
                  Use <strong className="text-white">Copy</strong> and <strong className="text-white">Paste</strong> in the terminal titlebar, per-command results, keyboard bar, file editor, or <strong className="text-white">Transfer</strong> hub to move snippets between workflows, files, Nano, and the shell.
                </p>

                <h3 className="font-bold text-amber-300 text-sm">Premade Workflows</h3>
                <p>
                  Access ready-to-run multi-step offensive security, cryptography, and blockchain pipelines directly from the <strong className="text-amber-400">Workflows</strong> tab or top header button.
                </p>

                <h3 className="font-bold text-rose-300 text-sm">apk Interest Bundles</h3>
                <p>
                  Quickly install comprehensive toolkits with one click or via meta-packages:
                </p>
                <div className="bg-neutral-950 p-2.5 rounded font-mono text-[11px] text-rose-400 border border-neutral-800 space-y-1">
                  <div>apk add cybersecurity  <span className="text-neutral-500"># nmap, tcpdump, whois, netcat, nikto</span></div>
                  <div>apk add networking     <span className="text-neutral-500"># nmap, tcpdump, wireshark-cli, netcat</span></div>
                  <div>apk add cryptography   <span className="text-neutral-500"># openssl, gnupg, hashcat, john</span></div>
                  <div>apk add cryptocurrency <span className="text-neutral-500"># bitcoin-cli, electrum, monero-wallet-cli, openssl, jq</span></div>
                  <div>apk add redteam        <span className="text-neutral-500"># hydra, john, aircrack-ng, sqlmap</span></div>
                  <div>apk add forensics      <span className="text-neutral-500"># strace, lsof, binutils, socat</span></div>
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-800 flex justify-end">
                <button 
                  onClick={() => setIsHelpOpen(false)}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs px-4 py-2 rounded-lg cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* About iSH Modal */}
      <AnimatePresence>
        {isAboutOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 max-w-lg w-full space-y-4 shadow-2xl text-center flex flex-col items-center"
              id="about-ish-modal"
            >
              <div className="bg-indigo-600/10 p-4 rounded-full border border-indigo-500/20 text-indigo-400 mb-2">
                <TermIcon size={36} />
              </div>

              <h2 className="text-lg font-bold text-neutral-100">About iSH</h2>
              <p className="text-xs text-neutral-400">
                iSH is an open-source project that allows running a local Alpine Linux shell on iOS devices using a user-mode x86 emulator.
              </p>
              
              <div className="text-xs text-neutral-300 bg-neutral-950 p-4 rounded-xl border border-neutral-800 text-left w-full space-y-2">
                <div className="flex justify-between border-b border-neutral-900 pb-1.5">
                  <span className="text-neutral-500">Original Project</span>
                  <span className="font-semibold text-indigo-400">github.com/ish-app/ish</span>
                </div>
                <div className="flex justify-between border-b border-neutral-900 pb-1.5">
                  <span className="text-neutral-500">Licensed under</span>
                  <span className="font-mono text-[10px]">BSD 3-Clause License</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">Web App Version</span>
                  <span className="font-semibold">v1.0.0 (VFS Simulator)</span>
                </div>
              </div>

              <p className="text-[10px] text-neutral-500 max-w-xs leading-relaxed">
                This web application simulates the on-screen terminal layouts, apk package management, premade security workflows, and virtual file explorer utilities of iSH.
              </p>

              <div className="pt-4 border-t border-neutral-800 w-full flex justify-between items-center">
                <a 
                  href="https://github.com/ish-app/ish" 
                  target="_blank" 
                  rel="noreferrer"
                  className="flex items-center space-x-1.5 text-xs text-neutral-400 hover:text-neutral-200 transition-colors"
                >
                  <Github size={14} />
                  <span>View Original Repo</span>
                </a>
                <button 
                  onClick={() => setIsAboutOpen(false)}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs px-4 py-2 rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Drag-and-Drop Overlay (triggers anywhere over the app window) */}
      {globalDragActive && !isImportModalOpen && (
        <div
          id="global-drop-overlay"
          className="fixed inset-0 z-50 bg-indigo-950/70 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none"
        >
          <div className="bg-neutral-950/95 border-2 border-dashed border-indigo-400 rounded-3xl p-8 max-w-md w-full text-center space-y-3 shadow-2xl">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/50 flex items-center justify-center text-indigo-300">
              <Upload size={28} className="animate-bounce" />
            </div>
            <h3 className="text-lg font-bold text-white">Drop Files or Folders to Import</h3>
            <p className="text-xs text-neutral-300">
              Items will be saved directly into{' '}
              <span className="font-mono font-bold text-indigo-300">{cwd}</span>
            </p>
          </div>
        </div>
      )}

      {/* Floating Post-Import Result Banner (Instant One-Tap Actions) */}
      {globalImportBanner && (
        <div
          id="global-import-toast"
          className="fixed bottom-16 right-4 z-40 max-w-md w-[calc(100%-2rem)] bg-neutral-900 border border-emerald-600/60 rounded-2xl p-3.5 shadow-2xl space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center space-x-2 text-emerald-300">
              <CheckCircle2 size={17} className="shrink-0" />
              <div className="text-xs font-bold">
                {globalImportBanner.imported.length > 0
                  ? `Imported ${globalImportBanner.imported.length} file${
                      globalImportBanner.imported.length === 1 ? '' : 's'
                    } into ${globalImportBanner.destDir}`
                  : 'Import Notice'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGlobalImportBanner(null)}
              className="p-1 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              aria-label="Dismiss import notification"
            >
              <X size={14} />
            </button>
          </div>

          {globalImportBanner.errorNotice && (
            <p className="text-[11px] font-mono text-rose-300 bg-rose-950/50 border border-rose-800/60 rounded-lg px-2 py-1">
              {globalImportBanner.errorNotice}
            </p>
          )}

          {globalImportBanner.imported.length > 0 && (
            <>
              <div className="max-h-24 overflow-y-auto space-y-1">
                {globalImportBanner.imported.slice(0, 5).map((item, i) => (
                  <div key={`${item.path}-${i}`} className="text-[11px] font-mono text-neutral-200 truncate">
                    • {item.path}
                  </div>
                ))}
                {globalImportBanner.imported.length > 5 && (
                  <div className="text-[10px] text-neutral-400">
                    +{globalImportBanner.imported.length - 5} more files
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-neutral-800">
                {(() => {
                  const first = globalImportBanner.imported[0];
                  const firstNode = first ? fs[first.path] : undefined;
                  return firstNode && firstNode.type === 'file' ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleOpenFileInEditor(firstNode.name, firstNode.content || '', firstNode.path);
                        setGlobalImportBanner(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
                    >
                      <Edit3 size={11} />
                      <span>Open {first.name}</span>
                    </button>
                  ) : null;
                })()}
                <button
                  type="button"
                  onClick={() => {
                    openToolsTab('explorer');
                    setGlobalImportBanner(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-semibold cursor-pointer"
                >
                  View Files
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleExecuteCommand(`ls -la '${globalImportBanner.destDir}'`);
                    setGlobalImportBanner(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-950 hover:bg-emerald-900 text-emerald-200 border border-emerald-700/60 text-[11px] font-mono font-semibold cursor-pointer"
                >
                  $ ls -la
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Unified Quick File Import Hub Modal */}
      <FileImportModal
        isOpen={isImportModalOpen}
        initialTab={importModalTab}
        onClose={() => setIsImportModalOpen(false)}
        cwd={cwd}
        fs={fs}
        setFs={setFs}
        onOpenFileInEditor={handleOpenFileInEditor}
        onExecuteCommand={handleExecuteCommand}
      />

      {/* Real Wallet Connection, Transfer Funds & Seed Vault Modal */}
      <ConnectWalletModal
        isOpen={isWalletModalOpen}
        initialTab={walletModalTab}
        initialDestAddress={walletTransferDestPrefill}
        onClose={() => setIsWalletModalOpen(false)}
        discoveredProviders={discoveredProviders}
        discovering={discoveringWallets}
        onRefreshDiscovery={refreshWalletDiscovery}
        connectedWallet={connectedWallet}
        connectingProviderId={connectingProviderId}
        walletError={walletError}
        onConnectProvider={handleConnectWalletProvider}
        onConnectWatchOnly={handleConnectWatchOnlyWallet}
        onDisconnect={handleDisconnectWallet}
        onRefreshBalance={handleRefreshConnectedBalance}
        onSwitchEvmChain={handleSwitchEvmNetwork}
        onSelectAccount={handleSelectConnectedAccount}
        onRequestMetaMaskAccounts={handleRequestMetaMaskAccounts}
        onEstimateSweep={handleEstimateEvmSweep}
        onSendNativeTransfer={handleSendNativeTransfer}
        onFetchTokenInfo={handleFetchErc20TokenInfo}
        onScanChainTokens={handleScanChainTokens}
        onSendTokenTransfer={handleSendTokenTransfer}
        onSignChallenge={handleSignWalletMessage}
        signing={signingWallet}
        onLogWalletToTerminal={handleLogWalletToTerminal}
        onUseInWorkflows={handleUseConnectedWalletInWorkflows}
        onExecuteCommand={handleExecuteCommand}
        fs={fs}
        setFs={setFs}
        onOpenVfsFile={handleOpenFileInEditor}
      />
    </div>
  );
}
