import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  COMMON_EVM_TOKENS,
  ConnectedWalletState,
  EVM_SUPPORTED_CHAINS,
  Erc20TokenBalanceInfo,
  EvmSweepEstimate,
  SavedWalletTarget,
  formatBigIntUnits,
  formatWalletError,
  getEvmChainMeta,
  getMetaMaskSendDeepLink,
  normalizeChainIdHex,
  normalizeWalletAddressInput,
  parseDecimalUnitsToBigInt,
  saveWalletTarget,
  shortenWalletAddress
} from '../../utils/walletConnector';
import { validateWalletAddress } from '../../utils/walletValidator';
import { copyDataToClipboard, readDataFromClipboard } from '../../utils/clipboard';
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
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Wallet,
  X,
  Zap
} from 'lucide-react';

interface TransferTabProps {
  isOpen: boolean;
  initialDestAddress?: string;
  connectedWallet: ConnectedWalletState | null;
  connectingProviderId: string | null;
  onConnectMetaMaskSdk?: (forceRequest?: boolean) => Promise<void> | void;
  onConnectWatchOnly?: (address: string, labelOverride?: string) => void;
  onImportInAppWallet?: (input: string, label?: string) => Promise<void>;
  onSwitchEvmChain: (chainId: string) => void;
  onRefreshBalance: () => void;
  onOpenConnectTab: () => void;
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
  savedTargets: SavedWalletTarget[];
  setSavedTargets: React.Dispatch<React.SetStateAction<SavedWalletTarget[]>>;
  qrPanel: React.ReactNode;
}

interface QueueItem {
  id: string;
  label: string;
  kind: 'token' | 'native';
  status: 'queued' | 'sending' | 'sent' | 'skipped' | 'failed';
  detail?: string;
  txHash?: string;
  explorerTxUrl?: string;
}

interface ReceiptItem {
  id: string;
  summary: string;
  txHash: string;
  explorerTxUrl: string;
  time: string;
}

export default function TransferTab({
  isOpen,
  initialDestAddress,
  connectedWallet,
  connectingProviderId,
  onConnectMetaMaskSdk,
  onConnectWatchOnly,
  onImportInAppWallet,
  onSwitchEvmChain,
  onRefreshBalance,
  onOpenConnectTab,
  onEstimateSweep,
  onSendNativeTransfer,
  onFetchTokenInfo,
  onScanChainTokens,
  onSendTokenTransfer,
  savedTargets,
  setSavedTargets,
  qrPanel
}: TransferTabProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [viewMode, setViewMode] = useState<'guided' | 'all'>('guided');
  const [tokensReviewed, setTokensReviewed] = useState(false);

  const [sourceInput, setSourceInput] = useState('');
  const [showSourceInputForm, setShowSourceInputForm] = useState(false);
  const [showSourceSecret, setShowSourceSecret] = useState(false);
  const [settingSource, setSettingSource] = useState(false);

  const [destInput, setDestInput] = useState(initialDestAddress || '');
  const [amountInput, setAmountInput] = useState('');
  const [useMax, setUseMax] = useState(false);
  const [sweepEstimate, setSweepEstimate] = useState<EvmSweepEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [sendingNative, setSendingNative] = useState(false);

  const [tokenAddrInput, setTokenAddrInput] = useState('');
  const [tokenInfo, setTokenInfo] = useState<Erc20TokenBalanceInfo | null>(null);
  const [detectedTokens, setDetectedTokens] = useState<Erc20TokenBalanceInfo[]>([]);
  const [scanningTokens, setScanningTokens] = useState(false);
  const [checkingToken, setCheckingToken] = useState(false);
  const [sendingToken, setSendingToken] = useState(false);

  const [autoSweeping, setAutoSweeping] = useState(false);
  const [autoQueue, setAutoQueue] = useState<QueueItem[]>([]);
  const [copiedReceipts, setCopiedReceipts] = useState(false);
  const [recentTransfers, setRecentTransfers] = useState<ReceiptItem[]>([]);
  const [notice, setNotice] = useState<{
    text: string;
    isError?: boolean;
    txHash?: string;
    explorerTxUrl?: string;
  } | null>(null);

  const amountTouchedRef = useRef(false);
  const useMaxRef = useRef(useMax);
  useMaxRef.current = useMax;
  const estimateFnRef = useRef(onEstimateSweep);
  estimateFnRef.current = onEstimateSweep;
  const scanFnRef = useRef(onScanChainTokens);
  scanFnRef.current = onScanChainTokens;
  const prevLiveSignerRef = useRef<boolean>(
    Boolean(connectedWallet && connectedWallet.ecosystem === 'evm' && !connectedWallet.isWatchOnly)
  );

  const activeChainId = normalizeChainIdHex(connectedWallet?.chainId);
  const chainMeta = getEvmChainMeta(activeChainId);
  const chainTokenPresets = COMMON_EVM_TOKENS[activeChainId] || [];

  // Sync initial destination and smart starting step on open
  useEffect(() => {
    if (!isOpen) return;
    if (initialDestAddress?.trim()) {
      setDestInput(initialDestAddress.trim());
    }
    const liveEvm = Boolean(connectedWallet && connectedWallet.ecosystem === 'evm' && !connectedWallet.isWatchOnly);
    if (liveEvm && initialDestAddress?.trim()) {
      setStep(3);
    } else if (liveEvm) {
      setStep(2);
    } else {
      setStep(1);
    }
    setShowSourceInputForm(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialDestAddress]);

  const destValidation = useMemo(() => {
    const clean = normalizeWalletAddressInput(destInput);
    if (!clean) return null;
    return validateWalletAddress(clean);
  }, [destInput]);

  const isSameAsSource = Boolean(
    connectedWallet &&
      destValidation?.valid &&
      normalizeWalletAddressInput(destInput).toLowerCase() === connectedWallet.address.toLowerCase()
  );

  const isStep1Complete = Boolean(connectedWallet && connectedWallet.ecosystem === 'evm');
  const isLiveSignerReady = Boolean(
    connectedWallet && connectedWallet.ecosystem === 'evm' && !connectedWallet.isWatchOnly
  );
  const isStep2Complete = Boolean(
    destValidation?.valid && destValidation.network === 'ethereum' && !isSameAsSource
  );
  const isStep3Complete = Boolean(isStep1Complete && isStep2Complete && tokensReviewed);

  const parsedWei = parseDecimalUnitsToBigInt(amountInput, 18);
  const hasValidAmount = useMax || (parsedWei !== null && parsedWei > 0n);
  const exceedsBalance = Boolean(
    !useMax && parsedWei !== null && parsedWei > 0n && sweepEstimate && !estimating && parsedWei > sweepEstimate.balanceWei
  );
  const isStep4Complete = Boolean(isLiveSignerReady && isStep2Complete && hasValidAmount && !exceedsBalance);

  // Auto-advance Step 1 -> Step 2 only when a live signer newly connects
  useEffect(() => {
    const prev = prevLiveSignerRef.current;
    prevLiveSignerRef.current = isLiveSignerReady;
    if (!prev && isLiveSignerReady && step === 1) {
      setStep(isStep2Complete ? 3 : 2);
    }
  }, [isLiveSignerReady, isStep2Complete, step]);

  // Auto-estimate native gas & auto-fill Max Sweep when destination is valid
  useEffect(() => {
    if (!isOpen || !connectedWallet || connectedWallet.ecosystem !== 'evm' || !estimateFnRef.current) {
      setSweepEstimate(null);
      return;
    }
    const cleanDest = normalizeWalletAddressInput(destInput);
    if (cleanDest) {
      const check = validateWalletAddress(cleanDest);
      if (!check.valid || check.network !== 'ethereum') return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setEstimating(true);
      estimateFnRef
        .current!(cleanDest)
        .then((est) => {
          if (cancelled) return;
          setSweepEstimate(est);
          if (useMaxRef.current || (!amountTouchedRef.current && cleanDest)) {
            if (est.maxSendableWei > 0n) {
              setUseMax(true);
              setAmountInput(est.maxSendableFormatted);
            } else if (useMaxRef.current) {
              setUseMax(false);
            }
          }
        })
        .catch(() => {
          if (!cancelled) setSweepEstimate(null);
        })
        .finally(() => {
          if (!cancelled) setEstimating(false);
        });
    }, cleanDest ? 280 : 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, connectedWallet?.address, connectedWallet?.chainId, connectedWallet?.ecosystem, connectedWallet?.balanceFormatted, destInput]);

  // Auto-scan preset ERC-20 tokens on active chain
  useEffect(() => {
    if (!isOpen || !connectedWallet || connectedWallet.ecosystem !== 'evm' || !scanFnRef.current) {
      setDetectedTokens([]);
      setTokenInfo(null);
      return;
    }
    let cancelled = false;
    setScanningTokens(true);
    scanFnRef
      .current()
      .then((tokens) => {
        if (cancelled) return;
        setDetectedTokens(tokens);
        if (tokens.length > 0) {
          setTokenInfo(tokens[0]);
          setTokenAddrInput(tokens[0].address);
        } else {
          setTokenInfo(null);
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
  }, [isOpen, connectedWallet?.address, connectedWallet?.chainId, connectedWallet?.ecosystem]);

  const looksLikeSecret = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    const words = trimmed.split(/\s+/);
    if (words.length >= 12) return true;
    const stripped = trimmed.startsWith('0x') || trimmed.startsWith('0X') ? trimmed.slice(2) : trimmed;
    return /^[0-9a-fA-F]{64}$/.test(stripped);
  };

  const handleSetSourceWallet = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const raw = sourceInput.trim();
    if (!raw) return;
    setNotice(null);
    setSettingSource(true);
    try {
      if (looksLikeSecret(raw)) {
        if (!onImportInAppWallet) {
          throw new Error('In-app key signer is unavailable.');
        }
        await onImportInAppWallet(raw, 'Source Wallet');
        setSourceInput('');
        setShowSourceInputForm(false);
        setShowSourceSecret(false);
        setNotice({ text: 'Source wallet unlocked for signing.' });
        return;
      }

      const clean = normalizeWalletAddressInput(raw);
      const check = validateWalletAddress(clean);
      if (!check.valid || check.network !== 'ethereum') {
        setNotice({
          text: 'Enter a valid 0x... EVM address, 64-hex private key, or 12/24-word recovery phrase.',
          isError: true
        });
        return;
      }
      if (!onConnectWatchOnly) {
        throw new Error('Unable to load source address.');
      }
      onConnectWatchOnly(check.address, 'Source Wallet');
      setSourceInput('');
      setShowSourceInputForm(false);
      setNotice({ text: `Loaded source address ${shortenWalletAddress(check.address, 5, 4)} (Watch-Only — enter key or pair MetaMask to sign).` });
    } catch (err) {
      setNotice({ text: formatWalletError(err, 'Could not load source wallet.'), isError: true });
    } finally {
      setSettingSource(false);
    }
  };

  const addReceipt = (summary: string, txHash: string, explorerTxUrl: string) => {
    setRecentTransfers((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        summary,
        txHash,
        explorerTxUrl,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      },
      ...prev.slice(0, 9)
    ]);
  };

  const handleRefreshGas = async () => {
    if (!onEstimateSweep) return;
    setEstimating(true);
    try {
      const est = await onEstimateSweep(normalizeWalletAddressInput(destInput));
      setSweepEstimate(est);
      if (useMax && est.maxSendableWei > 0n) {
        setAmountInput(est.maxSendableFormatted);
      }
    } catch (err) {
      setNotice({ text: formatWalletError(err, 'Unable to estimate gas.'), isError: true });
    } finally {
      setEstimating(false);
    }
  };

  const handleFillMax = async () => {
    if (!onEstimateSweep) return;
    setNotice(null);
    setEstimating(true);
    try {
      const est = await onEstimateSweep(normalizeWalletAddressInput(destInput));
      setSweepEstimate(est);
      if (est.maxSendableWei > 0n) {
        amountTouchedRef.current = false;
        setUseMax(true);
        setAmountInput(est.maxSendableFormatted);
      } else {
        setUseMax(false);
        setNotice({
          text:
            est.balanceWei === 0n
              ? `No ${est.symbol} balance on ${chainMeta.name}.`
              : `Balance (${est.balanceFormatted} ${est.symbol}) does not exceed gas buffer (${est.estimatedFeeFormatted} ${est.symbol}).`,
          isError: true
        });
      }
    } catch (err) {
      setNotice({ text: formatWalletError(err, 'Failed to calculate max sweep.'), isError: true });
    } finally {
      setEstimating(false);
    }
  };

  const handleCheckToken = async (
    addrOverride?: string,
    presetMeta?: { symbol?: string; decimals?: number }
  ) => {
    if (!onFetchTokenInfo) return;
    const target = normalizeWalletAddressInput(addrOverride ?? tokenAddrInput);
    if (addrOverride !== undefined) setTokenAddrInput(addrOverride);
    if (!target) return;
    setCheckingToken(true);
    setNotice(null);
    try {
      const info = await onFetchTokenInfo(target, presetMeta);
      setTokenInfo(info);
    } catch (err) {
      setTokenInfo(null);
      setNotice({ text: formatWalletError(err, 'Failed to read token balance.'), isError: true });
    } finally {
      setCheckingToken(false);
    }
  };

  const handleSweepSingleToken = async () => {
    if (!onSendTokenTransfer || !tokenInfo || !isStep2Complete) return;
    const cleanDest = normalizeWalletAddressInput(destInput);
    setSendingToken(true);
    setNotice(null);
    try {
      const res = await onSendTokenTransfer({
        to: cleanDest,
        tokenAddress: tokenInfo.address,
        amountRaw: tokenInfo.balanceRaw,
        symbol: tokenInfo.symbol,
        amountFormatted: tokenInfo.balanceFormatted
      });
      setTokensReviewed(true);
      addReceipt(
        `${tokenInfo.balanceFormatted} ${tokenInfo.symbol} → ${shortenWalletAddress(cleanDest, 5, 4)}`,
        res.txHash,
        res.explorerTxUrl
      );
      setNotice({
        text: `Sent ${tokenInfo.balanceFormatted} ${tokenInfo.symbol}.`,
        txHash: res.txHash,
        explorerTxUrl: res.explorerTxUrl
      });
      void handleCheckToken(tokenInfo.address, { symbol: tokenInfo.symbol, decimals: tokenInfo.decimals });
      onRefreshBalance();
    } catch (err) {
      setNotice({ text: formatWalletError(err, 'Token transfer rejected or failed.'), isError: true });
    } finally {
      setSendingToken(false);
    }
  };

  const handleSendNative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendNativeTransfer || !isStep2Complete) return;
    const cleanDest = normalizeWalletAddressInput(destInput);
    setSendingNative(true);
    setNotice(null);
    try {
      const res = await onSendNativeTransfer({
        to: cleanDest,
        amountStr: useMax ? undefined : amountInput,
        useMaxSweep: useMax
      });
      addReceipt(
        `${res.amountFormatted} ${res.symbol} → ${shortenWalletAddress(cleanDest, 5, 4)}`,
        res.txHash,
        res.explorerTxUrl
      );
      setNotice({
        text: `Sent ${res.amountFormatted} ${res.symbol}.`,
        txHash: res.txHash,
        explorerTxUrl: res.explorerTxUrl
      });
      setAmountInput('');
      setUseMax(false);
      amountTouchedRef.current = false;
      onRefreshBalance();
    } catch (err) {
      setNotice({ text: formatWalletError(err, 'Transfer rejected or failed.'), isError: true });
    } finally {
      setSendingNative(false);
    }
  };

  const handleAutoSweepAll = async () => {
    if (autoSweeping || !isLiveSignerReady || !connectedWallet) return;
    if (!isStep2Complete || !destValidation) {
      setStep(2);
      setNotice({ text: 'Enter a valid destination 0x... address in Step 2 first.', isError: true });
      return;
    }

    setNotice(null);
    setAutoSweeping(true);

    try {
      let tokensToSweep = detectedTokens.filter((t) => t.balanceRaw > 0n);
      if (onScanChainTokens) {
        setScanningTokens(true);
        try {
          const fresh = await onScanChainTokens();
          setDetectedTokens(fresh);
          tokensToSweep = fresh.filter((t) => t.balanceRaw > 0n);
        } catch {
          // Keep cached list
        } finally {
          setScanningTokens(false);
        }
      }

      const nativeSym = connectedWallet.nativeSymbol || 'ETH';
      const initialQueue: QueueItem[] = [
        ...tokensToSweep.map((t) => ({
          id: `tok-${t.address}`,
          label: `${t.balanceFormatted} ${t.symbol}`,
          kind: 'token' as const,
          status: 'queued' as const,
          detail: 'Waiting'
        })),
        {
          id: 'native-sweep',
          label: `Max ${nativeSym} Sweep`,
          kind: 'native',
          status: 'queued',
          detail: 'Gas re-estimated after tokens'
        }
      ];
      setAutoQueue(initialQueue);

      const updateItem = (id: string, patch: Partial<QueueItem>) => {
        setAutoQueue((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
      };

      let sentCount = 0;

      // 1. ERC-20 tokens first
      if (tokensToSweep.length > 0) {
        if (!onSendTokenTransfer) throw new Error('Token transfer handler unavailable.');
        setStep(3);
        for (const tok of tokensToSweep) {
          const itemId = `tok-${tok.address}`;
          updateItem(itemId, { status: 'sending', detail: `Confirm in ${connectedWallet.providerName}…` });
          try {
            const res = await onSendTokenTransfer({
              to: destValidation.address,
              tokenAddress: tok.address,
              amountRaw: tok.balanceRaw,
              symbol: tok.symbol,
              amountFormatted: tok.balanceFormatted
            });
            sentCount += 1;
            updateItem(itemId, {
              status: 'sent',
              detail: 'Sent',
              txHash: res.txHash,
              explorerTxUrl: res.explorerTxUrl
            });
            addReceipt(
              `${tok.balanceFormatted} ${tok.symbol} → ${shortenWalletAddress(destValidation.address, 5, 4)}`,
              res.txHash,
              res.explorerTxUrl
            );
          } catch (err) {
            const msg = formatWalletError(err, 'Rejected or failed.');
            updateItem(itemId, { status: 'failed', detail: msg });
            setNotice({ text: `Paused at ${tok.symbol}: ${msg}`, isError: true });
            return;
          }
        }
      }

      setTokensReviewed(true);
      setStep(4);

      // 2. Re-estimate gas fresh after token sweeps
      let freshEst: EvmSweepEstimate | null = null;
      if (onEstimateSweep) {
        setEstimating(true);
        try {
          freshEst = await onEstimateSweep(destValidation.address);
          setSweepEstimate(freshEst);
        } catch {
          freshEst = null;
        } finally {
          setEstimating(false);
        }
      }

      if (freshEst && freshEst.maxSendableWei <= 0n) {
        updateItem('native-sweep', {
          status: 'skipped',
          detail:
            freshEst.balanceWei === 0n
              ? `0 ${freshEst.symbol}`
              : `Below gas buffer (${freshEst.estimatedFeeFormatted} ${freshEst.symbol})`
        });
        setNotice({
          text:
            sentCount > 0
              ? `Finished: sent ${sentCount} token transfer(s). Remaining ${freshEst.symbol} is below gas reserve.`
              : `Nothing to sweep: ${freshEst.symbol} balance does not exceed gas buffer.`,
          isError: sentCount === 0
        });
        return;
      }

      // 3. Final native coin max sweep
      if (!onSendNativeTransfer) throw new Error('Native transfer handler unavailable.');
      updateItem('native-sweep', {
        status: 'sending',
        label: freshEst ? `${freshEst.maxSendableFormatted} ${freshEst.symbol}` : `Max ${nativeSym} Sweep`,
        detail: `Confirm in ${connectedWallet.providerName}…`
      });

      const nativeRes = await onSendNativeTransfer({
        to: destValidation.address,
        amountStr: freshEst?.maxSendableFormatted,
        useMaxSweep: true
      });
      sentCount += 1;
      updateItem('native-sweep', {
        status: 'sent',
        label: `${nativeRes.amountFormatted} ${nativeRes.symbol}`,
        detail: 'Sent',
        txHash: nativeRes.txHash,
        explorerTxUrl: nativeRes.explorerTxUrl
      });
      addReceipt(
        `${nativeRes.amountFormatted} ${nativeRes.symbol} → ${shortenWalletAddress(destValidation.address, 5, 4)}`,
        nativeRes.txHash,
        nativeRes.explorerTxUrl
      );
      setAmountInput('');
      setUseMax(false);
      amountTouchedRef.current = false;
      setNotice({
        text: `Auto-Sweep complete (${sentCount} transaction${sentCount === 1 ? '' : 's'}).`,
        txHash: nativeRes.txHash,
        explorerTxUrl: nativeRes.explorerTxUrl
      });
      onRefreshBalance();
    } catch (err) {
      setNotice({ text: formatWalletError(err, 'Auto-Sweep stopped.'), isError: true });
    } finally {
      setAutoSweeping(false);
    }
  };

  const quickFillTargets = [
    ...(connectedWallet?.accounts
      ?.map((acct, i) => ({ id: acct, label: `Account #${i + 1}`, address: acct }))
      .filter((a) => a.address.toLowerCase() !== connectedWallet.address.toLowerCase()) || []),
    ...savedTargets
      .filter(
        (t) =>
          t.ecosystem === 'evm' &&
          (!connectedWallet || t.address.toLowerCase() !== connectedWallet.address.toLowerCase())
      )
      .map((t) => ({ id: t.id, label: t.label, address: t.address }))
  ];

  const routeSummary = (
    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400 pb-2 border-b border-neutral-800/80">
      <div className="flex flex-wrap items-center gap-1.5 min-w-0 font-mono">
        <button type="button" onClick={() => setStep(1)} className="text-neutral-200 hover:underline cursor-pointer">
          {connectedWallet ? shortenWalletAddress(connectedWallet.address, 5, 4) : 'Source'}
        </button>
        <ArrowRight size={11} className="text-neutral-600" />
        <button type="button" onClick={() => setStep(2)} className="text-emerald-300 hover:underline cursor-pointer">
          {isStep2Complete && destValidation ? shortenWalletAddress(destValidation.address, 5, 4) : 'Destination'}
        </button>
        <span className="text-neutral-600">·</span>
        <span className="font-sans text-neutral-400">{chainMeta.name}</span>
      </div>
      <button
        type="button"
        onClick={() => setStep(2)}
        className="text-neutral-400 hover:text-white underline cursor-pointer font-sans"
      >
        Edit
      </button>
    </div>
  );

  return (
    <div id="wallet-transfer-panel" className="space-y-4">
      {notice && (
        <div
          id="wallet-transfer-notice"
          className={`rounded-lg px-3 py-2 text-xs border space-y-1 ${
            notice.isError
              ? 'bg-rose-950/50 border-rose-800/60 text-rose-200'
              : 'bg-emerald-950/50 border-emerald-800/60 text-emerald-200'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="break-words">{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-neutral-400 hover:text-white cursor-pointer shrink-0">
              <X size={13} />
            </button>
          </div>
          {notice.txHash && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="truncate max-w-xs text-neutral-300">{notice.txHash}</span>
              {notice.explorerTxUrl && (
                <a
                  href={notice.explorerTxUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                >
                  <span>Explorer</span>
                  <ExternalLink size={11} />
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* Clean 4-Step Progress Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-neutral-300">Transfer Sequence</span>
          <div className="flex items-center gap-2">
            {isLiveSignerReady && isStep2Complete && (
              <button
                type="button"
                id="transfer-auto-sweep-all-btn"
                disabled={autoSweeping || sendingToken || sendingNative || scanningTokens}
                onClick={() => void handleAutoSweepAll()}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Zap size={11} />
                <span>{autoSweeping ? 'Sweeping…' : 'Auto-Sweep All'}</span>
              </button>
            )}
            <button
              type="button"
              id="transfer-view-mode-toggle"
              onClick={() => setViewMode((v) => (v === 'guided' ? 'all' : 'guided'))}
              className="px-2.5 py-1 rounded-md bg-neutral-950 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-[11px] font-medium cursor-pointer whitespace-nowrap"
            >
              {viewMode === 'guided' ? 'Show All' : 'Guided'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 relative z-10">
          {[
            { num: 1 as const, label: '1. Source', done: isStep1Complete },
            { num: 2 as const, label: '2. Destination', done: isStep2Complete },
            { num: 3 as const, label: '3. ERC-20 First', done: isStep3Complete },
            { num: 4 as const, label: '4. Native Send', done: isStep4Complete }
          ].map((s) => {
            const active = viewMode === 'guided' && step === s.num;
            return (
              <button
                key={s.num}
                type="button"
                id={`transfer-step-tab-${s.num}`}
                aria-pressed={active}
                onClick={() => {
                  setViewMode('guided');
                  setStep(s.num);
                }}
                className={`px-2.5 py-2 rounded-lg text-left text-[11px] font-semibold border flex items-center justify-between gap-1 cursor-pointer select-none touch-manipulation transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-950/50 border-emerald-500/80 text-white'
                    : s.done
                    ? 'bg-neutral-950 border-emerald-800/50 text-emerald-300'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <span className="truncate">{s.label}</span>
                {s.done && <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Single shared QR pairing panel slot */}
      {qrPanel}

      {/* Auto-Sweep Queue Progress */}
      {autoQueue.length > 0 && (
        <div id="auto-sweep-queue-panel" className="rounded-lg bg-neutral-950 border border-neutral-800 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-neutral-200">
              Auto-Sweep ({autoQueue.filter((i) => i.status === 'sent').length}/{autoQueue.length} sent)
            </span>
            <div className="flex items-center gap-2">
              {autoQueue.some((i) => i.txHash) && (
                <button
                  type="button"
                  onClick={async () => {
                    const text = autoQueue
                      .filter((i) => i.txHash)
                      .map((i) => `${i.label}: ${i.txHash} ${i.explorerTxUrl || ''}`.trim())
                      .join('\n');
                    await copyDataToClipboard(text, 'Transfer receipts');
                    setCopiedReceipts(true);
                    window.setTimeout(() => setCopiedReceipts(false), 1800);
                  }}
                  className="text-[11px] text-neutral-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedReceipts ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                  <span>{copiedReceipts ? 'Copied' : 'Copy'}</span>
                </button>
              )}
              {!autoSweeping && (
                <button type="button" onClick={() => setAutoQueue([])} className="text-neutral-500 hover:text-white cursor-pointer">
                  <X size={12} />
                </button>
              )}
            </div>
          </div>
          <div className="divide-y divide-neutral-800/70">
            {autoQueue.map((item) => (
              <div key={item.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  {item.status === 'sent' ? (
                    <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />
                  ) : item.status === 'sending' ? (
                    <RefreshCw size={12} className="text-emerald-400 animate-spin shrink-0" />
                  ) : item.status === 'failed' ? (
                    <AlertTriangle size={12} className="text-rose-400 shrink-0" />
                  ) : (
                    <span className="w-3 text-center text-neutral-600">·</span>
                  )}
                  <span className="font-mono text-neutral-100 truncate">{item.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.detail && (
                    <span className={item.status === 'failed' ? 'text-rose-300 truncate max-w-[160px]' : 'text-neutral-400'}>
                      {item.detail}
                    </span>
                  )}
                  {item.explorerTxUrl && item.txHash && (
                    <a
                      href={item.explorerTxUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 hover:underline font-mono inline-flex items-center gap-0.5"
                    >
                      <span>{shortenWalletAddress(item.txHash, 4, 4)}</span>
                      <ExternalLink size={10} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 1: Source Wallet & Network */}
      {(viewMode === 'all' || step === 1) && (
        <div id="transfer-step-panel-1" className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-neutral-200">1. Source Wallet &amp; Network</div>
            {connectedWallet && (
              <button
                type="button"
                id="transfer-change-source-btn"
                onClick={() => setShowSourceInputForm((prev) => !prev)}
                className="text-[11px] text-neutral-400 hover:text-white underline cursor-pointer"
              >
                {showSourceInputForm ? 'Cancel' : 'Change Source'}
              </button>
            )}
          </div>

          {connectedWallet && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-neutral-100">{connectedWallet.providerName}</div>
                  <div className="font-mono text-neutral-400 text-[11px] truncate">
                    {shortenWalletAddress(connectedWallet.address, 6, 4)}
                    {connectedWallet.isWatchOnly ? ' · Watch-Only (cannot sign)' : ''}
                  </div>
                </div>
                <div className="font-mono text-sm font-bold text-neutral-100 tabular-nums">
                  {connectedWallet.balanceFormatted !== null
                    ? `${connectedWallet.balanceFormatted} ${connectedWallet.nativeSymbol}`
                    : '—'}
                </div>
              </div>

              {connectedWallet.ecosystem === 'evm' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
                  <span className="text-xs text-neutral-400">Network</span>
                  <select
                    value={activeChainId}
                    onChange={(e) => onSwitchEvmChain(e.target.value)}
                    className="bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-neutral-100 outline-none"
                  >
                    {Object.values(EVM_SUPPORTED_CHAINS).map((c) => (
                      <option key={c.chainId} value={normalizeChainIdHex(c.chainId)}>
                        {c.name} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {connectedWallet.isWatchOnly && !showSourceInputForm && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {onImportInAppWallet && (
                    <button
                      type="button"
                      id="transfer-unlock-source-key-btn"
                      onClick={() => setShowSourceInputForm(true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound size={12} />
                      <span>Enter Key / Phrase to Sign</span>
                    </button>
                  )}
                  {onConnectMetaMaskSdk && (
                    <button
                      type="button"
                      disabled={Boolean(connectingProviderId)}
                      onClick={() => void onConnectMetaMaskSdk(false)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-neutral-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <QrCode size={12} />
                      <span>Pair MetaMask QR</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {(!connectedWallet || showSourceInputForm) && (
            <form onSubmit={(e) => void handleSetSourceWallet(e)} className="space-y-2.5">
              <label htmlFor="transfer-source-wallet-input" className="text-[11px] text-neutral-400 block">
                Enter the wallet you want to transfer from (<span className="font-mono text-neutral-300">0x...</span> address to view balances, or private key / 12–24 word phrase to sign &amp; send).
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 flex">
                  <input
                    id="transfer-source-wallet-input"
                    type={looksLikeSecret(sourceInput) && !showSourceSecret ? 'password' : 'text'}
                    value={sourceInput}
                    onChange={(e) => setSourceInput(e.target.value)}
                    placeholder="0x... address, private key, or recovery phrase"
                    spellCheck={false}
                    autoComplete="off"
                    className="flex-1 min-w-0 bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-l-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                  />
                  {looksLikeSecret(sourceInput) && (
                    <button
                      type="button"
                      onClick={() => setShowSourceSecret((prev) => !prev)}
                      className="px-2.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-l-0 border-neutral-800 cursor-pointer"
                      title={showSourceSecret ? 'Hide secret' : 'Show secret'}
                    >
                      {showSourceSecret ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  )}
                  <button
                    type="button"
                    id="transfer-source-paste-btn"
                    onClick={async () => {
                      const res = await readDataFromClipboard();
                      if (res.text?.trim()) setSourceInput(res.text.trim());
                    }}
                    className="px-2.5 py-2 rounded-r-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-l-0 border-neutral-800 text-xs cursor-pointer"
                    title="Paste source wallet"
                  >
                    <Clipboard size={13} />
                  </button>
                </div>
                <button
                  type="submit"
                  id="transfer-source-submit-btn"
                  disabled={settingSource || !sourceInput.trim()}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {settingSource
                    ? 'Loading…'
                    : looksLikeSecret(sourceInput)
                    ? 'Unlock & Use'
                    : 'Use as Source'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onConnectMetaMaskSdk && (
                  <button
                    type="button"
                    disabled={Boolean(connectingProviderId)}
                    onClick={() => void onConnectMetaMaskSdk(false)}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 text-neutral-200 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <QrCode size={12} />
                    <span>Pair MetaMask QR</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenConnectTab}
                  className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wallet size={12} />
                  <span>Wallet Options</span>
                </button>
              </div>
            </form>
          )}

          {viewMode === 'guided' && (
            <div className="flex justify-end pt-2 border-t border-neutral-800/80">
              <button
                type="button"
                id="transfer-step1-next-btn"
                onClick={() => setStep(2)}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>Next: Destination</span>
                <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Destination Address */}
      {(viewMode === 'all' || step === 2) && (
        <div id="transfer-step-panel-2" className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="transfer-dest-address-input" className="text-xs font-semibold text-neutral-200">
              2. Destination Address
            </label>
            {destValidation && (
              <span
                className={`text-[11px] font-medium ${
                  isSameAsSource
                    ? 'text-amber-300'
                    : destValidation.valid && destValidation.network === 'ethereum'
                    ? 'text-emerald-400'
                    : 'text-rose-300'
                }`}
              >
                {isSameAsSource
                  ? 'Same as source'
                  : destValidation.valid && destValidation.network === 'ethereum'
                  ? `Valid · ${destValidation.format}`
                  : 'Invalid EVM address'}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex">
              <input
                id="transfer-dest-address-input"
                type="text"
                value={destInput}
                onChange={(e) => setDestInput(e.target.value)}
                placeholder="0x... receiving address"
                spellCheck={false}
                className="flex-1 min-w-0 bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-l-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
              />
              <button
                type="button"
                id="transfer-dest-paste-btn"
                onClick={async () => {
                  const res = await readDataFromClipboard();
                  if (res.text?.trim()) setDestInput(res.text.trim());
                }}
                className="px-2.5 py-2 rounded-r-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-l-0 border-neutral-800 text-xs cursor-pointer"
                title="Paste address"
              >
                <Clipboard size={13} />
              </button>
            </div>
            <button
              type="button"
              disabled={!destInput.trim() || !isStep2Complete}
              onClick={() => {
                const res = saveWalletTarget({ label: 'Saved Destination', address: destInput.trim(), isMetaMask: true });
                setSavedTargets(res.targets);
                setNotice({ text: 'Saved destination address.' });
              }}
              className="px-3 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 text-neutral-200 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus size={13} />
              <span>Save</span>
            </button>
          </div>

          {quickFillTargets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-neutral-500">Quick Fill:</span>
              {quickFillTargets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setDestInput(t.address);
                    setStep(3);
                  }}
                  className="px-2 py-0.5 rounded-md bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 font-mono cursor-pointer"
                >
                  {t.label} ({shortenWalletAddress(t.address, 4, 4)})
                </button>
              ))}
            </div>
          )}

          {viewMode === 'guided' && (
            <div className="flex items-center justify-between pt-2 border-t border-neutral-800/80">
              <button
                type="button"
                id="transfer-step2-back-btn"
                onClick={() => setStep(1)}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Back</span>
              </button>
              <button
                type="button"
                id="transfer-step2-next-btn"
                onClick={() => setStep(3)}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>Next: ERC-20 Tokens</span>
                <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 3: ERC-20 Tokens First */}
      {(viewMode === 'all' || step === 3) && (
        <div id="transfer-step-panel-3" className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3">
          {viewMode === 'guided' && routeSummary}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-neutral-200 flex items-center gap-1.5">
                <Coins size={13} className="text-amber-400" />
                <span>3. ERC-20 Tokens First (Optional)</span>
              </div>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Send tokens while you still hold native {connectedWallet?.nativeSymbol || 'ETH'} for gas.
              </p>
            </div>
            <span className="text-[11px] text-neutral-500">
              {scanningTokens ? 'Scanning…' : `${detectedTokens.length} found`}
            </span>
          </div>

          {detectedTokens.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {detectedTokens.map((tok) => (
                <button
                  key={tok.address}
                  type="button"
                  onClick={() => {
                    setTokenAddrInput(tok.address);
                    setTokenInfo(tok);
                  }}
                  className={`px-2.5 py-1 rounded-md font-mono text-[11px] border cursor-pointer ${
                    tokenInfo?.address.toLowerCase() === tok.address.toLowerCase()
                      ? 'bg-amber-950/60 border-amber-600/70 text-amber-200'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
                  }`}
                >
                  {tok.balanceFormatted} {tok.symbol}
                </button>
              ))}
            </div>
          )}

          {chainTokenPresets.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {chainTokenPresets.map((preset) => (
                <button
                  key={preset.address}
                  type="button"
                  disabled={!isStep1Complete || checkingToken}
                  onClick={() =>
                    void handleCheckToken(preset.address, { symbol: preset.symbol, decimals: preset.decimals })
                  }
                  className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 text-neutral-400 hover:text-neutral-100 border border-neutral-800 text-[11px] font-mono cursor-pointer"
                >
                  {preset.symbol}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="transfer-token-contract-input"
              type="text"
              value={tokenAddrInput}
              onChange={(e) => setTokenAddrInput(e.target.value)}
              placeholder="Custom ERC-20 contract address (0x...)"
              spellCheck={false}
              className="flex-1 bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg px-3 py-1.5 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
            />
            <button
              type="button"
              id="transfer-check-token-btn"
              disabled={checkingToken || !tokenAddrInput.trim() || !isStep1Complete}
              onClick={() => void handleCheckToken()}
              className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-100 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              {checkingToken ? 'Checking…' : 'Check'}
            </button>
          </div>

          {tokenInfo && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
              <div className="text-xs">
                <span className="font-mono font-bold text-neutral-100 tabular-nums">
                  {tokenInfo.balanceFormatted} {tokenInfo.symbol}
                </span>
                <span className="font-mono text-[11px] text-neutral-500 ml-2">
                  {shortenWalletAddress(tokenInfo.address, 5, 4)}
                </span>
              </div>
              <button
                type="button"
                id="transfer-sweep-token-btn"
                disabled={sendingToken || tokenInfo.balanceRaw <= 0n || !isLiveSignerReady || !isStep2Complete}
                onClick={() => void handleSweepSingleToken()}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {sendingToken ? 'Confirm in Wallet…' : `Send 100% ${tokenInfo.symbol}`}
              </button>
            </div>
          )}

          {viewMode === 'guided' && (
            <div className="flex items-center justify-between pt-2 border-t border-neutral-800/80">
              <button
                type="button"
                id="transfer-step3-back-btn"
                onClick={() => setStep(2)}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Back</span>
              </button>
              <button
                type="button"
                id="transfer-step3-next-btn"
                onClick={() => {
                  setTokensReviewed(true);
                  setStep(4);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>
                  {detectedTokens.length > 0
                    ? `Next: Send ${connectedWallet?.nativeSymbol || 'ETH'}`
                    : `Skip to ${connectedWallet?.nativeSymbol || 'ETH'}`}
                </span>
                <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 4: Native Coin Send */}
      {(viewMode === 'all' || step === 4) && (
        <form
          id="transfer-step-panel-4"
          onSubmit={(e) => void handleSendNative(e)}
          className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3"
        >
          {viewMode === 'guided' && routeSummary}
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-neutral-200">
              4. Send Native {connectedWallet?.nativeSymbol || 'ETH'}
            </div>
            {isStep1Complete && (
              <button
                type="button"
                onClick={() => void handleRefreshGas()}
                disabled={estimating}
                className="text-[11px] text-neutral-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={11} className={estimating ? 'animate-spin' : ''} />
                <span>Refresh Gas</span>
              </button>
            )}
          </div>

          {sweepEstimate && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-400 font-mono tabular-nums">
              <span>Gas: {sweepEstimate.gasPriceGwei} Gwei</span>
              <span>Reserve: {sweepEstimate.estimatedFeeFormatted} {sweepEstimate.symbol}</span>
              <span className="text-emerald-300 font-semibold">
                Max: {sweepEstimate.maxSendableFormatted} {sweepEstimate.symbol}
              </span>
            </div>
          )}

          {sweepEstimate && sweepEstimate.maxSendableWei > 0n && (
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '25%', num: 25n },
                { label: '50%', num: 50n },
                { label: '75%', num: 75n }
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    amountTouchedRef.current = true;
                    setUseMax(false);
                    setAmountInput(formatBigIntUnits((sweepEstimate.maxSendableWei * p.num) / 100n, 18, 6));
                  }}
                  className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-[11px] font-mono cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex">
              <input
                id="transfer-native-amount-input"
                type="text"
                value={amountInput}
                onChange={(e) => {
                  amountTouchedRef.current = true;
                  setUseMax(false);
                  setAmountInput(e.target.value);
                }}
                placeholder={`Amount (${connectedWallet?.nativeSymbol || 'ETH'})`}
                spellCheck={false}
                className="flex-1 min-w-0 bg-neutral-900 border border-neutral-800 focus:border-emerald-500 rounded-l-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
              />
              <button
                type="button"
                id="transfer-fill-max-btn"
                disabled={estimating || !isStep1Complete}
                onClick={() => void handleFillMax()}
                className={`px-3 py-2 rounded-r-lg border border-l-0 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  useMax
                    ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                    : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border-neutral-800'
                }`}
              >
                Max
              </button>
            </div>
            <button
              type="submit"
              id="transfer-send-native-btn"
              disabled={sendingNative || !isStep4Complete}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Send size={13} />
              <span>
                {sendingNative
                  ? 'Confirm in Wallet…'
                  : useMax
                  ? `Sweep Max ${connectedWallet?.nativeSymbol || 'ETH'}`
                  : `Send ${connectedWallet?.nativeSymbol || 'ETH'}`}
              </span>
            </button>
          </div>

          {exceedsBalance && sweepEstimate && (
            <div className="text-[11px] text-rose-300">
              Exceeds balance ({sweepEstimate.balanceFormatted} {sweepEstimate.symbol}). Click Max to leave room for gas.
            </div>
          )}

          {!isLiveSignerReady && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800/80 text-[11px] text-neutral-400">
              <span>Connect a live wallet to sign and send.</span>
              <div className="flex flex-wrap gap-2">
                {destValidation?.valid && destValidation.network === 'ethereum' && (
                  <a
                    href={getMetaMaskSendDeepLink({
                      to: destValidation.address,
                      chainId: connectedWallet?.chainId,
                      valueWei: useMax ? sweepEstimate?.maxSendableWei : parsedWei ?? undefined
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 inline-flex items-center gap-1"
                  >
                    <Smartphone size={11} />
                    <span>MetaMask App</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={onOpenConnectTab}
                  className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white font-medium cursor-pointer"
                >
                  Connect Wallet
                </button>
              </div>
            </div>
          )}

          {viewMode === 'guided' && (
            <div className="flex items-center justify-between pt-2 border-t border-neutral-800/80">
              <button
                type="button"
                id="transfer-step4-back-btn"
                onClick={() => setStep(3)}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Back</span>
              </button>
              <span className="text-[11px] text-neutral-500">
                {isStep4Complete ? 'Ready to send' : 'Complete inputs to send'}
              </span>
            </div>
          )}
        </form>
      )}

      {/* Session Receipts */}
      {recentTransfers.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-neutral-800/80">
          <div className="text-xs font-semibold text-neutral-300">
            Recent Transfers ({recentTransfers.length})
          </div>
          <div className="divide-y divide-neutral-800/60">
            {recentTransfers.map((tx) => (
              <div key={tx.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-neutral-500">{tx.time}</span>
                  <span className="text-neutral-200 truncate">{tx.summary}</span>
                </div>
                <a
                  href={tx.explorerTxUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-300 hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <span>{shortenWalletAddress(tx.txHash, 5, 4)}</span>
                  <ExternalLink size={10} />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
