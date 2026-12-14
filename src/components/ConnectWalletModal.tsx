import React, { useState, useEffect, useMemo, useRef } from 'react';
import { VFileSystem } from '../types';
import {
  COMMON_EVM_TOKENS,
  ConnectedWalletState,
  DiscoveredWalletProvider,
  EVM_SUPPORTED_CHAINS,
  Erc20TokenBalanceInfo,
  EvmSweepEstimate,
  SavedWalletTarget,
  formatBigIntUnits,
  formatWalletError,
  getEvmChainMeta,
  getMetaMaskDeepLink,
  getMetaMaskSendDeepLink,
  isEmbeddedIframe,
  isMetaMaskProvider,
  loadSavedWalletTargets,
  normalizeWalletAddressInput,
  parseDecimalUnitsToBigInt,
  removeSavedWalletTarget,
  saveWalletTarget,
  shortenWalletAddress
} from '../utils/walletConnector';
import { validateWalletAddress } from '../utils/walletValidator';
import {
  SavedSeedEntry,
  SeedScanHit,
  decryptSeedEntry,
  deleteSeedEntryFromVault,
  downloadSeedBackupFile,
  loadSavedSeedEntries,
  maskSeedPhrase,
  normalizeSeedPhrase,
  saveSeedEntryToVault,
  saveSeedEntryToVfsFile,
  scanWorkspaceForSeedPhrases,
  searchSeedVaultEntries
} from '../utils/seedVault';
import { copyDataToClipboard, readDataFromClipboard } from '../utils/clipboard';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clipboard,
  Coins,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Terminal as TermIcon,
  Trash2,
  Unlock,
  Users,
  Wallet,
  X
} from 'lucide-react';

interface ConnectWalletModalProps {
  isOpen: boolean;
  initialTab?: 'connect' | 'transfer' | 'seeds';
  initialDestAddress?: string;
  onClose: () => void;
  discoveredProviders: DiscoveredWalletProvider[];
  discovering: boolean;
  onRefreshDiscovery: () => void;
  connectedWallet: ConnectedWalletState | null;
  connectingProviderId: string | null;
  walletError: string | null;
  onConnectProvider: (provider: DiscoveredWalletProvider) => void;
  onConnectWatchOnly: (address: string, labelOverride?: string) => void;
  onDisconnect: () => void;
  onRefreshBalance: () => void;
  onSwitchEvmChain: (chainId: string) => void;
  onSelectAccount?: (account: string) => void;
  onRequestMetaMaskAccounts?: () => Promise<void>;
  onEstimateSweep?: (toAddress: string) => Promise<EvmSweepEstimate>;
  onSendNativeTransfer?: (params: {
    to: string;
    amountStr?: string;
    useMaxSweep?: boolean;
  }) => Promise<{
    txHash: string;
    explorerTxUrl: string;
    amountFormatted: string;
    symbol: string;
  }>;
  onFetchTokenInfo?: (
    tokenAddress: string,
    fallbackMeta?: { symbol?: string; decimals?: number }
  ) => Promise<Erc20TokenBalanceInfo>;
  onScanChainTokens?: () => Promise<Erc20TokenBalanceInfo[]>;
  onSendTokenTransfer?: (params: {
    to: string;
    tokenAddress: string;
    amountRaw: bigint;
    symbol: string;
    amountFormatted: string;
  }) => Promise<{ txHash: string; explorerTxUrl: string }>;
  onSignChallenge: (message: string) => Promise<void>;
  signing: boolean;
  onLogWalletToTerminal: () => void;
  onUseInWorkflows: (address: string) => void;
  onExecuteCommand?: (cmd: string) => void;
  fs: VFileSystem;
  setFs: React.Dispatch<React.SetStateAction<VFileSystem>>;
  onOpenVfsFile?: (filename: string, content: string, fullPath?: string) => void;
}

export default function ConnectWalletModal({
  isOpen,
  initialTab = 'connect',
  initialDestAddress,
  onClose,
  discoveredProviders,
  discovering,
  onRefreshDiscovery,
  connectedWallet,
  connectingProviderId,
  walletError,
  onConnectProvider,
  onConnectWatchOnly,
  onDisconnect,
  onRefreshBalance,
  onSwitchEvmChain,
  onSelectAccount,
  onRequestMetaMaskAccounts,
  onEstimateSweep,
  onSendNativeTransfer,
  onFetchTokenInfo,
  onScanChainTokens,
  onSendTokenTransfer,
  onSignChallenge,
  signing,
  onLogWalletToTerminal,
  onUseInWorkflows,
  onExecuteCommand,
  fs,
  setFs,
  onOpenVfsFile
}: ConnectWalletModalProps) {
  const [modalTab, setModalTab] = useState<'connect' | 'transfer' | 'seeds'>(initialTab);
  const [watchInput, setWatchInput] = useState('');
  const [saveWatchToBook, setSaveWatchToBook] = useState(true);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedSig, setCopiedSig] = useState(false);
  const [signInput, setSignInput] = useState(
    () => `iSH Web Terminal verification (${new Date().toISOString().slice(0, 10)})`
  );

  // Unified Quick-Add & Address Book states
  const [savedTargets, setSavedTargets] = useState<SavedWalletTarget[]>(() =>
    loadSavedWalletTargets()
  );
  const [mmManualLabel, setMmManualLabel] = useState('');
  const [mmManualNotice, setMmManualNotice] = useState<{ text: string; isError?: boolean } | null>(
    null
  );
  const [requestingAccounts, setRequestingAccounts] = useState(false);
  const [showWatchSwitcher, setShowWatchSwitcher] = useState(false);

  // Transfer Everything Over states
  const [transferDestInput, setTransferDestInput] = useState('');
  const [transferAmountInput, setTransferAmountInput] = useState('');
  const [transferUseMax, setTransferUseMax] = useState(false);
  const [sweepEstimate, setSweepEstimate] = useState<EvmSweepEstimate | null>(null);
  const [estimatingSweep, setEstimatingSweep] = useState(false);
  const [sendingNative, setSendingNative] = useState(false);
  const [transferNotice, setTransferNotice] = useState<{
    text: string;
    isError?: boolean;
    txHash?: string;
    explorerTxUrl?: string;
  } | null>(null);

  // ERC-20 Token Sweep states
  const [tokenAddrInput, setTokenAddrInput] = useState('');
  const [tokenInfo, setTokenInfo] = useState<Erc20TokenBalanceInfo | null>(null);
  const [detectedTokens, setDetectedTokens] = useState<Erc20TokenBalanceInfo[]>([]);
  const [scanningTokens, setScanningTokens] = useState(false);
  const [checkingToken, setCheckingToken] = useState(false);
  const [sendingToken, setSendingToken] = useState(false);

  // Recent transfer receipts in current session
  const [recentTransfers, setRecentTransfers] = useState<
    Array<{ id: string; summary: string; txHash: string; explorerTxUrl: string; time: string }>
  >([]);

  // Transfer Stepper navigation states
  const [transferStep, setTransferStep] = useState<1 | 2 | 3>(1);
  const [transferViewMode, setTransferViewMode] = useState<'guided' | 'all'>('guided');
  const [transferAssetTab, setTransferAssetTab] = useState<'native' | 'tokens'>('native');

  // Bitcoin / Electrum sweep helper state
  const [btcDestInput, setBtcDestInput] = useState('');

  // Seed Phrase Search & Vault states
  const [seedEntries, setSeedEntries] = useState<SavedSeedEntry[]>(() => loadSavedSeedEntries());
  const [seedSearchQuery, setSeedSearchQuery] = useState('');
  const [seedScanNonce, setSeedScanNonce] = useState(0);
  const [showAddSeedForm, setShowAddSeedForm] = useState(false);
  const [seedLabelInput, setSeedLabelInput] = useState('');
  const [seedNetworkInput, setSeedNetworkInput] = useState('Bitcoin');
  const [seedPhraseInput, setSeedPhraseInput] = useState('');
  const [seedPassphraseInput, setSeedPassphraseInput] = useState('');
  const [seedSourcePathInput, setSeedSourcePathInput] = useState('');
  const [alsoSaveToVfs, setAlsoSaveToVfs] = useState(true);
  const [savingSeed, setSavingSeed] = useState(false);
  const [seedNotice, setSeedNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [revealedPhrases, setRevealedPhrases] = useState<Record<string, string>>({});
  const [unlockTargetId, setUnlockTargetId] = useState<string | null>(null);
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [copiedSeedId, setCopiedSeedId] = useState<string | null>(null);

  const [copiedAppUrl, setCopiedAppUrl] = useState(false);
  const onEstimateSweepRef = useRef(onEstimateSweep);
  onEstimateSweepRef.current = onEstimateSweep;
  const onScanChainTokensRef = useRef(onScanChainTokens);
  onScanChainTokensRef.current = onScanChainTokens;
  const connectedWalletRef = useRef(connectedWallet);
  connectedWalletRef.current = connectedWallet;
  const wasOpenRef = useRef(false);
  const prevStep1CompleteRef = useRef(false);
  const prefilledTransferDestRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }

    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    const activeWallet = connectedWalletRef.current;

    setModalTab(initialTab);
    if (initialDestAddress && initialDestAddress.trim()) {
      const cleanDest = initialDestAddress.trim();
      const check = validateWalletAddress(cleanDest);
      if (check.network === 'bitcoin') {
        setBtcDestInput(cleanDest);
      } else {
        setTransferDestInput(cleanDest);
      }
      setTransferStep(3);
    } else if (justOpened) {
      if (activeWallet && !activeWallet.isWatchOnly && activeWallet.ecosystem === 'evm') {
        setTransferStep(2);
      } else {
        setTransferStep(1);
      }
    }

    if (justOpened) {
      setSeedEntries(loadSavedSeedEntries());
      setSavedTargets(loadSavedWalletTargets());
      setMmManualNotice(null);
      setTransferNotice(null);
      setSeedScanNonce((n) => n + 1);
    }
  }, [isOpen, initialTab, initialDestAddress]);

  useEffect(() => {
    const syncSeeds = (e: Event) => {
      const custom = e as CustomEvent<SavedSeedEntry[] | undefined>;
      if (Array.isArray(custom.detail)) {
        setSeedEntries(custom.detail);
      } else {
        setSeedEntries(loadSavedSeedEntries());
      }
    };
    window.addEventListener('ish:seed-vault-updated', syncSeeds);
    return () => window.removeEventListener('ish:seed-vault-updated', syncSeeds);
  }, []);

  useEffect(() => {
    if (isOpen && (!connectedWallet || connectedWallet.isWatchOnly)) {
      onRefreshDiscovery();
    }
  }, [isOpen, modalTab, connectedWallet?.isWatchOnly, onRefreshDiscovery]);

  useEffect(() => {
    if (!isOpen || (connectedWallet && !connectedWallet.isWatchOnly) || isEmbeddedIframe()) return;
    const handleFocusOrProvider = () => {
      onRefreshDiscovery();
    };
    window.addEventListener('focus', handleFocusOrProvider);
    window.addEventListener('eip6963:announceProvider', handleFocusOrProvider);
    return () => {
      window.removeEventListener('focus', handleFocusOrProvider);
      window.removeEventListener('eip6963:announceProvider', handleFocusOrProvider);
    };
  }, [isOpen, connectedWallet?.isWatchOnly, onRefreshDiscovery]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  // Pre-fill transfer destination once when entering Transfer tab with an empty destination
  useEffect(() => {
    if (!isOpen || modalTab !== 'transfer') {
      prefilledTransferDestRef.current = false;
      return;
    }
    if (prefilledTransferDestRef.current) return;
    prefilledTransferDestRef.current = true;
    if (initialDestAddress && initialDestAddress.trim()) return;
    if (!transferDestInput.trim()) {
      const savedMm = savedTargets.find(
        (t) =>
          t.ecosystem === 'evm' &&
          (!connectedWallet || t.address.toLowerCase() !== connectedWallet.address.toLowerCase())
      );
      if (savedMm) {
        setTransferDestInput(savedMm.address);
      } else if (connectedWallet?.accounts && connectedWallet.accounts.length > 1) {
        const alt = connectedWallet.accounts.find(
          (a) => a.toLowerCase() !== connectedWallet.address.toLowerCase()
        );
        if (alt) setTransferDestInput(alt);
      }
    }
  }, [isOpen, modalTab, savedTargets, connectedWallet, initialDestAddress, transferDestInput]);

  const transferUseMaxRef = useRef(transferUseMax);
  transferUseMaxRef.current = transferUseMax;

  // Auto-estimate sweep gas when Transfer tab is active on EVM (debounced to prevent per-keystroke RPC spam)
  useEffect(() => {
    if (!isOpen || modalTab !== 'transfer') return;
    const estimateFn = onEstimateSweepRef.current;
    if (!connectedWallet || connectedWallet.ecosystem !== 'evm' || !estimateFn) {
      setSweepEstimate(null);
      setEstimatingSweep(false);
      return;
    }

    const cleanDest = normalizeWalletAddressInput(transferDestInput);
    if (cleanDest) {
      const check = validateWalletAddress(cleanDest);
      if (!check.valid || check.network !== 'ethereum') {
        setEstimatingSweep(false);
        return;
      }
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setEstimatingSweep(true);
      estimateFn(cleanDest)
        .then((est) => {
          if (!cancelled) {
            setSweepEstimate(est);
            if (transferUseMaxRef.current) {
              if (est.maxSendableWei > 0n) {
                setTransferAmountInput(est.maxSendableFormatted);
              } else {
                setTransferUseMax(false);
              }
            }
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSweepEstimate(null);
          }
        })
        .finally(() => {
          if (!cancelled) setEstimatingSweep(false);
        });
    }, cleanDest ? 320 : 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isOpen,
    modalTab,
    connectedWallet?.address,
    connectedWallet?.chainId,
    connectedWallet?.ecosystem,
    connectedWallet?.balanceFormatted,
    transferDestInput
  ]);

  // Auto-scan preset ERC-20 token holdings on active EVM chain when Transfer tab opens
  useEffect(() => {
    if (!isOpen || modalTab !== 'transfer') return;
    const scanFn = onScanChainTokensRef.current;
    setTokenInfo(null);
    setTokenAddrInput('');
    if (!connectedWallet || connectedWallet.ecosystem !== 'evm' || !scanFn) {
      setDetectedTokens([]);
      return;
    }
    let cancelled = false;
    setScanningTokens(true);
    scanFn()
      .then((tokens) => {
        if (!cancelled) {
          setDetectedTokens(tokens);
          if (tokens.length > 0) {
            setTokenInfo(tokens[0]);
            setTokenAddrInput(tokens[0].address);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setDetectedTokens([]);
      })
      .finally(() => {
        if (!cancelled) setScanningTokens(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    modalTab,
    connectedWallet?.address,
    connectedWallet?.chainId,
    connectedWallet?.ecosystem
  ]);

  const filteredSavedSeeds = useMemo(
    () => searchSeedVaultEntries(seedEntries, seedSearchQuery),
    [seedEntries, seedSearchQuery]
  );

  const workspaceSeedHits = useMemo(() => {
    void seedScanNonce;
    if (!isOpen) return [];
    return scanWorkspaceForSeedPhrases(fs, seedSearchQuery);
  }, [isOpen, fs, seedSearchQuery, seedScanNonce]);

  const draftPhraseStats = useMemo(
    () => normalizeSeedPhrase(seedPhraseInput),
    [seedPhraseInput]
  );

  const destValidation = useMemo(() => {
    const normalized = normalizeWalletAddressInput(transferDestInput);
    if (!normalized) return null;
    return validateWalletAddress(normalized);
  }, [transferDestInput]);

  const watchValidation = useMemo(() => {
    const normalized = normalizeWalletAddressInput(watchInput);
    if (!normalized) return null;
    return validateWalletAddress(normalized);
  }, [watchInput]);

  const isStep1Complete = Boolean(
    connectedWallet && !connectedWallet.isWatchOnly && connectedWallet.ecosystem === 'evm'
  );
  const isStep2Complete = Boolean(
    destValidation?.valid &&
      destValidation.network === 'ethereum' &&
      (!connectedWallet ||
        normalizeWalletAddressInput(transferDestInput).toLowerCase() !==
          connectedWallet.address.toLowerCase())
  );
  const parsedTransferWei = parseDecimalUnitsToBigInt(transferAmountInput, 18);
  const isStep3Complete = Boolean(
    isStep1Complete &&
      isStep2Complete &&
      (transferUseMax || (parsedTransferWei !== null && parsedTransferWei > 0n))
  );

  // Auto-advance from Step 1 -> Step 2 once a live EVM wallet connects while user is on Step 1
  useEffect(() => {
    const prev = prevStep1CompleteRef.current;
    prevStep1CompleteRef.current = isStep1Complete;
    if (isOpen && modalTab === 'transfer' && !prev && isStep1Complete && transferStep === 1) {
      setTransferStep(2);
    }
  }, [isOpen, modalTab, isStep1Complete, transferStep]);

  if (!isOpen) return null;

  const inIframe = isEmbeddedIframe();
  const metaMaskProvider = discoveredProviders.find(
    (p) => p.ecosystem === 'evm' && isMetaMaskProvider(p)
  );
  const metaMaskDeepLink = getMetaMaskDeepLink();

  const evmProviders = discoveredProviders.filter((p) => p.ecosystem === 'evm');

  const activeChainId = (connectedWallet?.chainId || '0x1').toLowerCase();
  const chainTokenPresets = COMMON_EVM_TOKENS[activeChainId] || COMMON_EVM_TOKENS['0x1'] || [];

  const showTimedSeedNotice = (text: string, isError = false) => {
    setSeedNotice({ text, isError });
    setTimeout(() => {
      setSeedNotice((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleCopyAddress = async () => {
    if (!connectedWallet) return;
    await copyDataToClipboard(connectedWallet.address, 'Wallet address');
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  const handleCopySignature = async (sig: string) => {
    await copyDataToClipboard(sig, 'Wallet signature');
    setCopiedSig(true);
    setTimeout(() => setCopiedSig(false), 1800);
  };

  const handleSaveMetaMaskTarget = (
    address: string,
    label: string,
    watchImmediately = false
  ) => {
    const clean = normalizeWalletAddressInput(address);
    const check = validateWalletAddress(clean);
    if (!check.valid || check.network !== 'ethereum') {
      const msg = check.valid
        ? `MetaMask uses Ethereum/EVM (0x...) addresses, not ${check.networkLabel}.`
        : check.reason;
      setMmManualNotice({ text: msg, isError: true });
      setTransferNotice({ text: msg, isError: true });
      return;
    }
    const res = saveWalletTarget({
      label: label.trim() || 'MetaMask Wallet',
      address: clean,
      isMetaMask: true
    });
    if (res.error) {
      setMmManualNotice({ text: res.error, isError: true });
      setTransferNotice({ text: res.error, isError: true });
      return;
    }
    setSavedTargets(res.targets);
    const okMsg = `Saved "${res.target?.label}" (${shortenWalletAddress(clean)})${
      watchImmediately ? ' and linked account.' : ' for quick transfers.'
    }`;
    setMmManualNotice({ text: okMsg });
    if (!watchImmediately) {
      setTransferNotice({ text: okMsg });
    }
    if (watchImmediately) {
      setTransferDestInput((prev) =>
        normalizeWalletAddressInput(prev).toLowerCase() === clean.toLowerCase() ? '' : prev
      );
      onConnectWatchOnly(clean, res.target?.label || 'MetaMask (Watch-Only)');
    } else {
      setTransferDestInput(clean);
    }
  };

  const handleRequestAccountsClick = async () => {
    if (!onRequestMetaMaskAccounts || requestingAccounts) return;
    setRequestingAccounts(true);
    try {
      await onRequestMetaMaskAccounts();
    } finally {
      setRequestingAccounts(false);
    }
  };

  const handleWatchOnlySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeWalletAddressInput(watchInput);
    if (!clean) return;
    const check = validateWalletAddress(clean);
    if (!check.valid) {
      setMmManualNotice({
        text: check.reason || 'Enter a valid EVM (0x...), Bitcoin, or Solana address.',
        isError: true
      });
      return;
    }
    const resolvedLabel =
      mmManualLabel.trim() ||
      (check.network === 'ethereum' ? 'MetaMask Watch Wallet' : `${check.networkLabel} Watch Wallet`);
    if (saveWatchToBook) {
      const res = saveWalletTarget({
        label: resolvedLabel,
        address: clean,
        isMetaMask: check.network === 'ethereum'
      });
      setSavedTargets(res.targets);
    }
    setMmManualNotice(null);
    setWatchInput('');
    setMmManualLabel('');
    setShowWatchSwitcher(false);
    onConnectWatchOnly(clean, resolvedLabel);
  };

  const handlePasteWatchAddress = async () => {
    const clip = await readDataFromClipboard();
    if (!clip.text) {
      setMmManualNotice({
        text: 'Clipboard access blocked here — tap inside the address box and press Paste (⌘V / Ctrl+V).',
        isError: true
      });
      return;
    }
    const clean = normalizeWalletAddressInput(clip.text);
    setWatchInput(clean || clip.text.trim());
    setMmManualNotice(null);
  };

  const handlePasteTransferDest = async () => {
    const clip = await readDataFromClipboard();
    if (!clip.text) {
      setTransferNotice({
        text: 'Clipboard access blocked here — tap inside the destination box and press Paste (⌘V / Ctrl+V).',
        isError: true
      });
      return;
    }
    const clean = normalizeWalletAddressInput(clip.text);
    setTransferDestInput(clean || clip.text.trim());
    setTransferNotice(null);
  };

  const handleRefreshSweepEstimate = async () => {
    if (!onEstimateSweep) return;
    setEstimatingSweep(true);
    try {
      const cleanDest = normalizeWalletAddressInput(transferDestInput);
      const est = await onEstimateSweep(cleanDest);
      setSweepEstimate(est);
      if (transferUseMax) {
        if (est.maxSendableWei > 0n) {
          setTransferAmountInput(est.maxSendableFormatted);
        } else {
          setTransferUseMax(false);
        }
      }
    } catch (err) {
      setTransferNotice({
        text: formatWalletError(err, 'Unable to estimate gas fee.'),
        isError: true
      });
    } finally {
      setEstimatingSweep(false);
    }
  };

  const handleFillMaxSweep = async () => {
    setTransferNotice(null);
    if (!onEstimateSweep) return;
    setEstimatingSweep(true);
    try {
      const cleanDest = normalizeWalletAddressInput(transferDestInput);
      const est = await onEstimateSweep(cleanDest);
      setSweepEstimate(est);
      if (est.maxSendableWei > 0n) {
        setTransferUseMax(true);
        setTransferAmountInput(est.maxSendableFormatted);
      } else {
        setTransferUseMax(false);
        setTransferNotice({
          text:
            est.balanceWei === 0n
              ? `No ${est.symbol} balance on ${getEvmChainMeta(connectedWallet?.chainId).name}. Switch EVM Network above if your MetaMask funds are on Base, Arbitrum, Polygon, Optimism, BSC, or Sepolia.`
              : `Balance (${est.balanceFormatted} ${est.symbol}) does not exceed gas buffer (${est.estimatedFeeFormatted} ${est.symbol}).`,
          isError: true
        });
      }
    } catch (err) {
      setTransferNotice({
        text: formatWalletError(err, 'Failed to calculate max sweep amount.'),
        isError: true
      });
    } finally {
      setEstimatingSweep(false);
    }
  };

  const handleExecuteNativeTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendNativeTransfer) return;
    const cleanDest = normalizeWalletAddressInput(transferDestInput);
    setTransferNotice(null);
    setSendingNative(true);
    try {
      const res = await onSendNativeTransfer({
        to: cleanDest,
        amountStr: transferAmountInput,
        useMaxSweep: transferUseMax
      });
      setTransferNotice({
        text: `Submitted ${res.amountFormatted} ${res.symbol} transfer via MetaMask!`,
        txHash: res.txHash,
        explorerTxUrl: res.explorerTxUrl
      });
      setRecentTransfers((prev) => [
        {
          id: `tx-${Date.now()}`,
          summary: `${res.amountFormatted} ${res.symbol} → ${shortenWalletAddress(cleanDest, 5, 4)}`,
          txHash: res.txHash,
          explorerTxUrl: res.explorerTxUrl,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        },
        ...prev.slice(0, 4)
      ]);
      setTransferAmountInput('');
      setTransferUseMax(false);
    } catch (err) {
      setTransferNotice({
        text: formatWalletError(err, 'Transfer canceled or rejected by wallet.'),
        isError: true
      });
    } finally {
      setSendingNative(false);
    }
  };

  const handleCheckToken = async (
    addrOverride?: string,
    presetMeta?: { symbol?: string; decimals?: number }
  ) => {
    if (!onFetchTokenInfo) return;
    const targetAddr = normalizeWalletAddressInput(addrOverride ?? tokenAddrInput);
    if (addrOverride !== undefined) {
      setTokenAddrInput(addrOverride);
    }
    if (!targetAddr) return;
    setCheckingToken(true);
    setTransferNotice(null);
    try {
      const info = await onFetchTokenInfo(targetAddr, presetMeta);
      setTokenInfo(info);
    } catch (err) {
      setTokenInfo(null);
      setTransferNotice({
        text: formatWalletError(err, 'Failed to read ERC-20 token balance.'),
        isError: true
      });
    } finally {
      setCheckingToken(false);
    }
  };

  const handleSweepToken = async () => {
    if (!onSendTokenTransfer || !tokenInfo) return;
    const cleanDest = normalizeWalletAddressInput(transferDestInput);
    setTransferNotice(null);
    setSendingToken(true);
    try {
      const res = await onSendTokenTransfer({
        to: cleanDest,
        tokenAddress: tokenInfo.address,
        amountRaw: tokenInfo.balanceRaw,
        symbol: tokenInfo.symbol,
        amountFormatted: tokenInfo.balanceFormatted
      });
      setTransferNotice({
        text: `Swept ${tokenInfo.balanceFormatted} ${tokenInfo.symbol} to destination!`,
        txHash: res.txHash,
        explorerTxUrl: res.explorerTxUrl
      });
      setRecentTransfers((prev) => [
        {
          id: `tok-${Date.now()}`,
          summary: `${tokenInfo.balanceFormatted} ${tokenInfo.symbol} → ${shortenWalletAddress(cleanDest, 5, 4)}`,
          txHash: res.txHash,
          explorerTxUrl: res.explorerTxUrl,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        },
        ...prev.slice(0, 4)
      ]);
      // Refresh both ERC-20 token balance and native gas balance after send
      void handleCheckToken(tokenInfo.address, {
        symbol: tokenInfo.symbol,
        decimals: tokenInfo.decimals
      });
      onRefreshBalance();
    } catch (err) {
      setTransferNotice({
        text: formatWalletError(err, 'Token transfer canceled or rejected.'),
        isError: true
      });
    } finally {
      setSendingToken(false);
    }
  };

  const handleSaveSeedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seedPhraseInput.trim()) return;
    setSavingSeed(true);
    try {
      const { entries, entry } = await saveSeedEntryToVault({
        label: seedLabelInput,
        network: seedNetworkInput,
        phrase: seedPhraseInput,
        passphrase: seedPassphraseInput,
        sourcePath: seedSourcePathInput || undefined
      });
      setSeedEntries(entries);

      let extraMsg = '';
      if (alsoSaveToVfs) {
        const vfsRes = saveSeedEntryToVfsFile(fs, entry);
        if (vfsRes.error) {
          extraMsg = ` (VFS write warning: ${vfsRes.error})`;
        } else {
          setFs(vfsRes.fs);
          extraMsg = ` & backed up to ${vfsRes.filePath}`;
        }
      }

      setSeedLabelInput('');
      setSeedPhraseInput('');
      setSeedPassphraseInput('');
      setSeedSourcePathInput('');
      setShowAddSeedForm(false);
      showTimedSeedNotice(
        `Saved "${entry.label}"${entry.encrypted ? ' (AES-256-GCM encrypted)' : ''}${extraMsg}`
      );
    } catch (err) {
      showTimedSeedNotice(
        err instanceof Error ? err.message : 'Failed to save seed phrase.',
        true
      );
    } finally {
      setSavingSeed(false);
    }
  };

  const handleCaptureScanHit = (hit: SeedScanHit) => {
    setSeedLabelInput(
      hit.sourcePath
        ? `${hit.sourcePath.split('/').pop() || 'Wallet'} Seed`
        : 'Terminal Seed Backup'
    );
    setSeedNetworkInput(
      /eth|erc|evm/i.test(hit.sourceLabel)
        ? 'Ethereum / EVM'
        : /sol/i.test(hit.sourceLabel)
        ? 'Solana'
        : 'Bitcoin'
    );
    setSeedPhraseInput(hit.matchedPhrase || hit.previewLine);
    setSeedSourcePathInput(hit.sourcePath || hit.sourceLabel);
    setShowAddSeedForm(true);
  };

  const handleToggleRevealSeed = async (entry: SavedSeedEntry) => {
    if (revealedPhrases[entry.id]) {
      setRevealedPhrases((prev) => {
        const next = { ...prev };
        delete next[entry.id];
        return next;
      });
      return;
    }

    if (!entry.encrypted) {
      setRevealedPhrases((prev) => ({ ...prev, [entry.id]: entry.phrase || '' }));
      return;
    }

    setUnlockTargetId(entry.id);
    setUnlockPassphrase('');
  };

  const handleUnlockSubmit = async (entry: SavedSeedEntry) => {
    try {
      const plain = await decryptSeedEntry(entry, unlockPassphrase);
      setRevealedPhrases((prev) => ({ ...prev, [entry.id]: plain }));
      setUnlockTargetId(null);
      setUnlockPassphrase('');
    } catch (err) {
      showTimedSeedNotice(
        err instanceof Error ? err.message : 'Incorrect passphrase.',
        true
      );
    }
  };

  const handleCopySeedEntry = async (entry: SavedSeedEntry) => {
    const plain = entry.encrypted ? revealedPhrases[entry.id] : entry.phrase;
    if (!plain) {
      setUnlockTargetId(entry.id);
      setUnlockPassphrase('');
      showTimedSeedNotice('Unlock encrypted seed phrase before copying.', true);
      return;
    }
    await copyDataToClipboard(plain, `Seed: ${entry.label}`);
    setCopiedSeedId(entry.id);
    setTimeout(() => setCopiedSeedId((prev) => (prev === entry.id ? null : prev)), 1800);
  };

  const handleSaveEntryToVfs = (entry: SavedSeedEntry) => {
    const res = saveSeedEntryToVfsFile(fs, entry);
    if (res.error) {
      showTimedSeedNotice(res.error, true);
      return;
    }
    setFs(res.fs);
    showTimedSeedNotice(`Saved backup file to ${res.filePath}`);
  };

  const electrumSweepCmd = btcDestInput.trim()
    ? `electrum payto "${btcDestInput.trim()}" !`
    : 'electrum payto <YOUR_BTC_DESTINATION_ADDRESS> !';

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        id="connect-wallet-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-wallet-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between gap-3 bg-neutral-900/95">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-950 border border-emerald-700/60 flex items-center justify-center text-emerald-400 shrink-0">
              {modalTab === 'seeds' ? (
                <KeyRound size={16} />
              ) : modalTab === 'transfer' ? (
                <Send size={16} />
              ) : (
                <Wallet size={16} />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="connect-wallet-modal-title"
                className="text-sm font-bold text-neutral-100 truncate"
              >
                {modalTab === 'seeds'
                  ? 'Seed Phrase Search & Local Vault'
                  : modalTab === 'transfer'
                  ? 'Transfer Funds (MetaMask & EVM Sweep)'
                  : connectedWallet
                  ? 'Connected Wallet & MetaMask Hub'
                  : 'Connect Wallet & Add MetaMask'}
              </h2>
              <p className="text-[11px] text-neutral-400 truncate">
                {modalTab === 'seeds'
                  ? 'Search VFS files, logs, and saved backups — save locally with optional AES-256-GCM encryption'
                  : modalTab === 'transfer'
                  ? 'Send partial amounts or sweep ERC-20 tokens & native balances directly via MetaMask'
                  : 'MetaMask (EIP-6963 / Multi-Account) · Solana · Bitcoin Extensions & Watch-Only'}
              </p>
            </div>
          </div>

          <button
            type="button"
            id="connect-wallet-close-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close wallet dialog"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal View Switcher */}
        <div className="px-5 py-2.5 border-b border-neutral-800 bg-neutral-950/60 flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="wallet-modal-tab-connect"
            onClick={() => setModalTab('connect')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              modalTab === 'connect'
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-900 text-neutral-300 hover:text-white border border-neutral-800'
            }`}
          >
            <Wallet size={13} />
            <span>Connect &amp; MetaMask</span>
          </button>
          <button
            type="button"
            id="wallet-modal-tab-transfer"
            onClick={() => setModalTab('transfer')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              modalTab === 'transfer'
                ? 'bg-orange-600 text-white'
                : 'bg-neutral-900 text-neutral-300 hover:text-white border border-neutral-800'
            }`}
          >
            <Send size={13} />
            <span>Transfer Funds</span>
          </button>
          <button
            type="button"
            id="wallet-modal-tab-seeds"
            onClick={() => setModalTab('seeds')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              modalTab === 'seeds'
                ? 'bg-amber-600 text-white'
                : 'bg-neutral-900 text-neutral-300 hover:text-white border border-neutral-800'
            }`}
          >
            <KeyRound size={13} />
            <span>Seed Search &amp; Vault</span>
            <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-black/25">
              {seedEntries.length}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {modalTab === 'connect' ? (
            <>
              {walletError && (
                <div
                  id="connect-wallet-error-banner"
                  className="rounded-xl bg-rose-950/60 border border-rose-700/60 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2"
                >
                  <AlertTriangle size={14} className="text-rose-400 shrink-0 mt-0.5" />
                  <span className="break-words">{walletError}</span>
                </div>
              )}

              {connectedWallet ? (
                <div className="space-y-4">
                  {/* Active Account Summary */}
                  <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-neutral-300 flex items-center gap-1.5">
                        <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                        <span className="font-semibold text-neutral-100">
                          {connectedWallet.providerName}
                        </span>
                        <span aria-hidden="true" className="text-neutral-600">·</span>
                        <span className="text-neutral-400">{connectedWallet.chainLabel}</span>
                        {connectedWallet.isWatchOnly && (
                          <>
                            <span aria-hidden="true" className="text-neutral-600">·</span>
                            <span className="text-amber-300">Read-only</span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {connectedWallet.isWatchOnly && metaMaskProvider && (
                          <button
                            type="button"
                            id="wallet-upgrade-metamask-btn"
                            onClick={() => onConnectProvider(metaMaskProvider)}
                            disabled={Boolean(connectingProviderId)}
                            className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                            title="Connect live MetaMask extension to unlock transaction signing"
                          >
                            <Wallet size={12} />
                            <span>
                              {connectingProviderId === metaMaskProvider.id
                                ? 'Check MetaMask…'
                                : 'Upgrade to Live MetaMask'}
                            </span>
                          </button>
                        )}
                        {connectedWallet.ecosystem === 'evm' &&
                          !connectedWallet.isWatchOnly &&
                          onRequestMetaMaskAccounts && (
                            <button
                              type="button"
                              id="wallet-select-accounts-btn"
                              onClick={() => void handleRequestAccountsClick()}
                              disabled={requestingAccounts}
                              className="px-2.5 py-1 rounded-lg bg-orange-950/70 hover:bg-orange-900/80 disabled:opacity-60 text-orange-200 border border-orange-700/60 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                              title="Add or switch authorized MetaMask accounts"
                            >
                              <Users size={12} />
                              <span>{requestingAccounts ? 'Opening MetaMask…' : 'Switch / Add Account'}</span>
                            </button>
                          )}
                        <button
                          type="button"
                          id="wallet-toggle-switcher-btn"
                          onClick={() => setShowWatchSwitcher((prev) => !prev)}
                          className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          {showWatchSwitcher ? 'Hide Switcher' : 'Link Another'}
                        </button>
                        <button
                          type="button"
                          id="wallet-disconnect-btn"
                          onClick={onDisconnect}
                          className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-rose-950 text-neutral-300 hover:text-rose-200 border border-neutral-700 hover:border-rose-700/70 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          <LogOut size={12} />
                          <span>{connectedWallet.isWatchOnly ? 'Unlink' : 'Disconnect'}</span>
                        </button>
                      </div>
                    </div>

                    {connectedWallet.isWatchOnly && !metaMaskProvider && (
                      <div className="rounded-lg bg-orange-950/30 border border-orange-700/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-orange-200">
                          {inIframe
                            ? 'Read-only preview inside frame — open in a standalone tab or MetaMask Mobile to sign transactions.'
                            : 'Read-only Watch mode — connect a browser wallet extension or use MetaMask Mobile to sign.'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {inIframe && typeof window !== 'undefined' && (
                            <>
                              <a
                                href={window.location.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1"
                              >
                                <ExternalLink size={11} />
                                <span>Open in New Tab</span>
                              </a>
                              <button
                                type="button"
                                onClick={async () => {
                                  await copyDataToClipboard(window.location.href, 'App URL');
                                  setCopiedAppUrl(true);
                                  setTimeout(() => setCopiedAppUrl(false), 1800);
                                }}
                                className="px-2 py-1 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedAppUrl ? (
                                  <Check size={11} className="text-emerald-400" />
                                ) : (
                                  <Copy size={11} />
                                )}
                                <span>{copiedAppUrl ? 'Copied' : 'Copy URL'}</span>
                              </button>
                            </>
                          )}
                          <a
                            href={metaMaskDeepLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white font-semibold inline-flex items-center gap-1"
                          >
                            <Smartphone size={11} />
                            <span>MetaMask Mobile</span>
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Multi-Account Switcher if MetaMask exposed >1 account */}
                    {connectedWallet.accounts && connectedWallet.accounts.length > 1 && onSelectAccount && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] text-neutral-400 flex items-center justify-between">
                          <span>Authorized Accounts ({connectedWallet.accounts.length})</span>
                          <span>Click to switch active sender</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {connectedWallet.accounts.map((acct, idx) => {
                            const active = acct.toLowerCase() === connectedWallet.address.toLowerCase();
                            const acctBal = connectedWallet.accountBalances?.[acct.toLowerCase()];
                            return (
                              <button
                                key={acct}
                                type="button"
                                onClick={() => onSelectAccount(acct)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-mono border cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-emerald-600/20 text-emerald-200 border-emerald-500/70'
                                    : 'bg-neutral-900 text-neutral-400 hover:text-white border-neutral-800'
                                }`}
                              >
                                #{idx + 1} {shortenWalletAddress(acct, 5, 4)}
                                {acctBal ? ` · ${acctBal} ${connectedWallet.nativeSymbol}` : ''}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Address Row */}
                    <div className="flex items-center justify-between gap-2 bg-neutral-900/70 border border-neutral-800 rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-[10px] text-neutral-400">Account Address</div>
                        <div
                          id="connected-wallet-address"
                          className="font-mono text-xs text-neutral-100 truncate"
                          title={connectedWallet.address}
                        >
                          {connectedWallet.address}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const res = saveWalletTarget({
                              label: connectedWallet.providerName,
                              address: connectedWallet.address,
                              isMetaMask: /metamask/i.test(connectedWallet.providerName)
                            });
                            setSavedTargets(res.targets);
                            setMmManualNotice({
                              text: `Saved ${shortenWalletAddress(connectedWallet.address)} to Saved Wallets.`
                            });
                          }}
                          className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-orange-300 border border-neutral-700 cursor-pointer"
                          title="Save address to Address Book for quick transfers"
                        >
                          <BookmarkPlus size={12} />
                        </button>
                        <button
                          type="button"
                          id="wallet-copy-address-btn"
                          onClick={handleCopyAddress}
                          className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {copiedAddr ? (
                            <Check size={12} className="text-emerald-400" />
                          ) : (
                            <Copy size={12} />
                          )}
                          <span>{copiedAddr ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Live Balance Row + Primary Transfer Over CTA */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="space-y-0.5">
                        <div className="text-[11px] text-neutral-400">Live On-Chain Balance</div>
                        <div
                          id="connected-wallet-balance"
                          className="text-lg font-bold font-mono tabular-nums text-emerald-300"
                        >
                          {connectedWallet.balanceLoading
                            ? 'Fetching…'
                            : connectedWallet.balanceFormatted !== null
                            ? `${connectedWallet.balanceFormatted} ${connectedWallet.nativeSymbol}`
                            : 'Unavailable'}
                        </div>
                        {connectedWallet.balanceError && (
                          <div className="text-[11px] text-amber-300">
                            {connectedWallet.balanceError}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          id="wallet-refresh-balance-btn"
                          onClick={onRefreshBalance}
                          disabled={connectedWallet.balanceLoading}
                          className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw
                            size={12}
                            className={connectedWallet.balanceLoading ? 'animate-spin' : ''}
                          />
                          <span>Refresh</span>
                        </button>
                        <button
                          type="button"
                          id="wallet-open-transfer-btn"
                          onClick={() => setModalTab('transfer')}
                          className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
                        >
                          <Send size={12} />
                          <span>Transfer Everything Over</span>
                        </button>
                      </div>
                    </div>
                    {/* Multi-Chain Funded Discovery Notice */}
                    {connectedWallet.ecosystem === 'evm' &&
                      connectedWallet.chainBalances &&
                      connectedWallet.chainBalances.some((b) => {
                        try {
                          return (
                            b.chainId.toLowerCase() !== (connectedWallet.chainId || '0x1').toLowerCase() &&
                            BigInt(b.balanceWeiStr) > 0n
                          );
                        } catch {
                          return false;
                        }
                      }) && (
                        <div className="rounded-lg bg-emerald-950/35 border border-emerald-700/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-emerald-200">
                            Funds found on other EVM chains:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {connectedWallet.chainBalances
                              .filter((b) => {
                                try {
                                  return (
                                    b.chainId.toLowerCase() !==
                                      (connectedWallet.chainId || '0x1').toLowerCase() &&
                                    BigInt(b.balanceWeiStr) > 0n
                                  );
                                } catch {
                                  return false;
                                }
                              })
                              .map((b) => (
                                <button
                                  key={b.chainId}
                                  type="button"
                                  onClick={() => onSwitchEvmChain(b.chainId)}
                                  className="px-2 py-0.5 rounded bg-emerald-900/70 hover:bg-emerald-800 text-emerald-100 border border-emerald-600/60 font-mono text-[10px] font-semibold cursor-pointer"
                                >
                                  {b.chainName}: {b.balanceFormatted} {b.symbol}
                                </button>
                              ))}
                          </div>
                        </div>
                      )}
                  </div>

                  {/* EVM Chain Switcher (works for both live MetaMask & Watch-Only RPC balance/CLI queries) */}
                  {connectedWallet.ecosystem === 'evm' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-neutral-200">
                          Switch EVM Network
                        </span>
                        <span className="text-[10px] text-neutral-500">
                          {connectedWallet.isWatchOnly
                            ? 'Updates live RPC balance & $EVM_RPC_URL'
                            : 'Auto-adds chain to MetaMask if missing'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.values(EVM_SUPPORTED_CHAINS).map((chain) => {
                          const active =
                            connectedWallet.chainId?.toLowerCase() === chain.chainId.toLowerCase();
                          const chainEntry = connectedWallet.chainBalances?.find(
                            (b) => b.chainId.toLowerCase() === chain.chainId.toLowerCase()
                          );
                          let hasFunds = false;
                          if (chainEntry) {
                            try {
                              hasFunds = BigInt(chainEntry.balanceWeiStr) > 0n;
                            } catch {}
                          }
                          return (
                            <button
                              key={chain.chainId}
                              type="button"
                              onClick={() => onSwitchEvmChain(chain.chainId)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                                active
                                  ? 'bg-emerald-600 text-white border-emerald-500'
                                  : hasFunds
                                  ? 'bg-emerald-950/50 text-emerald-200 hover:text-white border-emerald-700/60 hover:border-emerald-500'
                                  : 'bg-neutral-950 text-neutral-300 hover:text-white border-neutral-800 hover:border-neutral-700'
                              }`}
                            >
                              <span>{chain.name}</span>
                              {hasFunds && chainEntry && (
                                <span
                                  className={`font-mono text-[10px] ${
                                    active ? 'text-emerald-100' : 'text-emerald-400'
                                  }`}
                                >
                                  ({chainEntry.balanceFormatted})
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Sign Challenge Message */}
                  {!connectedWallet.isWatchOnly && (
                    <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-3.5 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200">
                        <KeyRound size={13} className="text-indigo-400" />
                        <span>Sign Verification Message</span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="wallet-sign-message-input"
                          type="text"
                          value={signInput}
                          onChange={(e) => setSignInput(e.target.value)}
                          placeholder="Message to sign with wallet..."
                          className="flex-1 bg-neutral-900 border border-neutral-800 focus:border-indigo-500 rounded-lg px-3 py-1.5 text-xs font-mono text-neutral-100 outline-none"
                        />
                        <button
                          type="button"
                          id="wallet-sign-message-btn"
                          onClick={() => onSignChallenge(signInput)}
                          disabled={signing || !signInput.trim()}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {signing ? 'Waiting for Wallet…' : 'Sign Message'}
                        </button>
                      </div>

                      {connectedWallet.lastSignature && (
                        <div className="rounded-lg bg-neutral-900 border border-neutral-800 p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-emerald-300 font-medium">
                            <span>Signature Verified</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopySignature(connectedWallet.lastSignature!.signature)
                              }
                              className="text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedSig ? <Check size={11} /> : <Copy size={11} />}
                              <span>{copiedSig ? 'Copied' : 'Copy Sig'}</span>
                            </button>
                          </div>
                          <div className="font-mono text-[10px] text-neutral-400 break-all">
                            {connectedWallet.lastSignature.signature}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Terminal & Workflow Integration Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      id="wallet-log-terminal-btn"
                      onClick={onLogWalletToTerminal}
                      className="px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <TermIcon size={13} className="text-emerald-400" />
                      <span>Log to Terminal</span>
                    </button>
                    <button
                      type="button"
                      id="wallet-use-in-workflows-btn"
                      onClick={() => {
                        onUseInWorkflows(connectedWallet.address);
                        onClose();
                      }}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Edit3 size={13} />
                      <span>Use {shortenWalletAddress(connectedWallet.address)} in Workflows</span>
                    </button>
                  </div>

                  {showWatchSwitcher && (
                    <form
                      onSubmit={handleWatchOnlySubmit}
                      className="rounded-xl bg-neutral-950 border border-emerald-700/40 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-neutral-100">
                          Switch or Link Another Address
                        </span>
                        {watchValidation && (
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                              watchValidation.valid
                                ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                                : 'bg-rose-950/70 text-rose-300 border-rose-700/60'
                            }`}
                          >
                            {watchValidation.valid
                              ? `✓ ${watchValidation.networkLabel}`
                              : 'Invalid address'}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-7 flex">
                          <input
                            type="text"
                            value={watchInput}
                            onChange={(e) => setWatchInput(e.target.value)}
                            placeholder="0x..., bc1q..., or Solana address"
                            spellCheck={false}
                            className="flex-1 min-w-0 bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-l-lg px-3 py-1.5 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handlePasteWatchAddress()}
                            className="px-2.5 py-1.5 rounded-r-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-l-0 border-neutral-800 text-[11px] font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                            title="Paste wallet address from clipboard"
                          >
                            <Clipboard size={11} />
                            <span>Paste</span>
                          </button>
                        </div>
                        <input
                          type="text"
                          value={mmManualLabel}
                          onChange={(e) => setMmManualLabel(e.target.value)}
                          placeholder="Label (optional)"
                          className="sm:col-span-3 bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!watchInput.trim() || Boolean(watchValidation && !watchValidation.valid)}
                          className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          Switch
                        </button>
                      </div>
                      {watchValidation && !watchValidation.valid && (
                        <div className="text-[11px] text-rose-300 leading-snug">
                          {watchValidation.reason}
                        </div>
                      )}
                      {savedTargets.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] text-neutral-500">Saved:</span>
                          {savedTargets.map((target) => (
                            <button
                              key={target.id}
                              type="button"
                              onClick={() => {
                                setShowWatchSwitcher(false);
                                onConnectWatchOnly(target.address, target.label);
                              }}
                              className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-emerald-950/60 text-neutral-200 hover:text-emerald-200 border border-neutral-800 hover:border-emerald-700/60 text-[10px] font-mono cursor-pointer"
                            >
                              {target.label} ({shortenWalletAddress(target.address, 4, 4)})
                            </button>
                          ))}
                        </div>
                      )}
                    </form>
                  )}
                </div>
              ) : (
                <>
                  {/* Option 1: Live MetaMask / Browser Extension Connect */}
                  <div
                    id="metamask-spotlight-card"
                    className="rounded-xl bg-gradient-to-br from-orange-950/50 via-neutral-950 to-neutral-950 border border-orange-600/40 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-orange-600/20 border border-orange-500/50 flex items-center justify-center text-orange-300 shrink-0 font-bold text-sm">
                          MM
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-xs font-bold text-neutral-100">
                              {metaMaskProvider ? 'Connect MetaMask Extension' : '1. Connect Live MetaMask'}
                            </h3>
                            {metaMaskProvider && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/60">
                                Ready
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-neutral-400">
                            {metaMaskProvider
                              ? 'Sign messages, switch chains, and authorize transfers from MetaMask.'
                              : inIframe
                              ? 'Browser extensions cannot inject inside embedded preview frames — open in a new tab or use MetaMask Mobile.'
                              : 'Open MetaMask Mobile or install the browser extension to sign transactions.'}
                          </p>
                        </div>
                      </div>

                      {metaMaskProvider && (
                        <button
                          type="button"
                          id="metamask-quick-connect-btn"
                          onClick={() => onConnectProvider(metaMaskProvider)}
                          disabled={Boolean(connectingProviderId)}
                          className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                        >
                          <Wallet size={13} />
                          <span>
                            {connectingProviderId === metaMaskProvider.id
                              ? 'Check MetaMask Popup…'
                              : 'Connect MetaMask'}
                          </span>
                        </button>
                      )}
                    </div>

                    {connectingProviderId && (
                      <div className="rounded-lg bg-amber-950/50 border border-amber-700/50 px-3 py-2 text-[11px] text-amber-200">
                        Waiting for wallet approval — if no popup appeared, click the wallet extension icon in your browser toolbar.
                      </div>
                    )}

                    {!metaMaskProvider && (
                      <div className="flex flex-wrap items-center gap-2">
                        {inIframe && typeof window !== 'undefined' && (
                          <>
                            <a
                              href={window.location.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm"
                            >
                              <ExternalLink size={12} />
                              <span>Open in New Tab (Live MetaMask)</span>
                            </a>
                            <button
                              type="button"
                              onClick={async () => {
                                await copyDataToClipboard(window.location.href, 'App URL');
                                setCopiedAppUrl(true);
                                setTimeout(() => setCopiedAppUrl(false), 1800);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {copiedAppUrl ? (
                                <Check size={12} className="text-emerald-400" />
                              ) : (
                                <Copy size={12} />
                              )}
                              <span>{copiedAppUrl ? 'URL Copied' : 'Copy URL'}</span>
                            </button>
                          </>
                        )}
                        <a
                          href={metaMaskDeepLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-orange-600/90 hover:bg-orange-500 text-white text-[11px] font-semibold inline-flex items-center gap-1.5"
                        >
                          <Smartphone size={12} />
                          <span>MetaMask Mobile</span>
                        </a>
                        {!inIframe && (
                          <a
                            href="https://metamask.io/download/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-700 text-[11px] font-medium inline-flex items-center gap-1.5"
                          >
                            <Download size={12} />
                            <span>Install MetaMask</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Option 2: Unified Paste & Link Public Address (Works Everywhere) */}
                  <form
                    onSubmit={handleWatchOnlySubmit}
                    className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold text-neutral-100">
                          {metaMaskProvider
                            ? 'Or Link Any Public Address (Watch-Only / Destination)'
                            : '2. Quick-Link Any Wallet Address (Works Immediately)'}
                        </h3>
                        <p className="text-[11px] text-neutral-400">
                          Paste any EVM/MetaMask (<code className="font-mono text-neutral-300">0x...</code>), Bitcoin, or Solana address to inspect live balances and set <code className="font-mono text-emerald-300">$WALLET</code>.
                        </p>
                      </div>
                      {watchValidation && (
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                            watchValidation.valid
                              ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                              : 'bg-rose-950/70 text-rose-300 border-rose-700/60'
                          }`}
                        >
                          {watchValidation.valid
                            ? `✓ ${watchValidation.networkLabel}`
                            : 'Invalid address'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-7 flex">
                        <input
                          id="wallet-watch-address-input"
                          type="text"
                          value={watchInput}
                          onChange={(e) => setWatchInput(e.target.value)}
                          placeholder="0x..., bc1q..., or Solana address"
                          spellCheck={false}
                          className="flex-1 min-w-0 bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-l-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                        />
                        <button
                          type="button"
                          id="wallet-watch-paste-btn"
                          onClick={() => void handlePasteWatchAddress()}
                          className="px-2.5 py-2 rounded-r-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-l-0 border-neutral-800 text-[11px] font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                          title="Paste address from clipboard"
                        >
                          <Clipboard size={12} />
                          <span>Paste</span>
                        </button>
                      </div>
                      <input
                        id="metamask-quick-label-input"
                        type="text"
                        value={mmManualLabel}
                        onChange={(e) => setMmManualLabel(e.target.value)}
                        placeholder="Label (optional)"
                        className="sm:col-span-3 bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-lg px-2.5 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                      />
                      <button
                        type="submit"
                        id="wallet-watch-connect-btn"
                        disabled={!watchInput.trim() || Boolean(watchValidation && !watchValidation.valid)}
                        className="sm:col-span-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        Link
                      </button>
                    </div>

                    {watchValidation && !watchValidation.valid && (
                      <div className="text-[11px] text-rose-300 leading-snug">
                        {watchValidation.reason}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-[11px] text-neutral-400 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={saveWatchToBook}
                          onChange={(e) => setSaveWatchToBook(e.target.checked)}
                          className="rounded border-neutral-700 bg-neutral-900 text-emerald-500"
                        />
                        <span>Save to Saved Wallets for quick transfers</span>
                      </label>

                      {watchValidation?.valid && watchValidation.network === 'ethereum' && (
                        <button
                          type="button"
                          id="metamask-quick-save-btn"
                          onClick={() =>
                            handleSaveMetaMaskTarget(
                              watchInput,
                              mmManualLabel || 'MetaMask Destination',
                              false
                            )
                          }
                          className="text-[11px] text-orange-300 hover:text-orange-200 underline cursor-pointer"
                        >
                          Save as transfer destination only
                        </button>
                      )}
                    </div>

                    {mmManualNotice && (
                      <div
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] border ${
                          mmManualNotice.isError
                            ? 'bg-rose-950/60 border-rose-700/60 text-rose-200'
                            : 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
                        }`}
                      >
                        {mmManualNotice.text}
                      </div>
                    )}
                  </form>

                  {/* Saved Wallet & MetaMask Address Book */}
                  {savedTargets.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-neutral-200">
                          Saved Wallets ({savedTargets.length})
                        </h3>
                        <span className="text-[10px] text-neutral-500">One-click link</span>
                      </div>
                      <div className="space-y-1.5">
                        {savedTargets.map((target) => (
                          <div
                            key={target.id}
                            className="rounded-xl bg-neutral-950 border border-neutral-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-neutral-100 truncate">
                                  {target.label}
                                </span>
                                {target.isMetaMask && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-700/50">
                                    MetaMask
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-neutral-400 truncate">
                                {target.address}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onConnectWatchOnly(target.address, target.label)}
                                className="px-2.5 py-1 rounded bg-emerald-950/70 hover:bg-emerald-700 text-emerald-200 hover:text-white border border-emerald-700/60 text-[10px] font-semibold cursor-pointer"
                              >
                                Link Account
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTransferDestInput(target.address);
                                  setModalTab('transfer');
                                }}
                                className="px-2 py-1 rounded bg-orange-950/70 hover:bg-orange-900 text-orange-200 border border-orange-700/60 text-[10px] font-semibold cursor-pointer"
                              >
                                Transfer Here
                              </button>
                              <button
                                type="button"
                                onClick={() => setSavedTargets(removeSavedWalletTarget(target.id))}
                                className="p-1 rounded bg-neutral-900 hover:bg-rose-950 text-neutral-400 hover:text-rose-300 border border-neutral-800 cursor-pointer"
                                aria-label={`Remove ${target.label}`}
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Other Injected Browser Wallet Extensions */}
                  {discoveredProviders.filter((p) => !isMetaMaskProvider(p)).length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-neutral-200">
                          Other Detected Browser Wallets
                        </h3>
                        <button
                          type="button"
                          id="wallet-rescan-providers-btn"
                          onClick={onRefreshDiscovery}
                          disabled={discovering}
                          className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RefreshCw size={11} className={discovering ? 'animate-spin' : ''} />
                          <span>Rescan</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {discoveredProviders
                          .filter((p) => !isMetaMaskProvider(p))
                          .map((provider) => {
                            const isConnecting = connectingProviderId === provider.id;
                            return (
                              <button
                                key={provider.id}
                                type="button"
                                onClick={() => onConnectProvider(provider)}
                                disabled={Boolean(connectingProviderId)}
                                className="p-3 rounded-xl bg-neutral-950 hover:bg-neutral-800/80 border border-neutral-800 hover:border-emerald-600/60 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-60"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {provider.icon ? (
                                    <img
                                      src={provider.icon}
                                      alt=""
                                      className="w-6 h-6 rounded shrink-0"
                                    />
                                  ) : (
                                    <div className="w-6 h-6 rounded bg-neutral-900 border border-neutral-700 flex items-center justify-center text-emerald-400 shrink-0">
                                      <Wallet size={13} />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-neutral-100 truncate">
                                      {provider.name}
                                    </div>
                                    <div className="text-[10px] text-emerald-400">
                                      {isConnecting ? 'Check wallet popup…' : provider.ecosystem.toUpperCase()}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[11px] font-semibold text-emerald-300 shrink-0">
                                  Connect
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {discoveredProviders.length === 0 && (
                    <div className="flex items-center justify-between text-[11px] text-neutral-500 px-1">
                      <span>Installed a wallet extension? Click Rescan to detect it.</span>
                      <button
                        type="button"
                        id="wallet-rescan-empty-btn"
                        onClick={onRefreshDiscovery}
                        disabled={discovering}
                        className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw size={11} className={discovering ? 'animate-spin' : ''} />
                        <span>Rescan</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          ) : modalTab === 'transfer' ? (
            /* Transfer Everything Over Panel — Guided 3-Step Flow + All-in-One Toggle */
            <div id="wallet-transfer-panel" className="space-y-4">
              {transferNotice && (
                <div
                  id="wallet-transfer-notice"
                  className={`rounded-xl px-3.5 py-2.5 text-xs border space-y-1 ${
                    transferNotice.isError
                      ? 'bg-rose-950/60 border-rose-700/60 text-rose-200'
                      : 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="break-words font-medium">{transferNotice.text}</span>
                    <button
                      type="button"
                      onClick={() => setTransferNotice(null)}
                      className="p-0.5 text-neutral-300 hover:text-white cursor-pointer shrink-0"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  {transferNotice.txHash && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono">
                      <span className="text-neutral-300 truncate max-w-xs">
                        Tx: {transferNotice.txHash}
                      </span>
                      {transferNotice.explorerTxUrl && (
                        <a
                          href={transferNotice.explorerTxUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 underline"
                        >
                          <span>View on Explorer</span>
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Stepper Bar + Guided/All View Toggle */}
              <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-2.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-semibold text-neutral-300">
                    MetaMask Transfer Guide
                  </span>
                  <button
                    type="button"
                    id="transfer-view-mode-toggle"
                    onClick={() =>
                      setTransferViewMode((prev) => (prev === 'guided' ? 'all' : 'guided'))
                    }
                    className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 text-[10px] font-semibold cursor-pointer transition-colors"
                  >
                    {transferViewMode === 'guided' ? 'Show All Steps' : 'Switch to Guided Steps'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    {
                      step: 1 as const,
                      title: '1. Source Wallet',
                      subtitle: connectedWallet
                        ? `${connectedWallet.chainLabel}`
                        : 'Connect & Network',
                      complete: isStep1Complete
                    },
                    {
                      step: 2 as const,
                      title: '2. Destination',
                      subtitle: isStep2Complete
                        ? shortenWalletAddress(transferDestInput.trim(), 4, 4)
                        : 'MetaMask 0x...',
                      complete: isStep2Complete
                    },
                    {
                      step: 3 as const,
                      title: '3. Send Funds',
                      subtitle:
                        transferAssetTab === 'tokens'
                          ? 'ERC-20 Tokens'
                          : `${connectedWallet?.nativeSymbol || 'ETH'} Sweep`,
                      complete: isStep3Complete
                    }
                  ].map((item) => {
                    const isCurrent =
                      transferViewMode === 'guided' && transferStep === item.step;
                    return (
                      <button
                        key={item.step}
                        type="button"
                        id={`transfer-step-tab-${item.step}`}
                        onClick={() => {
                          setTransferViewMode('guided');
                          setTransferStep(item.step);
                        }}
                        className={`text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-orange-950/50 border-orange-500/80 text-white'
                            : item.complete
                            ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-200 hover:bg-emerald-950/50'
                            : 'bg-neutral-900/70 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:border-neutral-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold truncate">{item.title}</span>
                          {item.complete && (
                            <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] font-mono truncate opacity-80 mt-0.5">
                          {item.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STEP 1: Source Wallet & Network */}
              {(transferViewMode === 'all' || transferStep === 1) && (
                <div
                  id="transfer-step-panel-1"
                  className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
                        Step 1 · Source Wallet (Sending From)
                      </div>
                      {connectedWallet ? (
                        <div className="text-xs font-semibold text-neutral-100 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{connectedWallet.providerName}</span>
                          <span className="text-neutral-600">·</span>
                          <span className="font-mono text-emerald-300">
                            {shortenWalletAddress(connectedWallet.address, 6, 4)}
                          </span>
                          <span className="text-neutral-600">·</span>
                          <span className="text-neutral-300">{connectedWallet.chainLabel}</span>
                        </div>
                      ) : (
                        <div className="text-xs text-amber-300 mt-0.5">
                          Connect your source wallet to load balances and sign transfers.
                        </div>
                      )}
                    </div>

                    {connectedWallet ? (
                      <div className="flex items-center gap-2.5 shrink-0">
                        {connectedWallet.ecosystem === 'evm' &&
                          !connectedWallet.isWatchOnly &&
                          onRequestMetaMaskAccounts && (
                            <button
                              type="button"
                              onClick={() => void handleRequestAccountsClick()}
                              disabled={requestingAccounts}
                              className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              {requestingAccounts ? 'Opening…' : 'Switch Account'}
                            </button>
                          )}
                        <div className="text-right">
                          <div className="text-[10px] text-neutral-500">Available Balance</div>
                          <div className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                            {connectedWallet.balanceFormatted !== null
                              ? `${connectedWallet.balanceFormatted} ${connectedWallet.nativeSymbol}`
                              : '—'}
                          </div>
                        </div>
                      </div>
                    ) : evmProviders.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {evmProviders.map((prov) => (
                          <button
                            key={prov.id}
                            type="button"
                            onClick={() => onConnectProvider(prov)}
                            disabled={Boolean(connectingProviderId)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                              isMetaMaskProvider(prov)
                                ? 'bg-orange-600 hover:bg-orange-500 text-white'
                                : 'bg-emerald-700 hover:bg-emerald-600 text-white'
                            }`}
                          >
                            {connectingProviderId === prov.id
                              ? 'Check Popup…'
                              : `Connect ${prov.name}`}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {inIframe && typeof window !== 'undefined' && (
                          <>
                            <a
                              href={window.location.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <ExternalLink size={11} />
                              <span>Open in New Tab (MetaMask)</span>
                            </a>
                            <button
                              type="button"
                              onClick={async () => {
                                await copyDataToClipboard(window.location.href, 'App URL');
                                setCopiedAppUrl(true);
                                setTimeout(() => setCopiedAppUrl(false), 1800);
                              }}
                              className="px-2 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedAppUrl ? (
                                <Check size={11} className="text-emerald-400" />
                              ) : (
                                <Copy size={11} />
                              )}
                              <span>{copiedAppUrl ? 'Copied' : 'Copy URL'}</span>
                            </button>
                          </>
                        )}
                        <a
                          href={metaMaskDeepLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Smartphone size={11} />
                          <span>MetaMask Mobile</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setModalTab('connect')}
                          className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Link Address
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick inline account switcher or saved address linker inside Step 1 */}
                  {connectedWallet?.accounts && connectedWallet.accounts.length > 1 && onSelectAccount && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] text-neutral-500">Account:</span>
                      {connectedWallet.accounts.map((acct, idx) => {
                        const active = acct.toLowerCase() === connectedWallet.address.toLowerCase();
                        return (
                          <button
                            key={acct}
                            type="button"
                            onClick={() => onSelectAccount(acct)}
                            className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                              active
                                ? 'bg-emerald-600/25 text-emerald-200 border-emerald-500/70'
                                : 'bg-neutral-900 text-neutral-400 hover:text-white border-neutral-800'
                            }`}
                          >
                            #{idx + 1} {shortenWalletAddress(acct, 4, 4)}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!connectedWallet && savedTargets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-neutral-800/70">
                      <span className="text-[10px] text-neutral-500">Saved Accounts (Watch):</span>
                      {savedTargets.map((target) => (
                        <button
                          key={target.id}
                          type="button"
                          onClick={() => onConnectWatchOnly(target.address, target.label)}
                          className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-[10px] font-mono cursor-pointer"
                        >
                          {target.label} ({shortenWalletAddress(target.address, 4, 4)})
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Inline EVM Network Switcher right inside Transfer Funds (Live + Watch-Only) */}
                  {connectedWallet?.ecosystem === 'evm' && (
                    <div className="space-y-1.5 pt-2 border-t border-neutral-800/70">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] text-neutral-500 mr-1">Network:</span>
                        {Object.values(EVM_SUPPORTED_CHAINS).map((chain) => {
                          const active =
                            connectedWallet.chainId?.toLowerCase() === chain.chainId.toLowerCase();
                          const chainEntry = connectedWallet.chainBalances?.find(
                            (b) => b.chainId.toLowerCase() === chain.chainId.toLowerCase()
                          );
                          let hasFunds = false;
                          if (chainEntry) {
                            try {
                              hasFunds = BigInt(chainEntry.balanceWeiStr) > 0n;
                            } catch {}
                          }
                          return (
                            <button
                              key={chain.chainId}
                              type="button"
                              onClick={() => onSwitchEvmChain(chain.chainId)}
                              className={`px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer transition-colors flex items-center gap-1 ${
                                active
                                  ? 'bg-emerald-600 text-white border-emerald-500'
                                  : hasFunds
                                  ? 'bg-emerald-950/60 text-emerald-200 hover:text-white border-emerald-700/60'
                                  : 'bg-neutral-900 text-neutral-400 hover:text-white border-neutral-800'
                              }`}
                            >
                              <span>{chain.name}</span>
                              {hasFunds && chainEntry && (
                                <span className="font-mono text-[9px] text-emerald-300">
                                  {chainEntry.balanceFormatted}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {sweepEstimate &&
                        sweepEstimate.balanceWei === 0n &&
                        connectedWallet.chainBalances?.some((b) => {
                          try {
                            return (
                              b.chainId.toLowerCase() !==
                                (connectedWallet.chainId || '0x1').toLowerCase() &&
                              BigInt(b.balanceWeiStr) > 0n
                            );
                          } catch {
                            return false;
                          }
                        }) && (
                          <div className="text-[11px] text-emerald-300 flex flex-wrap items-center gap-1.5">
                            <span>0 on {connectedWallet.chainLabel} — switch to funded chain:</span>
                            {connectedWallet.chainBalances
                              .filter((b) => {
                                try {
                                  return (
                                    b.chainId.toLowerCase() !==
                                      (connectedWallet.chainId || '0x1').toLowerCase() &&
                                    BigInt(b.balanceWeiStr) > 0n
                                  );
                                } catch {
                                  return false;
                                }
                              })
                              .map((b) => (
                                <button
                                  key={b.chainId}
                                  type="button"
                                  onClick={() => onSwitchEvmChain(b.chainId)}
                                  className="px-2 py-0.5 rounded bg-emerald-900/70 hover:bg-emerald-800 text-emerald-100 border border-emerald-600/60 font-mono text-[10px] font-semibold cursor-pointer"
                                >
                                  {b.chainName} ({b.balanceFormatted} {b.symbol})
                                </button>
                              ))}
                          </div>
                        )}
                    </div>
                  )}

                  {connectedWallet?.isWatchOnly && (
                    <div className="rounded-lg bg-amber-950/40 border border-amber-700/50 px-3 py-2 text-[11px] text-amber-200 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Connected in <strong>Watch-Only</strong> mode.{' '}
                        {metaMaskProvider
                          ? 'Upgrade to your live MetaMask extension to sign & send.'
                          : inIframe
                          ? 'Open in a standalone browser tab or MetaMask Mobile to sign transfers.'
                          : 'Connect a live MetaMask extension or use MetaMask Mobile to authorize transfers.'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {metaMaskProvider ? (
                          <button
                            type="button"
                            onClick={() => onConnectProvider(metaMaskProvider)}
                            className="px-2.5 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                          >
                            Switch to Live MetaMask
                          </button>
                        ) : (
                          <>
                            {inIframe && typeof window !== 'undefined' && (
                              <>
                                <a
                                  href={window.location.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1"
                                >
                                  <ExternalLink size={11} />
                                  <span>Open in New Tab</span>
                                </a>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await copyDataToClipboard(window.location.href, 'App URL');
                                    setCopiedAppUrl(true);
                                    setTimeout(() => setCopiedAppUrl(false), 1800);
                                  }}
                                  className="px-2 py-1 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  {copiedAppUrl ? (
                                    <Check size={11} className="text-emerald-400" />
                                  ) : (
                                    <Copy size={11} />
                                  )}
                                  <span>{copiedAppUrl ? 'Copied' : 'Copy URL'}</span>
                                </button>
                              </>
                            )}
                            <a
                              href={metaMaskDeepLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white font-semibold inline-flex items-center gap-1"
                            >
                              <Smartphone size={11} />
                              <span>MetaMask Mobile</span>
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {connectedWallet?.ecosystem === 'bitcoin' && (
                    <div className="rounded-lg bg-neutral-900 border border-neutral-800 p-3 space-y-2 text-[11px]">
                      <div className="font-semibold text-amber-300">
                        Bitcoin → MetaMask Transfer Note
                      </div>
                      <p className="text-neutral-300 leading-relaxed">
                        Native Bitcoin (<span className="font-mono">bc1...</span> /{' '}
                        <span className="font-mono">1...</span>) runs on the Bitcoin UTXO blockchain,
                        not Ethereum (<span className="font-mono">0x...</span>). To move BTC into
                        MetaMask, send BTC to a bridge/exchange to receive{' '}
                        <span className="font-mono">WBTC</span> /{' '}
                        <span className="font-mono">cbBTC</span> on your{' '}
                        <span className="font-mono">0x...</span> address, or sweep to another BTC
                        address via Electrum:
                      </p>
                      <div className="flex flex-col sm:flex-row gap-1.5">
                        <input
                          type="text"
                          value={btcDestInput}
                          onChange={(e) => setBtcDestInput(e.target.value)}
                          placeholder="Target Bitcoin address (bc1q... or bridge deposit addr)"
                          spellCheck={false}
                          className="flex-1 bg-neutral-950 border border-neutral-800 rounded px-2.5 py-1 font-mono text-[11px] text-neutral-100 outline-none"
                        />
                        {onExecuteCommand && (
                          <button
                            type="button"
                            onClick={() => {
                              onExecuteCommand(electrumSweepCmd);
                              onClose();
                            }}
                            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-semibold whitespace-nowrap cursor-pointer"
                          >
                            Run Electrum Sweep
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {transferViewMode === 'guided' && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
                      <span className="text-[11px] text-neutral-400">
                        {isStep1Complete
                          ? 'Source wallet ready on ' + connectedWallet?.chainLabel
                          : 'Connect a live EVM wallet or continue to enter your destination.'}
                      </span>
                      <button
                        type="button"
                        id="transfer-step1-next-btn"
                        onClick={() => setTransferStep(2)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          isStep1Complete
                            ? 'bg-orange-600 hover:bg-orange-500 text-white'
                            : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                        }`}
                      >
                        <span>Next: Destination Address</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2: Destination MetaMask Address */}
              {(transferViewMode === 'all' || transferStep === 2) && (
                <div
                  id="transfer-step-panel-2"
                  className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="transfer-dest-address-input"
                      className="text-xs font-semibold text-neutral-200"
                    >
                      Step 2 · Destination MetaMask Address (0x...)
                    </label>
                    {destValidation && (
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                          connectedWallet &&
                          destValidation.valid &&
                          normalizeWalletAddressInput(transferDestInput).toLowerCase() ===
                            connectedWallet.address.toLowerCase()
                            ? 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                            : destValidation.valid && destValidation.network === 'ethereum'
                            ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                            : 'bg-rose-950/70 text-rose-300 border-rose-700/60'
                        }`}
                      >
                        {connectedWallet &&
                        destValidation.valid &&
                        normalizeWalletAddressInput(transferDestInput).toLowerCase() ===
                          connectedWallet.address.toLowerCase()
                          ? 'Same as source wallet'
                          : destValidation.valid && destValidation.network === 'ethereum'
                          ? `✓ ${destValidation.format}`
                          : destValidation.valid
                          ? `Requires EVM 0x... (detected ${destValidation.networkLabel})`
                          : 'Invalid address'}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-neutral-400">
                    Paste your MetaMask <span className="font-mono text-neutral-300">0x...</span>{' '}
                    address below or pick from your saved targets and authorized MetaMask accounts.
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1 flex">
                      <input
                        id="transfer-dest-address-input"
                        type="text"
                        value={transferDestInput}
                        onChange={(e) => setTransferDestInput(e.target.value)}
                        placeholder="0x... target MetaMask wallet address"
                        spellCheck={false}
                        className="flex-1 min-w-0 bg-neutral-900 border border-neutral-800 focus:border-orange-500 rounded-l-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                      />
                      <button
                        type="button"
                        id="transfer-dest-paste-btn"
                        onClick={() => void handlePasteTransferDest()}
                        className="px-2.5 py-2 rounded-r-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-l-0 border-neutral-800 text-[11px] font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                        title="Paste destination address from clipboard"
                      >
                        <Clipboard size={12} />
                        <span>Paste</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={!transferDestInput.trim()}
                      onClick={() =>
                        handleSaveMetaMaskTarget(transferDestInput, 'MetaMask Destination', false)
                      }
                      className="px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-200 border border-neutral-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
                    >
                      <BookmarkPlus size={13} />
                      <span>Save Target</span>
                    </button>
                  </div>

                  {destValidation && (!destValidation.valid || destValidation.network !== 'ethereum') && (
                    <div className="text-[11px] text-rose-300 leading-snug">
                      {destValidation.valid
                        ? `MetaMask uses Ethereum/EVM (0x...) addresses, not ${destValidation.networkLabel}.`
                        : destValidation.reason}
                    </div>
                  )}

                  {/* Quick Pickers: Other Authorized MetaMask Accounts + Saved Targets */}
                  {(savedTargets.some((t) => t.ecosystem === 'evm') ||
                    (connectedWallet?.accounts && connectedWallet.accounts.length > 1)) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] text-neutral-500">Quick Fill:</span>
                      {connectedWallet?.accounts
                        ?.map((acct, origIdx) => ({ acct, origIdx }))
                        .filter(
                          ({ acct }) => acct.toLowerCase() !== connectedWallet.address.toLowerCase()
                        )
                        .map(({ acct, origIdx }) => (
                          <button
                            key={acct}
                            type="button"
                            onClick={() => setTransferDestInput(acct)}
                            className="px-2 py-0.5 rounded bg-orange-950/60 hover:bg-orange-900/70 text-orange-200 border border-orange-700/50 font-mono text-[10px] cursor-pointer"
                          >
                            MetaMask Acct #{origIdx + 1} ({shortenWalletAddress(acct, 4, 4)})
                          </button>
                        ))}
                      {savedTargets
                        .filter(
                          (t) =>
                            t.ecosystem === 'evm' &&
                            (!connectedWallet ||
                              t.address.toLowerCase() !== connectedWallet.address.toLowerCase())
                        )
                        .map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setTransferDestInput(t.address)}
                            className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-[10px] cursor-pointer"
                          >
                            {t.label} ({shortenWalletAddress(t.address, 4, 4)})
                          </button>
                        ))}
                    </div>
                  )}

                  {transferViewMode === 'guided' && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
                      <button
                        type="button"
                        id="transfer-step2-back-btn"
                        onClick={() => setTransferStep(1)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft size={13} />
                        <span>Back: Source</span>
                      </button>
                      <button
                        type="button"
                        id="transfer-step2-next-btn"
                        onClick={() => setTransferStep(3)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          isStep2Complete
                            ? 'bg-orange-600 hover:bg-orange-500 text-white'
                            : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                        }`}
                      >
                        <span>Next: Choose Asset &amp; Send</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: Choose Asset (Native Coin or ERC-20 Tokens) & Send */}
              {(transferViewMode === 'all' || transferStep === 3) && (
                <div id="transfer-step-panel-3" className="space-y-3">
                  {/* Compact Route Summary in Guided Mode */}
                  {transferViewMode === 'guided' && (
                    <div className="rounded-xl bg-neutral-950 border border-neutral-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-neutral-500">From:</span>
                        <button
                          type="button"
                          onClick={() => setTransferStep(1)}
                          className="font-mono text-emerald-300 hover:underline cursor-pointer"
                        >
                          {connectedWallet
                            ? `${shortenWalletAddress(connectedWallet.address, 5, 4)} (${connectedWallet.chainLabel})`
                            : 'Connect Source'}
                        </button>
                        <ArrowRight size={11} className="text-neutral-600 shrink-0" />
                        <span className="text-neutral-500">To:</span>
                        <button
                          type="button"
                          onClick={() => setTransferStep(2)}
                          className="font-mono text-orange-300 hover:underline cursor-pointer"
                        >
                          {isStep2Complete && destValidation
                            ? shortenWalletAddress(destValidation.address, 6, 4)
                            : 'Set 0x... Destination'}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTransferStep(2)}
                        className="text-[10px] text-neutral-400 hover:text-white underline cursor-pointer"
                      >
                        Edit Route
                      </button>
                    </div>
                  )}

                  {/* Asset Switcher (Native Coin vs ERC-20 Tokens) in Guided Mode */}
                  {transferViewMode === 'guided' && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          id="transfer-asset-tab-native"
                          onClick={() => setTransferAssetTab('native')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                            transferAssetTab === 'native'
                              ? 'bg-orange-600 text-white'
                              : 'bg-neutral-950 text-neutral-300 hover:text-white border border-neutral-800'
                          }`}
                        >
                          Native {connectedWallet?.nativeSymbol || 'ETH'} Sweep
                        </button>
                        <button
                          type="button"
                          id="transfer-asset-tab-tokens"
                          onClick={() => setTransferAssetTab('tokens')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                            transferAssetTab === 'tokens'
                              ? 'bg-amber-600 text-white'
                              : 'bg-neutral-950 text-neutral-300 hover:text-white border border-neutral-800'
                          }`}
                        >
                          <Coins size={12} />
                          <span>ERC-20 Tokens</span>
                          {detectedTokens.length > 0 && (
                            <span className="text-[10px] font-mono px-1 rounded bg-black/25">
                              {detectedTokens.length}
                            </span>
                          )}
                        </button>
                      </div>
                      <span className="text-[10px] text-neutral-400">
                        Tip: Sweep ERC-20 tokens before sweeping 100% native gas
                      </span>
                    </div>
                  )}

                  {/* ERC-20 Token Sweep */}
                  {(transferViewMode === 'all' || transferAssetTab === 'tokens') && (
                    <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200">
                          <Coins size={14} className="text-amber-400" />
                          <span>Sweep ERC-20 Tokens First (Optional)</span>
                        </div>
                        <span className="text-[10px] text-neutral-500">
                          {scanningTokens
                            ? `Scanning ${getEvmChainMeta(connectedWallet?.chainId).name} tokens…`
                            : getEvmChainMeta(connectedWallet?.chainId).name}
                        </span>
                      </div>

                      {detectedTokens.length > 0 && (
                        <div className="rounded-lg bg-amber-950/30 border border-amber-700/40 px-2.5 py-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-amber-200 font-semibold">Detected Tokens:</span>
                          {detectedTokens.map((tok) => (
                            <button
                              key={tok.address}
                              type="button"
                              onClick={() => {
                                setTokenAddrInput(tok.address);
                                setTokenInfo(tok);
                              }}
                              className="px-2 py-0.5 rounded bg-amber-900/60 hover:bg-amber-800 text-amber-100 border border-amber-600/60 font-mono text-[10px] cursor-pointer"
                            >
                              {tok.balanceFormatted} {tok.symbol}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5">
                        {chainTokenPresets.map((preset) => (
                          <button
                            key={preset.address}
                            type="button"
                            disabled={
                              !connectedWallet || connectedWallet.ecosystem !== 'evm' || checkingToken
                            }
                            onClick={() =>
                              void handleCheckToken(preset.address, {
                                symbol: preset.symbol,
                                decimals: preset.decimals
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 text-neutral-200 border border-neutral-700 text-[11px] font-mono cursor-pointer"
                          >
                            {preset.symbol}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="transfer-token-contract-input"
                          type="text"
                          value={tokenAddrInput}
                          onChange={(e) => setTokenAddrInput(e.target.value)}
                          placeholder="Or paste custom ERC-20 contract address (0x...)"
                          spellCheck={false}
                          className="flex-1 bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg px-3 py-1.5 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                        />
                        <button
                          type="button"
                          id="transfer-check-token-btn"
                          disabled={
                            checkingToken ||
                            !tokenAddrInput.trim() ||
                            !connectedWallet ||
                            connectedWallet.ecosystem !== 'evm'
                          }
                          onClick={() => void handleCheckToken()}
                          className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-100 border border-neutral-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {checkingToken ? 'Checking…' : 'Check Token'}
                        </button>
                      </div>

                      {tokenInfo && (
                        <div className="rounded-lg bg-neutral-900 border border-neutral-800 px-3 py-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-neutral-100">
                                {tokenInfo.balanceFormatted} {tokenInfo.symbol}
                              </div>
                              <div className="font-mono text-[10px] text-neutral-500 truncate max-w-xs">
                                {tokenInfo.address}
                              </div>
                            </div>
                            <button
                              type="button"
                              id="transfer-sweep-token-btn"
                              disabled={
                                sendingToken ||
                                tokenInfo.balanceRaw <= 0n ||
                                !connectedWallet ||
                                connectedWallet.isWatchOnly ||
                                !destValidation?.valid ||
                                destValidation?.network !== 'ethereum'
                              }
                              onClick={() => void handleSweepToken()}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              {sendingToken
                                ? 'Confirm in MetaMask…'
                                : `Sweep 100% ${tokenInfo.symbol}`}
                            </button>
                          </div>
                          {(!connectedWallet || connectedWallet.isWatchOnly) && (
                            <div className="text-[11px] text-amber-300/90 flex flex-wrap items-center gap-2 pt-1 border-t border-neutral-800/80">
                              <span>
                                Connect live MetaMask {inIframe ? 'in a standalone tab ' : ''}to sign this ERC-20 token sweep.
                              </span>
                              {inIframe && typeof window !== 'undefined' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await copyDataToClipboard(window.location.href, 'App URL');
                                    setCopiedAppUrl(true);
                                    setTimeout(() => setCopiedAppUrl(false), 1800);
                                  }}
                                  className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-[10px] font-semibold cursor-pointer"
                                >
                                  {copiedAppUrl ? 'URL Copied' : 'Copy App URL'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Sweep Native Coin (ETH / POL / BNB) */}
                  {(transferViewMode === 'all' || transferAssetTab === 'native') && (
                    <form
                      onSubmit={handleExecuteNativeTransfer}
                      className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-neutral-200">
                          Transfer Native Balance (Max Sweep with Gas Buffer)
                        </div>
                        {connectedWallet?.ecosystem === 'evm' && (
                          <button
                            type="button"
                            onClick={() => void handleRefreshSweepEstimate()}
                            disabled={estimatingSweep}
                            className="text-[11px] text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw
                              size={11}
                              className={estimatingSweep ? 'animate-spin' : ''}
                            />
                            <span>Refresh Gas</span>
                          </button>
                        )}
                      </div>

                      {sweepEstimate && (
                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-neutral-900/80 border border-neutral-800 px-3 py-2 text-[11px]">
                          <div>
                            <div className="text-[10px] text-neutral-500">Gas Price</div>
                            <div className="font-mono text-neutral-200 tabular-nums">
                              {sweepEstimate.gasPriceGwei} Gwei
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-neutral-500">Reserved Fee (+20%)</div>
                            <div className="font-mono text-amber-300 tabular-nums">
                              {sweepEstimate.estimatedFeeFormatted} {sweepEstimate.symbol}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-neutral-500">Max Sweepable</div>
                            <div className="font-mono text-emerald-300 font-bold tabular-nums">
                              {sweepEstimate.maxSendableFormatted} {sweepEstimate.symbol}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Quick Percentage & Max Sweep Controls */}
                      {sweepEstimate && sweepEstimate.maxSendableWei > 0n && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] text-neutral-500">Quick Amount:</span>
                          {[
                            { label: '25%', num: 25n, den: 100n },
                            { label: '50%', num: 50n, den: 100n },
                            { label: '75%', num: 75n, den: 100n }
                          ].map((pct) => (
                            <button
                              key={pct.label}
                              type="button"
                              onClick={() => {
                                const partWei =
                                  (sweepEstimate.maxSendableWei * pct.num) / pct.den;
                                setTransferUseMax(false);
                                setTransferAmountInput(formatBigIntUnits(partWei, 18, 6));
                              }}
                              className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-[10px] font-mono cursor-pointer"
                            >
                              {pct.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => void handleFillMaxSweep()}
                            className="px-2 py-0.5 rounded bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/60 text-[10px] font-semibold cursor-pointer"
                          >
                            100% Max Sweep
                          </button>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1 flex">
                          <input
                            id="transfer-native-amount-input"
                            type="text"
                            value={transferAmountInput}
                            onChange={(e) => {
                              setTransferUseMax(false);
                              setTransferAmountInput(e.target.value);
                            }}
                            placeholder={`Amount in ${connectedWallet?.nativeSymbol || 'ETH'} (or click Max)`}
                            spellCheck={false}
                            className="flex-1 bg-neutral-900 border border-neutral-800 focus:border-orange-500 rounded-l-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                          />
                          <button
                            type="button"
                            id="transfer-fill-max-btn"
                            disabled={
                              estimatingSweep ||
                              !connectedWallet ||
                              connectedWallet.ecosystem !== 'evm'
                            }
                            onClick={() => void handleFillMaxSweep()}
                            className={`px-3 py-2 rounded-r-lg border border-l-0 text-xs font-bold whitespace-nowrap cursor-pointer ${
                              transferUseMax
                                ? 'bg-emerald-600 text-white border-emerald-500'
                                : 'bg-neutral-800 hover:bg-neutral-700 text-emerald-300 border-neutral-800'
                            }`}
                            title="Auto-calculate exact balance minus gas fee buffer"
                          >
                            Transfer Everything (Max)
                          </button>
                        </div>

                        <button
                          type="submit"
                          id="transfer-send-native-btn"
                          disabled={
                            sendingNative ||
                            !connectedWallet ||
                            connectedWallet.isWatchOnly ||
                            connectedWallet.ecosystem !== 'evm' ||
                            !destValidation?.valid ||
                            destValidation?.network !== 'ethereum' ||
                            (!transferUseMax && !transferAmountInput.trim())
                          }
                          className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                        >
                          <Send size={13} />
                          <span>
                            {sendingNative
                              ? 'Confirm in MetaMask…'
                              : transferUseMax
                              ? `Sweep All ${connectedWallet?.nativeSymbol || 'ETH'}`
                              : `Send ${connectedWallet?.nativeSymbol || 'ETH'}`}
                          </span>
                        </button>
                      </div>

                      {/* Clear actionable hint + MetaMask Mobile / New Tab fallback when live extension isn't active */}
                      {(!connectedWallet ||
                        connectedWallet.isWatchOnly ||
                        connectedWallet.ecosystem !== 'evm' ||
                        !destValidation?.valid ||
                        destValidation?.network !== 'ethereum' ||
                        (!transferUseMax && !transferAmountInput.trim())) && (
                        <div className="space-y-2">
                          <div className="text-[11px] text-neutral-400">
                            {!connectedWallet
                              ? 'Next step: Connect a live MetaMask or EVM extension in Step 1 to sign transfers.'
                              : connectedWallet.isWatchOnly
                              ? 'Watch-Only mode cannot sign inside this tab — finish signing via MetaMask Mobile or open this app in a standalone browser tab.'
                              : connectedWallet.ecosystem !== 'evm'
                              ? 'Note: Native EVM transfers require an EVM wallet; use the Bitcoin/Electrum helper in Step 1 for BTC.'
                              : !destValidation?.valid || destValidation?.network !== 'ethereum'
                              ? 'Next step: Enter or select a valid 0x... destination wallet address in Step 2.'
                              : 'Next step: Enter an amount or click Transfer Everything (Max).'}
                          </div>

                          {(!connectedWallet || connectedWallet.isWatchOnly) && (
                            <div className="flex flex-wrap items-center gap-2">
                              {metaMaskProvider && (
                                <button
                                  type="button"
                                  onClick={() => onConnectProvider(metaMaskProvider)}
                                  disabled={Boolean(connectingProviderId)}
                                  className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Wallet size={12} />
                                  <span>
                                    {connectingProviderId === metaMaskProvider.id
                                      ? 'Check MetaMask…'
                                      : 'Connect Live MetaMask'}
                                  </span>
                                </button>
                              )}
                              {destValidation?.valid && destValidation.network === 'ethereum' && (
                                <a
                                  href={getMetaMaskSendDeepLink({
                                    to: destValidation.address,
                                    chainId: connectedWallet?.chainId,
                                    valueWei: transferUseMax
                                      ? sweepEstimate?.maxSendableWei
                                      : parseDecimalUnitsToBigInt(transferAmountInput, 18) ?? undefined
                                  })}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                                >
                                  <Smartphone size={12} />
                                  <span>Send in MetaMask Mobile</span>
                                </a>
                              )}
                              {inIframe && typeof window !== 'undefined' && (
                                <>
                                  <a
                                    href={window.location.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                                  >
                                    <ExternalLink size={12} />
                                    <span>Open in New Tab to Sign</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await copyDataToClipboard(window.location.href, 'App URL');
                                      setCopiedAppUrl(true);
                                      setTimeout(() => setCopiedAppUrl(false), 1800);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    {copiedAppUrl ? (
                                      <Check size={12} className="text-emerald-400" />
                                    ) : (
                                      <Copy size={12} />
                                    )}
                                    <span>{copiedAppUrl ? 'URL Copied' : 'Copy URL'}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </form>
                  )}

                  {transferViewMode === 'guided' && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        id="transfer-step3-back-btn"
                        onClick={() => setTransferStep(2)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft size={13} />
                        <span>Back: Destination</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTransferAssetTab((prev) => (prev === 'native' ? 'tokens' : 'native'))
                        }
                        className="text-[11px] text-neutral-400 hover:text-white underline cursor-pointer"
                      >
                        {transferAssetTab === 'native'
                          ? 'Need to sweep ERC-20 tokens first?'
                          : `Back to Native ${connectedWallet?.nativeSymbol || 'ETH'} Sweep`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Session Transfer Receipts */}
              {recentTransfers.length > 0 && (
                <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-neutral-200">
                    Recent Transfers ({recentTransfers.length})
                  </div>
                  <div className="space-y-1.5">
                    {recentTransfers.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-neutral-900/70 border border-neutral-800 rounded-lg px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-neutral-500 font-mono">{tx.time}</span>
                          <span className="font-mono text-emerald-300 truncate">{tx.summary}</span>
                        </div>
                        <a
                          href={tx.explorerTxUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-orange-300 hover:text-orange-200 inline-flex items-center gap-1 font-mono shrink-0"
                        >
                          <span>{shortenWalletAddress(tx.txHash, 6, 4)}</span>
                          <ExternalLink size={10} />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Seed Search & Local Vault Tab */
            <div className="space-y-4">
              {seedNotice && (
                <div
                  id="seed-vault-notice"
                  className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-center justify-between gap-2 ${
                    seedNotice.isError
                      ? 'bg-rose-950/60 border-rose-700/60 text-rose-200'
                      : 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200'
                  }`}
                >
                  <span>{seedNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setSeedNotice(null)}
                    className="p-0.5 text-neutral-300 hover:text-white cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              {/* Search Bar + Add Seed Trigger */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                  />
                  <input
                    id="seed-vault-search-input"
                    type="text"
                    value={seedSearchQuery}
                    onChange={(e) => setSeedSearchQuery(e.target.value)}
                    placeholder="Search seed phrases, words, labels, or VFS paths (e.g. metamask, electrum, bip39)..."
                    spellCheck={false}
                    className="w-full bg-neutral-950 border border-neutral-800 focus:border-amber-500 rounded-lg pl-9 pr-8 py-2 text-xs font-mono text-neutral-100 placeholder-neutral-500 outline-none"
                  />
                  {seedSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setSeedSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-400 hover:text-white cursor-pointer"
                      aria-label="Clear seed search"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    id="seed-vault-rescan-btn"
                    onClick={() => setSeedScanNonce((n) => n + 1)}
                    className="px-2.5 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    title="Rescan local VFS files and terminal logs"
                  >
                    <RefreshCw size={12} />
                    <span>Rescan</span>
                  </button>
                  <button
                    type="button"
                    id="seed-vault-toggle-add-btn"
                    onClick={() => setShowAddSeedForm((v) => !v)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      showAddSeedForm
                        ? 'bg-neutral-800 text-neutral-200 border border-neutral-700'
                        : 'bg-amber-600 hover:bg-amber-500 text-white'
                    }`}
                  >
                    {showAddSeedForm ? <X size={13} /> : <Plus size={13} />}
                    <span>{showAddSeedForm ? 'Cancel' : 'Save Seed'}</span>
                  </button>
                </div>
              </div>

              {/* Save Seed Phrase Form */}
              {showAddSeedForm && (
                <form
                  id="seed-vault-add-form"
                  onSubmit={handleSaveSeedSubmit}
                  className="rounded-xl bg-neutral-950 border border-amber-700/50 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-200">
                      Save Wallet Seed / Recovery Phrase
                    </span>
                    <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-300">
                      {draftPhraseStats.wordCount} word{draftPhraseStats.wordCount === 1 ? '' : 's'}
                      {draftPhraseStats.isStandardLength ? ' · standard BIP-39' : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      id="seed-vault-label-input"
                      type="text"
                      value={seedLabelInput}
                      onChange={(e) => setSeedLabelInput(e.target.value)}
                      placeholder="Label (e.g. MetaMask Main Vault)"
                      className="bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                    />
                    <select
                      id="seed-vault-network-select"
                      value={seedNetworkInput}
                      onChange={(e) => setSeedNetworkInput(e.target.value)}
                      className="bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs text-neutral-100 outline-none"
                    >
                      <option value="Bitcoin">Bitcoin (BTC)</option>
                      <option value="Ethereum / EVM">Ethereum / EVM (MetaMask)</option>
                      <option value="Solana">Solana (SOL)</option>
                      <option value="Multi-Chain">Multi-Chain BIP-39</option>
                      <option value="Monero / Other">Monero / Other</option>
                    </select>
                  </div>

                  <textarea
                    id="seed-vault-phrase-input"
                    rows={3}
                    required
                    value={seedPhraseInput}
                    onChange={(e) => setSeedPhraseInput(e.target.value)}
                    placeholder="Paste or type your 12 or 24-word recovery seed phrase..."
                    spellCheck={false}
                    className="w-full bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg p-2.5 font-mono text-xs text-emerald-300 placeholder-neutral-500 outline-none resize-y"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                    <input
                      id="seed-vault-passphrase-input"
                      type="password"
                      value={seedPassphraseInput}
                      onChange={(e) => setSeedPassphraseInput(e.target.value)}
                      placeholder="Optional encryption passphrase (AES-256-GCM)"
                      className="bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-1.5 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                    />
                    <label className="flex items-center gap-2 text-[11px] text-neutral-300 cursor-pointer select-none">
                      <input
                        id="seed-vault-save-vfs-checkbox"
                        type="checkbox"
                        checked={alsoSaveToVfs}
                        onChange={(e) => setAlsoSaveToVfs(e.target.checked)}
                        className="rounded border-neutral-700 bg-neutral-900 text-amber-500"
                      />
                      <span>Also save file to /home/root/wallets/</span>
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-neutral-400">
                      Stored locally in your browser only — add a passphrase to encrypt at rest.
                    </span>
                    <button
                      type="submit"
                      id="seed-vault-save-submit-btn"
                      disabled={savingSeed || !seedPhraseInput.trim()}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {savingSeed ? 'Saving…' : 'Save Seed Phrase'}
                    </button>
                  </div>
                </form>
              )}

              {/* Saved Seed Vault Entries */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-neutral-200">
                    Saved Seed Vault ({filteredSavedSeeds.length})
                  </h3>
                  <span className="text-[10px] text-neutral-500">
                    Masked by default · Saved locally
                  </span>
                </div>

                {filteredSavedSeeds.length === 0 ? (
                  <div className="rounded-xl bg-neutral-950 border border-dashed border-neutral-800 p-4 text-center space-y-2">
                    <p className="text-xs text-neutral-400">
                      {seedEntries.length === 0
                        ? 'No saved seed phrases yet. Save one manually or capture one found below.'
                        : `No saved seeds match "${seedSearchQuery}".`}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredSavedSeeds.map((entry) => {
                      const revealed = revealedPhrases[entry.id];
                      const isUnlocking = unlockTargetId === entry.id;
                      return (
                        <div
                          key={entry.id}
                          id={`seed-vault-entry-${entry.id}`}
                          className="rounded-xl bg-neutral-950 border border-neutral-800 p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {entry.encrypted ? (
                                <Lock size={13} className="text-emerald-400 shrink-0" />
                              ) : (
                                <Unlock size={13} className="text-amber-400 shrink-0" />
                              )}
                              <span className="text-xs font-semibold text-neutral-100 truncate">
                                {entry.label}
                              </span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-300 shrink-0">
                                {entry.network}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-neutral-400 shrink-0">
                                {entry.wordCount}w
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleRevealSeed(entry)}
                                className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] flex items-center gap-1 cursor-pointer"
                                title={revealed ? 'Hide seed phrase' : 'Reveal seed phrase'}
                              >
                                {revealed ? <EyeOff size={11} /> : <Eye size={11} />}
                                <span>{revealed ? 'Hide' : entry.encrypted ? 'Unlock' : 'Reveal'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopySeedEntry(entry)}
                                className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 cursor-pointer"
                                title="Copy seed phrase"
                              >
                                {copiedSeedId === entry.id ? (
                                  <Check size={11} className="text-emerald-400" />
                                ) : (
                                  <Copy size={11} />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEntryToVfs(entry)}
                                className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-indigo-300 border border-neutral-800 cursor-pointer"
                                title="Save backup file to VFS /home/root/wallets"
                              >
                                <FolderPlus size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const file = downloadSeedBackupFile(entry);
                                  showTimedSeedNotice(`Downloaded ${file}`);
                                }}
                                className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-emerald-300 border border-neutral-800 cursor-pointer"
                                title="Download local backup file"
                              >
                                <Download size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSeedEntries(deleteSeedEntryFromVault(entry.id));
                                }}
                                className="p-1.5 rounded-lg bg-neutral-900 hover:bg-rose-950 text-neutral-400 hover:text-rose-300 border border-neutral-800 cursor-pointer"
                                title="Delete from Vault"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>

                          <div className="rounded-lg bg-neutral-900/70 border border-neutral-800/80 px-2.5 py-1.5 font-mono text-[11px] text-neutral-300 break-words">
                            {revealed
                              ? revealed
                              : entry.encrypted
                              ? 'AES-256-GCM encrypted · click Unlock to decrypt locally'
                              : maskSeedPhrase(entry.phrase || '')}
                          </div>

                          {isUnlocking && (
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="password"
                                autoFocus
                                value={unlockPassphrase}
                                onChange={(e) => setUnlockPassphrase(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleUnlockSubmit(entry);
                                  }
                                }}
                                placeholder="Enter encryption passphrase..."
                                className="flex-1 bg-neutral-900 border border-emerald-700/60 rounded-lg px-2.5 py-1 text-xs text-neutral-100 outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleUnlockSubmit(entry)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Decrypt
                              </button>
                              <button
                                type="button"
                                onClick={() => setUnlockTargetId(null)}
                                className="px-2 py-1 rounded-lg bg-neutral-800 text-neutral-300 text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Discovered Seed Phrases in VFS & Terminal Session */}
              <div className="space-y-2 pt-1 border-t border-neutral-800">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-neutral-200">
                    Found in VFS Files &amp; Terminal Logs ({workspaceSeedHits.length})
                  </h3>
                  <span className="text-[10px] text-neutral-500">
                    Local files · session history · /var/log/ish-session.log
                  </span>
                </div>

                {workspaceSeedHits.length === 0 ? (
                  <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-3 text-[11px] text-neutral-400">
                    No matching mnemonic phrases or wallet files found in your local workspace
                    {seedSearchQuery ? ` for "${seedSearchQuery}"` : ''}. Run{' '}
                    <span className="font-mono text-emerald-300">electrum create</span> or the
                    BIP-39 workflow to generate one, or save one above.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                    {workspaceSeedHits.map((hit) => (
                      <div
                        key={hit.id}
                        className="rounded-xl bg-neutral-950 border border-neutral-800 p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <FileText size={12} className="text-indigo-400 shrink-0" />
                            <span className="font-mono text-[11px] text-neutral-200 truncate">
                              {hit.sourceLabel}
                            </span>
                            {hit.wordCount > 0 && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 shrink-0">
                                {hit.wordCount} words
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {hit.sourcePath && fs[hit.sourcePath]?.type === 'file' && onOpenVfsFile && (
                              <button
                                type="button"
                                onClick={() => {
                                  const node = fs[hit.sourcePath!];
                                  if (node) {
                                    onOpenVfsFile(node.name, node.content || '', node.path);
                                    onClose();
                                  }
                                }}
                                className="px-2 py-1 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-700 text-[10px] font-medium cursor-pointer"
                              >
                                Open File
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCaptureScanHit(hit)}
                              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              Save to Vault
                            </button>
                          </div>
                        </div>

                        <div className="font-mono text-[11px] text-emerald-300 bg-neutral-900/70 border border-neutral-800/80 rounded px-2 py-1 break-words">
                          {hit.matchedPhrase ? maskSeedPhrase(hit.matchedPhrase) : hit.previewLine}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
