import React, { useState, useRef, useEffect, useMemo } from 'react';
import { HistoryItem, TerminalTheme, VFileSystem, Process } from '../types';
import { parseAndExecuteCommand, generateProcesses, preprocessCommandString } from '../utils/shell';
import { createFileNode, getNode, resolveAbsolutePath, savePersistedFS } from '../utils/fs';
import { BUNDLE_ALIASES } from '../utils/bundles';
import {
  getTerminalAutocompleteSuggestions,
  CommandSuggestion,
  SuggestionCategory
} from '../utils/autocomplete';
import {
  DEFAULT_SHELL_ENV,
  executeZshrcFile,
  formatZshPrompt
} from '../utils/zshrc';
import {
  expandUserSnippetCommand,
  getConfiguredSnippetFiles
} from '../utils/snippets';
import {
  copyDataToClipboard,
  readDataFromClipboard,
  getTransferBuffer,
  getTransferHistory,
  saveToTransferBuffer,
  clearTransferHistory,
  TransferEntry
} from '../utils/clipboard';
import {
  SessionLogEntry,
  getSessionLog,
  appendSessionLogEntry,
  clearSessionLog,
  formatSessionLogText,
  syncSessionLogToFs,
  downloadSessionLogFile,
  SESSION_LOG_VFS_PATH
} from '../utils/sessionLog';
import { SystemPerformanceMetrics, notifySystemActivity } from '../utils/systemMetrics';
import { playRetroCommandSound } from '../utils/terminalAudio';
import {
  CMD_HISTORY_STORAGE_KEY,
  loadPersistedTerminalHistory,
  savePersistedTerminalHistory
} from '../utils/terminalHistory';
import {
  Square,
  Clipboard,
  Copy,
  Check,
  ArrowUp,
  ArrowDown,
  CornerDownLeft,
  X,
  Maximize2,
  Minimize2,
  Keyboard,
  WrapText,
  FilePlus,
  History,
  Download,
  ScrollText,
  Trash2,
  Upload,
  Package,
  Folder,
  FileText,
  Terminal as TerminalIcon,
  Sparkles,
  SlidersHorizontal,
  Bookmark,
  Search,
  Wallet,
  Radar,
  Globe,
  Lock,
  Activity,
  Wrench,
  Zap,
  Play
} from 'lucide-react';
import {
  ConnectedWalletState,
  WALLET_SHELL_ENV_KEYS,
  buildWalletShellEnvVars,
  shortenWalletAddress
} from '../utils/walletConnector';
import {
  executeAsyncWalletCommand,
  shouldInterceptAsyncWalletCommand
} from '../utils/walletCommandBridge';

interface TerminalProps {
  cwd: string;
  setCwd: (cwd: string) => void;
  fs: VFileSystem;
  setFs: React.Dispatch<React.SetStateAction<VFileSystem>>;
  installedPackages: string[];
  setInstalledPackages: React.Dispatch<React.SetStateAction<string[]>>;
  theme: TerminalTheme;
  fontSize: number;
  setFontSize?: React.Dispatch<React.SetStateAction<number>>;
  clearBufferSignal?: number;
  isMaximized?: boolean;
  isTerminalVisible?: boolean;
  onToggleMaximize?: () => void;
  onTransferToFile?: (content: string, suggestedFilename?: string) => void;
  systemMetrics?: SystemPerformanceMetrics;
  connectedWallet?: ConnectedWalletState | null;
  onOpenWalletModal?: (tab?: 'connect' | 'transfer' | 'seeds', destAddress?: string) => void;
  onConnectMetaMask?: () => Promise<ConnectedWalletState | null>;
  onConnectWatchOnly?: (
    address: string,
    labelOverride?: string
  ) => Promise<ConnectedWalletState | null>;
  onDisconnectWallet?: () => void;
  onSwitchWalletChain?: (chainId: string) => Promise<ConnectedWalletState | null>;
  onRequestWalletAccounts?: () => Promise<string[]>;
  onSignWalletMessage?: (message: string) => Promise<string>;
  onSendWalletTransfer?: (params: {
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
  onCallWalletRpc?: (method: string, params: unknown[]) => Promise<unknown>;
  onRefreshWalletBalance?: () => Promise<string | null>;
}

export default function Terminal({
  cwd,
  setCwd,
  fs,
  setFs,
  installedPackages,
  setInstalledPackages,
  theme,
  fontSize,
  setFontSize,
  clearBufferSignal,
  isMaximized = false,
  isTerminalVisible = true,
  onToggleMaximize,
  onTransferToFile,
  systemMetrics,
  connectedWallet = null,
  onOpenWalletModal,
  onConnectMetaMask,
  onConnectWatchOnly,
  onDisconnectWallet,
  onSwitchWalletChain,
  onRequestWalletAccounts,
  onSignWalletMessage,
  onSendWalletTransfer,
  onSendTokenTransfer,
  onCallWalletRpc,
  onRefreshWalletBalance
}: TerminalProps) {
  const restoredSessionRef = useRef<{ items: HistoryItem[]; wasRestored: boolean } | null>(null);
  if (restoredSessionRef.current === null) {
    restoredSessionRef.current = loadPersistedTerminalHistory();
  }

  const [history, setHistory] = useState<HistoryItem[]>(() => restoredSessionRef.current!.items);
  const [input, setInput] = useState('');
  const [commandHistory, setCommandHistory] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(CMD_HISTORY_STORAGE_KEY);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return ['uname -a', 'cat /etc/alpine-release', 'help'];
  });
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [draftInput, setDraftInput] = useState<string>('');

  // REPL history tracking
  const [replCommandHistory, setReplCommandHistory] = useState<string[]>([]);
  const [replHistoryIndex, setReplHistoryIndex] = useState<number>(-1);
  const [replDraftInput, setReplDraftInput] = useState<string>('');

  const [ctrlActive, setCtrlActive] = useState(false);
  const [altActive, setAltActive] = useState(false);

  // Screen sizing & copy/paste transfer UI states
  const [showAccessoryBar, setShowAccessoryBar] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : true
  );
  const [showQuickCommandBar, setShowQuickCommandBar] = useState(true);
  const [quickTarget, setQuickTarget] = useState('');
  const [activeQuickToolId, setActiveQuickToolId] = useState<string | null>(null);
  const [expandedOutput, setExpandedOutput] = useState<HistoryItem | null>(null);
  const [viewerWrapLines, setViewerWrapLines] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [transferToast, setTransferToast] = useState<string | null>(null);
  const [flashLatestEntry, setFlashLatestEntry] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [manualPasteText, setManualPasteText] = useState('');
  const [transferHistory, setTransferHistory] = useState<TransferEntry[]>(() => getTransferHistory());
  const [sessionLog, setSessionLog] = useState<SessionLogEntry[]>(() => getSessionLog());
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);

  // Autocomplete suggestion box & live snippet config state
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState<number>(0);
  const [autocompleteDismissed, setAutocompleteDismissed] = useState<boolean>(false);
  const [snippetConfigVersion, setSnippetConfigVersion] = useState<number>(0);

  // Zsh initialization environment & options (populated from ~/.zshrc on session start)
  const [shellEnv, setShellEnv] = useState<Record<string, string>>(() => ({ ...DEFAULT_SHELL_ENV }));
  const [shellOptions, setShellOptions] = useState<string[]>(['autocd', 'promptsubst']);
  const shellEnvRef = useRef(shellEnv);
  shellEnvRef.current = shellEnv;
  const shellOptionsRef = useRef(shellOptions);
  shellOptionsRef.current = shellOptions;
  const fsRef = useRef(fs);
  fsRef.current = fs;
  const installedPackagesRef = useRef(installedPackages);
  installedPackagesRef.current = installedPackages;
  const connectedWalletRef = useRef(connectedWallet);
  connectedWalletRef.current = connectedWallet;
  const walletActionsRef = useRef({
    onOpenWalletModal,
    onConnectMetaMask,
    onConnectWatchOnly,
    onDisconnectWallet,
    onSwitchWalletChain,
    onRequestWalletAccounts,
    onSignWalletMessage,
    onSendWalletTransfer,
    onSendTokenTransfer,
    onCallWalletRpc,
    onRefreshWalletBalance
  });
  walletActionsRef.current = {
    onOpenWalletModal,
    onConnectMetaMask,
    onConnectWatchOnly,
    onDisconnectWallet,
    onSwitchWalletChain,
    onRequestWalletAccounts,
    onSignWalletMessage,
    onSendWalletTransfer,
    onSendTokenTransfer,
    onCallWalletRpc,
    onRefreshWalletBalance
  };

  // Keep $WALLET, $METAMASK_ADDRESS, $WALLET_CHAIN, $WALLET_BALANCE & $EVM_RPC_URL synced with active wallet
  useEffect(() => {
    const walletVars = buildWalletShellEnvVars(connectedWallet);
    setShellEnv((prev) => {
      const next = { ...prev };
      WALLET_SHELL_ENV_KEYS.forEach((k) => {
        delete next[k];
      });
      Object.assign(next, walletVars);
      shellEnvRef.current = next;
      return next;
    });
  }, [
    connectedWallet?.address,
    connectedWallet?.chainId,
    connectedWallet?.chainLabel,
    connectedWallet?.providerName,
    connectedWallet?.nativeSymbol,
    connectedWallet?.balanceFormatted,
    connectedWallet?.ecosystem
  ]);

  // Reverse-i-search (Ctrl+R) state
  const [reverseSearchOpen, setReverseSearchOpen] = useState<boolean>(false);
  const [reverseSearchQuery, setReverseSearchQuery] = useState<string>('');
  const [reverseSearchIdx, setReverseSearchIdx] = useState<number>(0);

  // REPL States
  const [replMode, setReplMode] = useState<'python' | 'js' | 'nano' | 'htop' | null>(null);
  const [replHistory, setReplHistory] = useState<string[]>([]);
  const [replInput, setReplInput] = useState('');
  
  // Python REPL specific
  const [pyVars, setPyVars] = useState<Record<string, number>>({});
  
  // Nano Editor specific
  const [nanoFile, setNanoFile] = useState('untitled.txt');
  const [nanoContent, setNanoContent] = useState('');
  const [nanoStatus, setNanoStatus] = useState('New File');

  // htop Monitor specific
  const [processes, setProcesses] = useState<Process[]>([]);
  const [selectedPid, setSelectedPid] = useState<number>(1205);
  const [cpuUsage, setCpuUsage] = useState(12.4);
  const [ramUsage, setRamUsage] = useState(132.8);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const replInputRef = useRef<HTMLInputElement>(null);
  const nanoTextAreaRef = useRef<HTMLTextAreaElement>(null);
  const suggestionItemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const reverseSearchInputRef = useRef<HTMLInputElement>(null);
  const reverseSearchItemRefs = useRef<Array<HTMLDivElement | null>>([]);

  const autocompleteResult = useMemo(() => {
    if (replMode || !input.trim()) {
      return { suggestions: [], contextLabel: '', mode: 'command' as const };
    }
    return getTerminalAutocompleteSuggestions(input, installedPackages, fs, cwd);
  }, [replMode, input, installedPackages, fs, cwd, snippetConfigVersion]);

  const autocompleteSuggestions = autocompleteResult.suggestions;
  const activePrompt = useMemo(() => formatZshPrompt(shellEnv, cwd), [shellEnv, cwd]);
  const showAutocomplete =
    !replMode &&
    !reverseSearchOpen &&
    input.trim().length > 0 &&
    historyIndex === -1 &&
    !autocompleteDismissed &&
    autocompleteSuggestions.length > 0;

  const reverseSearchMatches = useMemo(() => {
    const q = reverseSearchQuery.trim().toLowerCase();
    const seen = new Set<string>();
    const results: Array<{ command: string; recencyIndex: number }> = [];
    for (let i = commandHistory.length - 1; i >= 0; i--) {
      const cmd = commandHistory[i];
      if (!cmd || seen.has(cmd)) continue;
      seen.add(cmd);
      if (!q || cmd.toLowerCase().includes(q)) {
        results.push({ command: cmd, recencyIndex: results.length + 1 });
      }
    }
    return results;
  }, [commandHistory, reverseSearchQuery]);

  useEffect(() => {
    setActiveSuggestionIdx(0);
  }, [input, autocompleteSuggestions.length]);

  useEffect(() => {
    setReverseSearchIdx(0);
  }, [reverseSearchQuery]);

  useEffect(() => {
    if (reverseSearchMatches.length === 0) {
      if (reverseSearchIdx !== 0) setReverseSearchIdx(0);
    } else if (reverseSearchIdx >= reverseSearchMatches.length) {
      setReverseSearchIdx(reverseSearchMatches.length - 1);
    }
  }, [reverseSearchMatches.length, reverseSearchIdx]);

  useEffect(() => {
    if (!reverseSearchOpen) return;
    const activeEl = reverseSearchItemRefs.current[reverseSearchIdx];
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [reverseSearchIdx, reverseSearchOpen]);

  useEffect(() => {
    if (!showAutocomplete) return;
    const activeEl = suggestionItemRefs.current[activeSuggestionIdx];
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeSuggestionIdx, showAutocomplete]);

  const handleShellInputChange = (nextVal: string) => {
    setInput(nextVal);
    setHistoryIndex(-1);
    setAutocompleteDismissed(false);
    setActiveSuggestionIdx(0);
  };

  const showToast = (msg: string) => {
    setTransferToast(msg);
    setTimeout(() => {
      setTransferToast(prev => (prev === msg ? null : prev));
    }, 1800);
  };

  useEffect(() => {
    const syncHistory = () => setTransferHistory(getTransferHistory());
    window.addEventListener('ish:transfer-buffer-updated', syncHistory);
    return () => window.removeEventListener('ish:transfer-buffer-updated', syncHistory);
  }, []);

  useEffect(() => {
    const onSnippetsConfigUpdated = () => setSnippetConfigVersion(v => v + 1);
    const onPrefillCommand = (e: Event) => {
      const custom = e as CustomEvent<string>;
      if (typeof custom.detail === 'string') {
        handleShellInputChange(custom.detail);
        setTimeout(() => {
          const el = inputRef.current;
          if (el) {
            el.focus();
            const len = custom.detail.length;
            el.setSelectionRange(len, len);
          }
        }, 0);
      }
    };
    window.addEventListener('ish:snippets-config-updated', onSnippetsConfigUpdated);
    window.addEventListener('ish:prefill-command', onPrefillCommand);
    return () => {
      window.removeEventListener('ish:snippets-config-updated', onSnippetsConfigUpdated);
      window.removeEventListener('ish:prefill-command', onPrefillCommand);
    };
  }, []);

  useEffect(() => {
    const syncLog = (e: Event) => {
      const custom = e as CustomEvent<SessionLogEntry[]>;
      if (Array.isArray(custom.detail)) {
        setSessionLog(custom.detail);
      } else {
        setSessionLog(getSessionLog());
      }
    };
    window.addEventListener('ish:session-log-updated', syncLog);
    return () => window.removeEventListener('ish:session-log-updated', syncLog);
  }, []);

  // Keep VFS /var/log/ish-session.log synchronized with persistent session log
  useEffect(() => {
    if (!fs['/var/log']) return;
    const formatted = formatSessionLogText(sessionLog);
    if (fs[SESSION_LOG_VFS_PATH]?.content !== formatted) {
      const nextFs = syncSessionLogToFs(fs, formatted);
      setFs(nextFs);
      savePersistedFS(nextFs);
    }
  }, [fs, sessionLog]);

  const handleExportLogFile = () => {
    const currentEntries = getSessionLog();
    const filename = downloadSessionLogFile(currentEntries);
    showToast(`Exported ${filename}`);
  };

  const handleClearLogEntries = () => {
    const resetEntries = clearSessionLog();
    setSessionLog(resetEntries);
    showToast('Session log reset');
  };

  const handleCopyAction = async (text: string, idKey: string, label = 'Command output') => {
    if (!text) {
      showToast('Nothing to copy yet');
      return;
    }
    await copyDataToClipboard(text, label);
    setCopiedId(idKey);
    showToast(`Copied (${text.length} chars)`);
    setTimeout(() => {
      setCopiedId(prev => (prev === idKey ? null : prev));
    }, 1500);
  };

  const handleCopyCurrentOrLast = async () => {
    const selection = window.getSelection()?.toString();
    if (selection && selection.trim().length > 0) {
      await handleCopyAction(selection, 'top-copy', 'Selected text');
      return;
    }
    if (replMode === 'nano') {
      await handleCopyAction(nanoContent, 'top-copy', `nano: ${nanoFile}`);
      return;
    }
    if (replMode === 'python' || replMode === 'js') {
      const lastLine = replHistory[replHistory.length - 1] || '';
      await handleCopyAction(lastLine, 'top-copy', `${replMode} output`);
      return;
    }
    const itemsWithOutput = history.filter(h => h.output && h.output.trim().length > 0);
    const last = itemsWithOutput[itemsWithOutput.length - 1];
    if (last) {
      await handleCopyAction(last.output, 'top-copy', last.command);
    } else if (input.trim().length > 0) {
      await handleCopyAction(input, 'top-copy', 'Current command');
    } else {
      showToast('No output available to copy');
    }
  };

  const applyPastedText = (text: string) => {
    if (!text) return;
    if (replMode === 'nano') {
      const textarea = nanoTextAreaRef.current;
      if (textarea) {
        const start = textarea.selectionStart ?? nanoContent.length;
        const end = textarea.selectionEnd ?? nanoContent.length;
        const nextVal = nanoContent.slice(0, start) + text + nanoContent.slice(end);
        setNanoContent(nextVal);
        setNanoStatus(`Pasted ${text.length} chars`);
        setTimeout(() => {
          textarea.focus();
          textarea.setSelectionRange(start + text.length, start + text.length);
        }, 0);
      } else {
        setNanoContent(prev => prev + text);
      }
      return;
    }

    if (replMode === 'python' || replMode === 'js') {
      const singleLine = text.replace(/\r?\n/g, ' ').trim();
      setReplInput(prev => prev + singleLine);
      replInputRef.current?.focus();
      return;
    }

    const sanitized = text.replace(/\r?\n+/g, ' && ').replace(/\s+&&\s+$/, '').trim();
    const el = inputRef.current;
    if (el) {
      const start = el.selectionStart ?? input.length;
      const end = el.selectionEnd ?? input.length;
      const nextVal = input.slice(0, start) + sanitized + input.slice(end);
      handleShellInputChange(nextVal);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + sanitized.length, start + sanitized.length);
      }, 0);
    } else {
      handleShellInputChange(input + sanitized);
    }
  };

  const handlePasteAction = async () => {
    const res = await readDataFromClipboard();
    if (res.text) {
      applyPastedText(res.text);
      showToast(res.source === 'system' ? 'Pasted from clipboard' : 'Pasted from transfer buffer');
      return;
    }
    // Open quick paste & transfer hub if browser denied clipboard read & buffer is empty
    const currentBuf = getTransferBuffer();
    setManualPasteText(currentBuf?.text || '');
    setIsTransferModalOpen(true);
  };

  // Auto scroll to bottom reliably (including when pane transitions from hidden to visible)
  useEffect(() => {
    if (!isTerminalVisible) return;
    const raf = window.requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [history, replHistory, replMode, nanoStatus, isTerminalVisible]);

  // Focus input on container click
  const focusInput = () => {
    const sel = window.getSelection()?.toString();
    if (sel && sel.length > 0) return; // Don't clear user's text selection on click
    if (replMode === 'nano') {
      nanoTextAreaRef.current?.focus();
    } else if (replMode) {
      replInputRef.current?.focus();
    } else {
      inputRef.current?.focus();
    }
  };

  // Programmatically clear terminal output buffer without requiring typing 'clear'
  const clearTerminalOutputBuffer = () => {
    setHistory([]);
    setReplHistory([]);
    setInput('');
    setReplInput('');
    setHistoryIndex(-1);
    setReplHistoryIndex(-1);
    setDraftInput('');
    setReplDraftInput('');
    setAutocompleteDismissed(false);
    setActiveSuggestionIdx(0);
    setCtrlActive(false);
    setAltActive(false);
    focusInput();
  };

  // React to programmatic clear signal from parent status bar
  useEffect(() => {
    if (clearBufferSignal && clearBufferSignal > 0) {
      clearTerminalOutputBuffer();
    }
  }, [clearBufferSignal]);

  // Global event listener for programmatic clear
  useEffect(() => {
    const handleCustomClear = () => {
      clearTerminalOutputBuffer();
    };
    window.addEventListener('ish:clear-terminal-buffer', handleCustomClear);
    return () => {
      window.removeEventListener('ish:clear-terminal-buffer', handleCustomClear);
    };
  }, []);

  useEffect(() => {
    focusInput();
  }, [replMode]);

  // htop simulation interval
  useEffect(() => {
    if (replMode !== 'htop') return;
    setProcesses(generateProcesses());
    
    const interval = setInterval(() => {
      setCpuUsage(prev => {
        const delta = (Math.random() - 0.5) * 10;
        return Math.max(2, Math.min(98, +(prev + delta).toFixed(1)));
      });
      setRamUsage(prev => {
        const delta = (Math.random() - 0.5) * 4;
        return Math.max(110, Math.min(480, +(prev + delta).toFixed(1)));
      });
      setProcesses(prev => 
        prev.map(p => {
          if (p.pid === 1205) {
            return { ...p, cpu: +(Math.random() * 8 + 0.5).toFixed(1) };
          }
          if (p.pid === 210 || p.pid === 124) {
            return { ...p, cpu: +(Math.random() * 2).toFixed(1) };
          }
          return p;
        })
      );
    }, 1500);

    return () => clearInterval(interval);
  }, [replMode]);

  useEffect(() => {
    if (!expandedOutput && !isTransferModalOpen && !isLogModalOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (expandedOutput) {
        setExpandedOutput(null);
      } else if (isTransferModalOpen) {
        setIsTransferModalOpen(false);
      } else if (isLogModalOpen) {
        setIsLogModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [expandedOutput, isTransferModalOpen, isLogModalOpen]);

  const runDirectCommand = (rawCmd: string, options?: { isStartup?: boolean }) => {
    const trimmedRaw = rawCmd.trim();
    if (!trimmedRaw) return;

    const sanitized = preprocessCommandString(rawCmd);
    if (!sanitized) {
      if (trimmedRaw.startsWith('#')) {
        const displayTime = new Date().toLocaleTimeString();
        setHistory(prev => [
          ...prev,
          {
            command: trimmedRaw,
            output: '',
            cwd: cwdRef.current,
            timestamp: displayTime,
            isError: false
          }
        ]);
        setInput('');
      }
      return;
    }
    const command = sanitized;

    notifySystemActivity(command);

    const activeCwd = cwdRef.current;
    const activeFs = fsRef.current;
    const activePkgs = installedPackagesRef.current;
    const activeEnv = shellEnvRef.current;

    // Expand persistent user snippets/aliases BEFORE async wallet interception so aliases work for wallet commands too
    let effectiveCommand = command;
    let appliedSnippets: string[] | undefined;
    if (!options?.isStartup) {
      const snippetExp = expandUserSnippetCommand(command, activeFs, getConfiguredSnippetFiles());
      if (snippetExp.matchedNames.length > 0 && snippetExp.expanded) {
        effectiveCommand = snippetExp.expanded;
        appliedSnippets = snippetExp.matchedNames;
      }
    }

    // Intercept async MetaMask / live Web3 RPC CLI commands (e.g. wallet connect/balance/chain/sign/rpc/send or live eth_* curl)
    if (!options?.isStartup && shouldInterceptAsyncWalletCommand(effectiveCommand, activeEnv)) {
      setReverseSearchOpen(false);
      setReverseSearchQuery('');
      setReverseSearchIdx(0);
      setInput('');
      setHistoryIndex(-1);
      setDraftInput('');
      setAutocompleteDismissed(false);
      setActiveSuggestionIdx(0);
      setCtrlActive(false);
      setAltActive(false);

      setCommandHistory((prev) => {
        const updated = prev.length > 0 && prev[prev.length - 1] === command ? prev : [...prev, command];
        try {
          localStorage.setItem(CMD_HISTORY_STORAGE_KEY, JSON.stringify(updated.slice(-100)));
        } catch {}
        return updated;
      });

      showToast('Executing MetaMask / Web3 command...');
      const actions = walletActionsRef.current;

      void executeAsyncWalletCommand(
        effectiveCommand,
        {
          connectedWallet: connectedWalletRef.current || null,
          shellEnv: activeEnv,
          installedPackages: activePkgs,
          onConnectMetaMask: actions.onConnectMetaMask || (async () => null),
          onConnectWatchOnly: actions.onConnectWatchOnly,
          onDisconnectWallet: actions.onDisconnectWallet,
          onOpenWalletModal:
            actions.onOpenWalletModal ||
            ((tab = 'connect', destAddress?: string) => {
              window.dispatchEvent(
                new CustomEvent('ish:open-wallet-modal', { detail: { tab, destAddress } })
              );
            }),
          onSwitchWalletChain: actions.onSwitchWalletChain || (async () => null),
          onRequestWalletAccounts: actions.onRequestWalletAccounts || (async () => []),
          onSignWalletMessage:
            actions.onSignWalletMessage ||
            (async () => {
              throw new Error('Wallet signing handler unavailable');
            }),
          onSendWalletTransfer:
            actions.onSendWalletTransfer ||
            (async () => {
              throw new Error('Wallet transfer handler unavailable');
            }),
          onSendTokenTransfer: actions.onSendTokenTransfer,
          onCallWalletRpc:
            actions.onCallWalletRpc ||
            (async () => {
              throw new Error('Wallet RPC handler unavailable');
            }),
          onRefreshWalletBalance: actions.onRefreshWalletBalance || (async () => null)
        },
        (seg, fallbackState) => {
          const r = parseAndExecuteCommand(
            seg,
            fallbackState.cwd,
            fallbackState.fs,
            fallbackState.installedPackages,
            systemMetrics,
            {
              skipSnippetExpansion: true,
              env: fallbackState.env
            }
          );
          return {
            output: r.output,
            isError: r.isError,
            isClear: r.isClear,
            newFs: r.newFs,
            newCwd: r.newCwd,
            newEnv: r.newEnv,
            launchRepl: r.launchRepl,
            nanoTarget: r.nanoTarget,
            openImportModal: r.openImportModal,
            openFilePath: r.openFilePath
          };
        },
        { cwd: activeCwd, fs: activeFs }
      ).then((asyncRes) => {
        playRetroCommandSound(asyncRes.isError ? 'error' : asyncRes.isClear ? 'clear' : 'exec');

        if (asyncRes.newEnv) {
          shellEnvRef.current = asyncRes.newEnv;
          setShellEnv(asyncRes.newEnv);
        }

        if (!asyncRes.isError && /\bapk\b/.test(effectiveCommand)) {
          const pkgsToInstall: string[] = [];
          const addMatches = effectiveCommand.match(/\bapk\s+(?:-[a-zA-Z0-9-]+\s+)*add\s+([^&|;]+)/g);
          if (addMatches) {
            addMatches.forEach((m) => {
              const tokens = m.trim().split(/\s+/);
              const addIdx = tokens.indexOf('add');
              const pkgArgs = (addIdx >= 0 ? tokens.slice(addIdx + 1) : tokens.slice(2)).filter(
                (p) => !p.startsWith('-')
              );
              pkgArgs.forEach((pkg) => {
                const lower = pkg.toLowerCase();
                if (BUNDLE_ALIASES[lower]) {
                  pkgsToInstall.push(...BUNDLE_ALIASES[lower]);
                } else {
                  pkgsToInstall.push(pkg);
                }
              });
            });
          }
          if (pkgsToInstall.length > 0) {
            setInstalledPackages((prev) => {
              const merged = Array.from(new Set([...prev, ...pkgsToInstall]));
              installedPackagesRef.current = merged;
              try {
                localStorage.setItem('ish_web_packages', JSON.stringify(merged));
              } catch {}
              return merged;
            });
          }

          const pkgsToRemove = new Set<string>();
          const delMatches = effectiveCommand.match(/\bapk\s+(?:-[a-zA-Z0-9-]+\s+)*del\s+([^&|;]+)/g);
          if (delMatches) {
            delMatches.forEach((m) => {
              const tokens = m.trim().split(/\s+/);
              const delIdx = tokens.indexOf('del');
              const pkgArgs = (delIdx >= 0 ? tokens.slice(delIdx + 1) : tokens.slice(2)).filter(
                (p) => !p.startsWith('-')
              );
              pkgArgs.forEach((pkg) => pkgsToRemove.add(pkg));
            });
          }
          if (pkgsToRemove.size > 0) {
            setInstalledPackages((prev) => {
              const filtered = prev.filter((p) => !pkgsToRemove.has(p));
              installedPackagesRef.current = filtered;
              try {
                localStorage.setItem('ish_web_packages', JSON.stringify(filtered));
              } catch {}
              return filtered;
            });
          }
        }

        const displayTime = new Date().toLocaleTimeString();
        if (asyncRes.isClear) {
          setHistory([]);
        } else {
          setHistory((prev) => [
            ...prev,
            {
              command,
              output: asyncRes.output,
              cwd: activeCwd,
              timestamp: displayTime,
              isError: asyncRes.isError,
              expandedCommand: appliedSnippets ? effectiveCommand : undefined,
              appliedSnippets
            }
          ]);
        }

        const updatedLog = appendSessionLogEntry({
          displayTime,
          cwd: activeCwd,
          command,
          output: asyncRes.isClear ? '[Terminal screen buffer cleared]' : asyncRes.output,
          isError: asyncRes.isError,
          mode: 'shell'
        });
        setSessionLog(updatedLog);

        if (asyncRes.newCwd) {
          cwdRef.current = asyncRes.newCwd;
          setCwd(asyncRes.newCwd);
        }

        const baseFs = asyncRes.newFs || fsRef.current;
        const nextFsWithLog = syncSessionLogToFs(baseFs, formatSessionLogText(updatedLog));
        fsRef.current = nextFsWithLog;
        setFs(nextFsWithLog);
        savePersistedFS(nextFsWithLog);

        if (asyncRes.launchRepl) {
          setReplMode(asyncRes.launchRepl);
          setReplHistory([]);
          if (asyncRes.launchRepl === 'nano') {
            const filename = asyncRes.nanoTarget || 'untitled.txt';
            setNanoFile(filename);
            const absPath = resolveAbsolutePath(asyncRes.newCwd || activeCwd, filename);
            const node = getNode(nextFsWithLog, absPath);
            if (node && node.type === 'file') {
              setNanoContent(node.content || '');
              setNanoStatus(`Opened '${filename}' (${node.size} bytes)`);
            } else {
              setNanoContent('');
              setNanoStatus(`New File: '${filename}'`);
            }
          } else if (asyncRes.launchRepl === 'python') {
            setReplHistory([
              'Python 3.11.5 (default, Aug 24 2023, 12:23:45)',
              '[GCC 12.2.1 20220924] on linux',
              'Type "help", "copyright", "credits" or "license" for more information.'
            ]);
          } else if (asyncRes.launchRepl === 'js') {
            setReplHistory([
              'Welcome to iSH Node REPL (V8 v12.4.254.14-node.9)',
              'Type ".exit" or "exit" to exit.'
            ]);
          }
        }

        if (asyncRes.openImportModal) {
          window.dispatchEvent(
            new CustomEvent('ish:open-import-modal', { detail: asyncRes.openImportModal })
          );
        }
        if (asyncRes.openFilePath) {
          window.dispatchEvent(
            new CustomEvent('ish:open-file-in-editor', { detail: asyncRes.openFilePath })
          );
        }

        showToast(asyncRes.isError ? 'Wallet command failed' : 'Wallet command complete');
      }).catch((err: unknown) => {
        playRetroCommandSound('error');
        const message = err instanceof Error && err.message ? err.message : 'Wallet RPC or provider request failed.';
        const displayTime = new Date().toLocaleTimeString();
        setHistory((prev) => [
          ...prev,
          {
            command,
            output: `wallet error: ${message}`,
            cwd: activeCwd,
            timestamp: displayTime,
            isError: true,
            expandedCommand: appliedSnippets ? effectiveCommand : undefined,
            appliedSnippets
          }
        ]);
        const updatedLog = appendSessionLogEntry({
          displayTime,
          cwd: activeCwd,
          command,
          output: `wallet error: ${message}`,
          isError: true,
          mode: 'shell'
        });
        setSessionLog(updatedLog);
        const nextFsWithLog = syncSessionLogToFs(fsRef.current, formatSessionLogText(updatedLog));
        fsRef.current = nextFsWithLog;
        setFs(nextFsWithLog);
        savePersistedFS(nextFsWithLog);
        showToast('Wallet command failed');
      });
      return;
    }

    // Execute standard command (with automatic User Snippet macro/alias expansion and active shellEnv)
    let res = parseAndExecuteCommand(command, activeCwd, activeFs, activePkgs, systemMetrics, {
      env: activeEnv
    });
    if (!options?.isStartup) {
      playRetroCommandSound(res.isError ? 'error' : res.isClear ? 'clear' : 'exec');
    }
    setReverseSearchOpen(false);
    setReverseSearchQuery('');
    setReverseSearchIdx(0);

    if (res.newEnv) {
      shellEnvRef.current = res.newEnv;
      setShellEnv(res.newEnv);
    }

    // Handle `source ~/.zshrc` / `. <rcfile>` execution dynamically
    let sourcedAddedPkgs: string[] = [];
    let sourcedRemovedPkgs: string[] = [];
    if (res.sourcePath) {
      const sourced = executeZshrcFile({
        fs: res.newFs || activeFs,
        cwd: res.newCwd || activeCwd,
        installedPackages: activePkgs,
        initialEnv: res.newEnv || shellEnvRef.current,
        initialOptions: shellOptionsRef.current,
        targetPath: res.sourcePath,
        runCommand: (cmdLine, curCwd, curFs, curPkgs, curEnv) =>
          parseAndExecuteCommand(cmdLine, curCwd, curFs, curPkgs, systemMetrics, { env: curEnv })
      });
      shellEnvRef.current = sourced.env;
      setShellEnv(sourced.env);
      shellOptionsRef.current = sourced.shellOptions;
      setShellOptions(sourced.shellOptions);
      sourcedAddedPkgs = sourced.addedPackages;
      sourcedRemovedPkgs = sourced.removedPackages;
      setSnippetConfigVersion(v => v + 1);

      const sourcedOutput =
        sourced.outputs.join('\n').trim() ||
        `[.zshrc] Sourced ${sourced.path} (${sourced.executedCount} statements applied)`;
      res = {
        ...res,
        output: sourcedOutput,
        isError: sourced.hasErrors,
        newFs: sourced.fs,
        newCwd: sourced.cwd,
        newEnv: sourced.env
      };
    }

    const commandForPkgSync = res.expandedCommand || command;

    // Update package state if we caught "apk add" successfully (including flags before add, expanded snippet macros & chains)
    if ((!res.isError && /\bapk\b/.test(commandForPkgSync)) || sourcedAddedPkgs.length > 0) {
      const pkgsToInstall: string[] = [...sourcedAddedPkgs];
      if (!res.isError) {
        const addMatches = commandForPkgSync.match(/\bapk\s+(?:-[a-zA-Z0-9-]+\s+)*add\s+([^&|;]+)/g);
        if (addMatches) {
          addMatches.forEach(match => {
            const tokens = match.trim().split(/\s+/);
            const addIdx = tokens.indexOf('add');
            const parts = (addIdx >= 0 ? tokens.slice(addIdx + 1) : tokens.slice(2)).filter(
              p => !p.startsWith('-')
            );
            parts.forEach(pkg => {
              const lower = pkg.toLowerCase();
              if (BUNDLE_ALIASES[lower]) {
                pkgsToInstall.push(...BUNDLE_ALIASES[lower]);
              } else {
                pkgsToInstall.push(pkg);
              }
            });
          });
        }
      }
      if (pkgsToInstall.length > 0) {
        setInstalledPackages(prev => {
          const merged = Array.from(new Set([...prev, ...pkgsToInstall]));
          installedPackagesRef.current = merged;
          try {
            localStorage.setItem('ish_web_packages', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    }

    if ((!res.isError && /\bapk\b/.test(commandForPkgSync)) || sourcedRemovedPkgs.length > 0) {
      const pkgsToRemove = new Set<string>(sourcedRemovedPkgs);
      if (!res.isError) {
        const delMatches = commandForPkgSync.match(/\bapk\s+(?:-[a-zA-Z0-9-]+\s+)*del\s+([^&|;]+)/g);
        if (delMatches) {
          delMatches.forEach(match => {
            const tokens = match.trim().split(/\s+/);
            const delIdx = tokens.indexOf('del');
            const parts = (delIdx >= 0 ? tokens.slice(delIdx + 1) : tokens.slice(2)).filter(
              p => !p.startsWith('-')
            );
            parts.forEach(pkg => pkgsToRemove.add(pkg));
          });
        }
      }
      if (pkgsToRemove.size > 0) {
        setInstalledPackages(prev => {
          const filtered = prev.filter(p => !pkgsToRemove.has(p));
          installedPackagesRef.current = filtered;
          try {
            localStorage.setItem('ish_web_packages', JSON.stringify(filtered));
          } catch {}
          return filtered;
        });
      }
    }

    if (res.isClear) {
      setHistory([]);
    } else {
      setHistory(prev => [
        ...prev,
        {
          command,
          output: res.output,
          cwd: activeCwd,
          timestamp: new Date().toLocaleTimeString(),
          isError: res.isError,
          expandedCommand: res.expandedCommand,
          appliedSnippets: res.appliedSnippets
        }
      ]);
    }

    const updatedLog = appendSessionLogEntry({
      displayTime: new Date().toLocaleTimeString(),
      cwd: activeCwd,
      command,
      output: res.isClear ? '[Terminal screen buffer cleared]' : res.output,
      isError: res.isError,
      mode: 'shell'
    });
    setSessionLog(updatedLog);

    if (res.newCwd) {
      cwdRef.current = res.newCwd;
      setCwd(res.newCwd);
    }
    const baseFs = res.newFs || activeFs;
    const nextFsWithLog = syncSessionLogToFs(baseFs, formatSessionLogText(updatedLog));
    fsRef.current = nextFsWithLog;
    setFs(nextFsWithLog);
    savePersistedFS(nextFsWithLog);

    if (res.launchRepl) {
      setReplMode(res.launchRepl);
      setReplHistory([]);
      
      if (res.launchRepl === 'nano') {
        const filename = res.nanoTarget || 'untitled.txt';
        setNanoFile(filename);
        const targetCwd = res.newCwd || activeCwd;
        const absPath = resolveAbsolutePath(targetCwd, filename);
        const node = getNode(nextFsWithLog, absPath);
        if (node && node.type === 'file') {
          setNanoContent(node.content || '');
          setNanoStatus(`Opened '${filename}' (${node.size} bytes)`);
        } else {
          setNanoContent('');
          setNanoStatus(`New File: '${filename}'`);
        }
      } else if (res.launchRepl === 'python') {
        setReplHistory([
          'Python 3.11.5 (default, Aug 24 2023, 12:23:45)',
          '[GCC 12.2.1 20220924] on linux',
          'Type "help", "copyright", "credits" or "license" for more information.'
        ]);
      } else if (res.launchRepl === 'js') {
        setReplHistory([
          'Welcome to iSH Node REPL (V8 v12.4.254.14-node.9)',
          'Type ".exit" or "exit" to exit.'
        ]);
      }
    }

    if (res.openImportModal) {
      window.dispatchEvent(
        new CustomEvent('ish:open-import-modal', { detail: res.openImportModal })
      );
    }

    if (res.openFilePath) {
      window.dispatchEvent(
        new CustomEvent('ish:open-file-in-editor', { detail: res.openFilePath })
      );
    }

    // Save to command history (avoid consecutive duplicates; avoid duplicating startup commands across reloads)
    setCommandHistory(prev => {
      let updated = prev;
      if (options?.isStartup) {
        if (!prev.includes(command)) {
          updated = [...prev, command];
        }
      } else {
        updated = prev.length > 0 && prev[prev.length - 1] === command ? prev : [...prev, command];
      }
      try {
        localStorage.setItem('ish_web_cmd_history', JSON.stringify(updated.slice(-100)));
      } catch {}
      return updated;
    });

    setInput('');
    setHistoryIndex(-1);
    setDraftInput('');
    setAutocompleteDismissed(false);
    setActiveSuggestionIdx(0);
    setCtrlActive(false);
    setAltActive(false);
  };

  const runDirectCommandRef = useRef(runDirectCommand);
  runDirectCommandRef.current = runDirectCommand;

  const isFsReady = Boolean(fs['/']);
  const zshrcInitializedRef = useRef(false);
  const startupInitializedRef = useRef(false);
  const startupQueueRef = useRef<string[]>([]);

  // Parse and execute ~/.zshrc from the user's home directory upon every session start
  useEffect(() => {
    if (!isFsReady || zshrcInitializedRef.current) return;
    zshrcInitializedRef.current = true;

    const zshrcResult = executeZshrcFile({
      fs: fsRef.current,
      cwd: cwdRef.current,
      installedPackages: installedPackagesRef.current,
      initialEnv: shellEnvRef.current,
      initialOptions: shellOptionsRef.current,
      runCommand: (cmdLine, curCwd, curFs, curPkgs, curEnv) =>
        parseAndExecuteCommand(cmdLine, curCwd, curFs, curPkgs, systemMetrics, { env: curEnv })
    });

    if (zshrcResult.found) {
      shellEnvRef.current = zshrcResult.env;
      setShellEnv(zshrcResult.env);
      shellOptionsRef.current = zshrcResult.shellOptions;
      setShellOptions(zshrcResult.shellOptions);

      if (zshrcResult.addedPackages.length > 0 || zshrcResult.removedPackages.length > 0) {
        setInstalledPackages(prev => {
          const next = new Set([...prev, ...zshrcResult.addedPackages]);
          zshrcResult.removedPackages.forEach(p => next.delete(p));
          const merged = Array.from(next);
          installedPackagesRef.current = merged;
          try {
            localStorage.setItem('ish_web_packages', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }

      if (zshrcResult.cwd !== cwdRef.current) {
        cwdRef.current = zshrcResult.cwd;
        setCwd(zshrcResult.cwd);
      }

      if (zshrcResult.fs !== fsRef.current) {
        fsRef.current = zshrcResult.fs;
        setFs(zshrcResult.fs);
        savePersistedFS(zshrcResult.fs);
      }

      setSnippetConfigVersion(v => v + 1);

      const outputText = zshrcResult.outputs.join('\n').trim();
      if (!restoredSessionRef.current?.wasRestored || zshrcResult.hasErrors) {
        const displayOutput =
          outputText ||
          `[.zshrc] Sourced ${zshrcResult.path} (${zshrcResult.executedCount} statements applied)`;
        const displayTime = new Date().toLocaleTimeString();
        setHistory(prev => [
          ...prev,
          {
            command: 'source ~/.zshrc',
            output: displayOutput,
            cwd: cwdRef.current,
            timestamp: displayTime,
            isError: zshrcResult.hasErrors
          }
        ]);
        const updatedLog = appendSessionLogEntry({
          displayTime,
          cwd: cwdRef.current,
          command: 'source ~/.zshrc',
          output: displayOutput,
          isError: zshrcResult.hasErrors,
          mode: 'shell'
        });
        setSessionLog(updatedLog);
      }
    }
  }, [isFsReady]);

  // Automatically persist entire terminal session history to localStorage as a JSON array
  useEffect(() => {
    savePersistedTerminalHistory(history);
  }, [history]);

  // Listen for remote history clear action triggered from Roots & OS tab
  useEffect(() => {
    const handleRemoteHistoryCleared = (e: Event) => {
      const custom = e as CustomEvent<{ clearCommandRecall?: boolean } | undefined>;
      setHistory([]);
      setExpandedOutput(null);
      if (custom.detail?.clearCommandRecall) {
        setCommandHistory([]);
        setHistoryIndex(-1);
        setDraftInput('');
      }
      showToast('Terminal session history cleared');
    };
    window.addEventListener('ish:terminal-history-cleared', handleRemoteHistoryCleared);
    return () => window.removeEventListener('ish:terminal-history-cleared', handleRemoteHistoryCleared);
  }, []);

  // Automatically execute `apk update` and `apk upgrade` on a fresh session after VFS hydration
  useEffect(() => {
    if (!isFsReady || restoredSessionRef.current?.wasRestored) return;

    if (!startupInitializedRef.current) {
      startupInitializedRef.current = true;
      startupQueueRef.current = ['apk update', 'apk upgrade'];
      const firstCmd = startupQueueRef.current.shift();
      if (firstCmd) {
        runDirectCommandRef.current(firstCmd, { isStartup: true });
      }
    }

    if (startupQueueRef.current.length === 0) return;

    const timer = window.setTimeout(() => {
      const nextCmd = startupQueueRef.current.shift();
      if (nextCmd) {
        runDirectCommandRef.current(nextCmd, { isStartup: true });
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [isFsReady]);

  useEffect(() => {
    const handleCustomCommand = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setExpandedOutput(null);
        setReplMode(null);
        setFlashLatestEntry(true);
        window.setTimeout(() => setFlashLatestEntry(false), 1200);
        showToast(`$ ${customEvent.detail.split('\n')[0]}`);
        runDirectCommandRef.current(customEvent.detail);
      }
    };
    window.addEventListener('ish:execute-command', handleCustomCommand);
    return () => window.removeEventListener('ish:execute-command', handleCustomCommand);
  }, []);

  const cwdRef = useRef(cwd);
  cwdRef.current = cwd;

  useEffect(() => {
    const handleTerminalFeedback = (e: Event) => {
      const customEvent = e as CustomEvent<{
        command?: string;
        output?: string;
        isError?: boolean;
      }>;
      const detail = customEvent.detail;
      if (!detail || typeof detail.output !== 'string') return;

      const commandLabel = detail.command || '[wallet-check]';
      const isError = Boolean(detail.isError);
      const displayTime = new Date().toLocaleTimeString();

      setExpandedOutput(null);
      setReplMode(null);
      setFlashLatestEntry(true);
      window.setTimeout(() => setFlashLatestEntry(false), 1200);
      showToast(isError ? 'Wallet check failed' : 'Wallet check passed');
      playRetroCommandSound(isError ? 'error' : 'exec');

      setHistory(prev => [
        ...prev,
        {
          command: commandLabel,
          output: detail.output!,
          cwd: cwdRef.current,
          timestamp: displayTime,
          isError
        }
      ]);

      const updatedLog = appendSessionLogEntry({
        displayTime,
        cwd: cwdRef.current,
        command: commandLabel,
        output: detail.output,
        isError,
        mode: 'shell'
      });
      setSessionLog(updatedLog);
    };

    window.addEventListener('ish:terminal-feedback', handleTerminalFeedback);
    return () => window.removeEventListener('ish:terminal-feedback', handleTerminalFeedback);
  }, []);

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runDirectCommand(input);
  };

  const quickActionTools = useMemo(() => {
    const cleanTarget = quickTarget.trim();
    const hostTarget = cleanTarget
      ? cleanTarget.replace(/^https?:\/\//i, '').split('/')[0] || 'scanme.nmap.org'
      : 'scanme.nmap.org';
    const urlTarget = cleanTarget
      ? cleanTarget.startsWith('http://') || cleanTarget.startsWith('https://')
        ? cleanTarget
        : `https://${cleanTarget}`
      : 'https://example.com';
    const whoisTarget = cleanTarget
      ? cleanTarget.replace(/^https?:\/\//i, '').split('/')[0] || 'example.com'
      : 'example.com';
    const pingTarget = cleanTarget
      ? cleanTarget.replace(/^https?:\/\//i, '').split('/')[0] || '8.8.8.8'
      : '8.8.8.8';

    return [
      {
        id: 'nmap',
        label: 'nmap',
        command: `nmap -sT --top-ports 20 ${hostTarget}`,
        requiredPkg: 'nmap',
        title: `Run TCP port scan: nmap -sT --top-ports 20 ${hostTarget}`,
        accentClass:
          'text-cyan-200 border-cyan-700/60 bg-cyan-950/45 hover:bg-cyan-900/70 hover:border-cyan-500/80',
        Icon: Radar
      },
      {
        id: 'curl',
        label: 'curl',
        command: `curl -I ${urlTarget}`,
        requiredPkg: 'curl',
        title: `Inspect HTTP headers: curl -I ${urlTarget}`,
        accentClass:
          'text-emerald-200 border-emerald-700/60 bg-emerald-950/45 hover:bg-emerald-900/70 hover:border-emerald-500/80',
        Icon: Globe
      },
      {
        id: 'openssl',
        label: 'openssl',
        command: 'openssl rand -hex 32',
        requiredPkg: 'openssl',
        title: 'Generate 256-bit cryptographic hex key: openssl rand -hex 32',
        accentClass:
          'text-amber-200 border-amber-700/60 bg-amber-950/45 hover:bg-amber-900/70 hover:border-amber-500/80',
        Icon: Lock
      },
      {
        id: 'whois',
        label: 'whois',
        command: `whois ${whoisTarget}`,
        requiredPkg: 'whois',
        title: `Domain & WHOIS lookup: whois ${whoisTarget}`,
        accentClass:
          'text-indigo-200 border-indigo-700/60 bg-indigo-950/45 hover:bg-indigo-900/70 hover:border-indigo-500/80',
        Icon: Search
      },
      {
        id: 'tcpdump',
        label: 'tcpdump',
        command: 'tcpdump -c 5',
        requiredPkg: 'tcpdump',
        title: 'Capture packet sample: tcpdump -c 5',
        accentClass:
          'text-sky-200 border-sky-700/60 bg-sky-950/45 hover:bg-sky-900/70 hover:border-sky-500/80',
        Icon: Activity
      },
      {
        id: 'ping',
        label: 'ping',
        command: `ping ${pingTarget}`,
        requiredPkg: undefined,
        title: `ICMP latency probe: ping ${pingTarget}`,
        accentClass:
          'text-neutral-200 border-neutral-700 bg-neutral-900 hover:bg-neutral-800 hover:border-neutral-500',
        Icon: Zap
      },
      {
        id: 'ps',
        label: 'ps',
        command: 'ps',
        requiredPkg: undefined,
        title: 'List active processes: ps',
        accentClass:
          'text-neutral-200 border-neutral-700 bg-neutral-900 hover:bg-neutral-800 hover:border-neutral-500',
        Icon: Play
      }
    ];
  }, [quickTarget]);

  const handleRunQuickTool = (tool: {
    id: string;
    label: string;
    command: string;
    requiredPkg?: string;
  }) => {
    setExpandedOutput(null);
    setReplMode(null);
    setActiveQuickToolId(tool.id);
    window.setTimeout(() => {
      setActiveQuickToolId((prev) => (prev === tool.id ? null : prev));
    }, 350);

    if (tool.requiredPkg && !installedPackagesRef.current.includes(tool.requiredPkg)) {
      runDirectCommand(`apk add ${tool.requiredPkg}`);
    }
    runDirectCommand(tool.command);
    setFlashLatestEntry(true);
    window.setTimeout(() => setFlashLatestEntry(false), 900);
    showToast(`$ ${tool.command}`);
    focusInput();
  };

  const handleReplSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const line = replInput.trim();
    if (!line) {
      setReplHistory(prev => [...prev, '>>> ']);
      return;
    }

    setReplHistory(prev => [...prev, `${replMode === 'python' ? '>>>' : '>'} ${replInput}`]);

    if (replMode === 'python') {
      if (line === 'quit()' || line === 'exit()') {
        setReplMode(null);
        setReplInput('');
        setReplHistoryIndex(-1);
        setReplDraftInput('');
        return;
      }

      // Simple math / variable parser for Python REPL
      let out = '';
      try {
        if (line === 'help') {
          out = 'Type math expressions or variable assignments, e.g. x = 5, x + 10. Type exit() to quit.';
        } else if (line.includes('=')) {
          const parts = line.split('=');
          const varName = parts[0].trim();
          const expr = parts[1].trim();
          
          // Basic sanitize & evaluate mathematical expression
          const sanitizedExpr = expr.replace(/[a-zA-Z_]+/g, (m) => pyVars[m] !== undefined ? String(pyVars[m]) : '0');
          // Safe eval for arithmetic
          const val = Function(`"use strict"; return (${sanitizedExpr})`)();
          
          if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(varName)) {
            setPyVars(prev => ({ ...prev, [varName]: val }));
            out = '';
          } else {
            out = 'SyntaxError: invalid syntax';
          }
        } else {
          // evaluate expression
          const sanitizedExpr = line.replace(/[a-zA-Z_]+/g, (m) => {
            if (m === 'print') return 'console.log';
            return pyVars[m] !== undefined ? String(pyVars[m]) : m;
          });
          
          if (sanitizedExpr.startsWith('print(') && sanitizedExpr.endsWith(')')) {
            const inner = sanitizedExpr.substring(6, sanitizedExpr.length - 1);
            const val = Function(`"use strict"; return (${inner})`)();
            out = String(val);
          } else {
            const val = Function(`"use strict"; return (${sanitizedExpr})`)();
            out = val !== undefined ? String(val) : '';
          }
        }
      } catch (err) {
        out = `NameError: name is not defined or syntax is invalid`;
      }
      if (out) setReplHistory(prev => [...prev, out]);
      const updatedLog = appendSessionLogEntry({
        displayTime: new Date().toLocaleTimeString(),
        cwd,
        command: line,
        output: out || '',
        isError: out.startsWith('NameError:') || out.startsWith('SyntaxError:'),
        mode: 'python'
      });
      setSessionLog(updatedLog);
    } else if (replMode === 'js') {
      if (line === '.exit' || line === 'exit') {
        setReplMode(null);
        setReplInput('');
        setReplHistoryIndex(-1);
        setReplDraftInput('');
        return;
      }

      let out = '';
      let isJsError = false;
      try {
        const res = Function(`"use strict"; return (${line})`)();
        out = res !== undefined ? String(res) : 'undefined';
      } catch (err: any) {
        out = `Error: ${err.message}`;
        isJsError = true;
      }
      setReplHistory(prev => [...prev, out]);
      const updatedLog = appendSessionLogEntry({
        displayTime: new Date().toLocaleTimeString(),
        cwd,
        command: line,
        output: out,
        isError: isJsError,
        mode: 'js'
      });
      setSessionLog(updatedLog);
    }

    setReplCommandHistory(prev => {
      return prev.length > 0 && prev[prev.length - 1] === line ? prev : [...prev, line];
    });

    setReplInput('');
    setReplHistoryIndex(-1);
    setReplDraftInput('');
  };

  const applyAutocompleteSuggestion = (item: CommandSuggestion, executeImmediately = false) => {
    const needsTrailingSpace =
      Boolean(item.expectsArgument) &&
      !item.insertText.endsWith(' ') &&
      !item.insertText.endsWith('/');
    const nextValue = needsTrailingSpace ? `${item.insertText} ` : item.insertText;

    if (executeImmediately) {
      runDirectCommand(nextValue);
      return;
    }

    handleShellInputChange(nextValue);
    setTimeout(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextValue.length, nextValue.length);
      }
    }, 0);
  };

  // Auto-complete based on dynamic suggestions (commands / apk packages / paths)
  const triggerTabCompletion = () => {
    if (!replMode && autocompleteSuggestions.length > 0) {
      const selected = autocompleteSuggestions[activeSuggestionIdx] || autocompleteSuggestions[0];
      applyAutocompleteSuggestion(selected);
      return;
    }

    const parentNode = getNode(fs, cwd);
    if (parentNode && parentNode.children) {
      const typing = replMode ? replInput : input;
      const matching = parentNode.children.filter(name => name.startsWith(typing));
      if (matching.length === 1) {
        if (replMode) setReplInput(matching[0]);
        else handleShellInputChange(matching[0]);
      } else if (matching.length > 1) {
        // Print possibilities in terminal stream
        if (replMode) {
          setReplHistory(prev => [...prev, matching.join('  ')]);
        } else {
          setHistory(prev => [
            ...prev,
            {
              command: typing,
              output: matching.join('  '),
              cwd,
              timestamp: new Date().toLocaleTimeString()
            }
          ]);
        }
      }
    }
  };

  // Cycle through command history with Up/Down arrows
  const navigateHistory = (direction: 'up' | 'down') => {
    if (replMode === 'python' || replMode === 'js') {
      if (replCommandHistory.length === 0) return;

      if (direction === 'up') {
        if (replHistoryIndex === -1) {
          setReplDraftInput(replInput);
          const newIdx = replCommandHistory.length - 1;
          setReplHistoryIndex(newIdx);
          setReplInput(replCommandHistory[newIdx]);
        } else if (replHistoryIndex > 0) {
          const newIdx = replHistoryIndex - 1;
          setReplHistoryIndex(newIdx);
          setReplInput(replCommandHistory[newIdx]);
        }
      } else {
        // direction === 'down'
        if (replHistoryIndex === -1) return;
        if (replHistoryIndex < replCommandHistory.length - 1) {
          const newIdx = replHistoryIndex + 1;
          setReplHistoryIndex(newIdx);
          setReplInput(replCommandHistory[newIdx]);
        } else {
          setReplHistoryIndex(-1);
          setReplInput(replDraftInput);
        }
      }

      setTimeout(() => {
        if (replInputRef.current) {
          const len = replInputRef.current.value.length;
          replInputRef.current.setSelectionRange(len, len);
        }
      }, 0);
      return;
    }

    if (replMode === 'htop') {
      if (processes.length === 0) return;
      const currentIdx = processes.findIndex(p => p.pid === selectedPid);
      if (direction === 'up' && currentIdx > 0) {
        setSelectedPid(processes[currentIdx - 1].pid);
      } else if (direction === 'down' && currentIdx < processes.length - 1) {
        setSelectedPid(processes[currentIdx + 1].pid);
      }
      return;
    }

    // Standard shell command history
    if (commandHistory.length === 0) return;

    if (direction === 'up') {
      if (historyIndex === -1) {
        // First up: preserve currently typed text as draft
        setDraftInput(input);
        const newIdx = commandHistory.length - 1;
        setHistoryIndex(newIdx);
        setInput(commandHistory[newIdx]);
      } else if (historyIndex > 0) {
        const newIdx = historyIndex - 1;
        setHistoryIndex(newIdx);
        setInput(commandHistory[newIdx]);
      }
    } else {
      // direction === 'down'
      if (historyIndex === -1) return;
      if (historyIndex < commandHistory.length - 1) {
        const newIdx = historyIndex + 1;
        setHistoryIndex(newIdx);
        setInput(commandHistory[newIdx]);
      } else {
        // Reached the bottom: restore draft
        setHistoryIndex(-1);
        setInput(draftInput);
      }
    }

    setTimeout(() => {
      if (inputRef.current) {
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange(len, len);
      }
    }, 0);
  };

  // On-screen auxiliary toolbar buttons functionality
  const handleToolbarPress = (btn: string) => {
    focusInput();
    
    if (btn === 'Ctrl') {
      setCtrlActive(prev => !prev);
      return;
    }
    if (btn === 'Alt') {
      setAltActive(prev => !prev);
      return;
    }
    if (btn === 'Esc') {
      if (replMode === 'htop') {
        setReplMode(null);
      } else if (replMode === 'nano') {
        handleNanoShortcut('exit');
      } else if (showAutocomplete) {
        setAutocompleteDismissed(true);
      }
      return;
    }
    
    if (btn === 'Tab') {
      triggerTabCompletion();
      return;
    }

    if (btn === '▲' || btn === 'Up') {
      if (showAutocomplete) {
        setActiveSuggestionIdx(prev => (prev - 1 + autocompleteSuggestions.length) % autocompleteSuggestions.length);
      } else {
        navigateHistory('up');
      }
      return;
    }

    if (btn === '▼' || btn === 'Down') {
      if (showAutocomplete) {
        setActiveSuggestionIdx(prev => (prev + 1) % autocompleteSuggestions.length);
      } else {
        navigateHistory('down');
      }
      return;
    }

    if (btn === 'Clear') {
      clearTerminalOutputBuffer();
      return;
    }

    if (btn === '^C' || btn === 'Ctrl+C') {
      if (replMode) {
        setReplHistory(prev => [...prev, `${replMode === 'python' ? '>>>' : '>'} ${replInput}^C`]);
        setReplInput('');
        setReplHistoryIndex(-1);
        setReplDraftInput('');
      } else {
        setHistory(prev => [...prev, { command: `${input}^C`, output: '', cwd, timestamp: new Date().toLocaleTimeString() }]);
        setInput('');
        setHistoryIndex(-1);
        setDraftInput('');
        setAutocompleteDismissed(false);
        setActiveSuggestionIdx(0);
      }
      setCtrlActive(false);
      return;
    }

    if (btn === '^R' || btn === 'Ctrl+R') {
      if (!replMode) {
        if (reverseSearchOpen && reverseSearchMatches.length > 0) {
          setReverseSearchIdx(prev => (prev + 1) % reverseSearchMatches.length);
        } else {
          setReverseSearchOpen(true);
          setReverseSearchQuery('');
          setReverseSearchIdx(0);
          setCtrlActive(false);
          setTimeout(() => reverseSearchInputRef.current?.focus(), 0);
        }
      }
      return;
    }

    if (['~', '/', '|', '-'].includes(btn)) {
      if (replMode) setReplInput(prev => prev + btn);
      else handleShellInputChange(input + btn);
      return;
    }

    if (btn === 'Copy') {
      handleCopyCurrentOrLast();
      return;
    }

    if (btn === 'Paste') {
      handlePasteAction();
      return;
    }
  };

  const closeReverseSearch = (restoreFocus = true) => {
    setReverseSearchOpen(false);
    setReverseSearchQuery('');
    setReverseSearchIdx(0);
    if (restoreFocus) {
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const applyReverseSearchMatch = (cmd: string, executeImmediately = false) => {
    if (executeImmediately) {
      closeReverseSearch(false);
      runDirectCommand(cmd);
      setTimeout(() => inputRef.current?.focus(), 0);
      return;
    }
    setReverseSearchOpen(false);
    setReverseSearchQuery('');
    setReverseSearchIdx(0);
    handleShellInputChange(cmd);
    setTimeout(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(cmd.length, cmd.length);
      }
    }, 0);
  };

  const handleReverseSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeReverseSearch(true);
      return;
    }
    if (e.ctrlKey && (e.key === 'c' || e.key === 'C' || e.key === 'g' || e.key === 'G')) {
      e.preventDefault();
      closeReverseSearch(true);
      return;
    }
    if (e.ctrlKey && (e.key === 'r' || e.key === 'R')) {
      e.preventDefault();
      if (reverseSearchMatches.length > 0) {
        setReverseSearchIdx(prev => (prev + 1) % reverseSearchMatches.length);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (reverseSearchMatches.length > 0) {
        setReverseSearchIdx(prev => (prev + 1) % reverseSearchMatches.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (reverseSearchMatches.length > 0) {
        setReverseSearchIdx(prev => (prev - 1 + reverseSearchMatches.length) % reverseSearchMatches.length);
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const selected = reverseSearchMatches[reverseSearchIdx] || reverseSearchMatches[0];
      if (selected) {
        applyReverseSearchMatch(selected.command, false);
      }
      return;
    }
    if (e.key === 'ArrowRight') {
      const el = reverseSearchInputRef.current;
      if (el && (el.selectionStart ?? 0) === reverseSearchQuery.length) {
        const selected = reverseSearchMatches[reverseSearchIdx] || reverseSearchMatches[0];
        if (selected) {
          e.preventDefault();
          applyReverseSearchMatch(selected.command, false);
        }
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const selected = reverseSearchMatches[reverseSearchIdx] || reverseSearchMatches[0];
      if (selected) {
        applyReverseSearchMatch(selected.command, true);
      } else {
        closeReverseSearch(true);
      }
    }
  };

  // Keyboard shortcut simulator (e.g. Up/Down arrows, Tab, Esc, Ctrl+R, Ctrl+C, Ctrl+D, Ctrl+L)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!replMode && (e.ctrlKey || ctrlActive) && (e.key === 'r' || e.key === 'R')) {
      e.preventDefault();
      if (reverseSearchOpen) {
        if (reverseSearchMatches.length > 0) {
          setReverseSearchIdx(prev => (prev + 1) % reverseSearchMatches.length);
        }
      } else {
        setReverseSearchOpen(true);
        setReverseSearchQuery('');
        setReverseSearchIdx(0);
        setAutocompleteDismissed(true);
        setTimeout(() => reverseSearchInputRef.current?.focus(), 0);
      }
      setCtrlActive(false);
      return;
    }

    if (!replMode && showAutocomplete) {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveSuggestionIdx(prev => (prev - 1 + autocompleteSuggestions.length) % autocompleteSuggestions.length);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveSuggestionIdx(prev => (prev + 1) % autocompleteSuggestions.length);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        const selected = autocompleteSuggestions[activeSuggestionIdx] || autocompleteSuggestions[0];
        if (selected) {
          applyAutocompleteSuggestion(selected);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setAutocompleteDismissed(true);
        return;
      }
    }

    // Arrow keys for command history navigation when autocomplete is closed/inactive
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      navigateHistory('up');
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      navigateHistory('down');
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      triggerTabCompletion();
      return;
    }

    if ((e.ctrlKey || ctrlActive)) {
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        // Cancel line
        if (replMode) {
          setReplHistory(prev => [...prev, `${replMode === 'python' ? '>>>' : '>'} ${replInput}^C`]);
          setReplInput('');
          setReplHistoryIndex(-1);
          setReplDraftInput('');
        } else {
          setHistory(prev => [...prev, { command: `${input}^C`, output: '', cwd, timestamp: new Date().toLocaleTimeString() }]);
          setInput('');
          setHistoryIndex(-1);
          setDraftInput('');
          setAutocompleteDismissed(false);
          setActiveSuggestionIdx(0);
        }
        setCtrlActive(false);
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        // Exit REPL
        if (replMode === 'python' || replMode === 'js') {
          setReplMode(null);
          setReplInput('');
          setReplHistoryIndex(-1);
          setReplDraftInput('');
        }
        setCtrlActive(false);
      } else if (e.key === 'l' || e.key === 'L') {
        // Ctrl+L clears terminal screen without clearing command history
        e.preventDefault();
        setHistory([]);
        setCtrlActive(false);
      }
    }
  };

  const renderHighlightedSuggestionLabel = (label: string, query: string) => {
    const q = query.trim();
    if (!q) return <span>{label}</span>;
    const idx = label.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return <span>{label}</span>;
    return (
      <>
        <span>{label.slice(0, idx)}</span>
        <span className="text-emerald-300 underline decoration-emerald-500/60 underline-offset-2 font-bold">
          {label.slice(idx, idx + q.length)}
        </span>
        <span>{label.slice(idx + q.length)}</span>
      </>
    );
  };

  const getSuggestionCategoryVisuals = (category: SuggestionCategory, sourceBadge: string) => {
    switch (category) {
      case 'snippet':
        return {
          icon: <Bookmark size={13} className="text-fuchsia-400 shrink-0" />,
          badgeClass: 'bg-fuchsia-950/90 text-fuchsia-300 border-fuchsia-700/70'
        };
      case 'apk-installed':
        return {
          icon: <Package size={13} className="text-emerald-400 shrink-0" />,
          badgeClass: 'bg-emerald-950/90 text-emerald-300 border-emerald-700/70'
        };
      case 'apk-action':
        return {
          icon: <Package size={13} className="text-amber-400 shrink-0" />,
          badgeClass: 'bg-amber-950/90 text-amber-300 border-amber-700/70'
        };
      case 'apk-available':
        return {
          icon: <Sparkles size={13} className="text-cyan-400 shrink-0" />,
          badgeClass: 'bg-cyan-950/90 text-cyan-300 border-cyan-700/70'
        };
      case 'path':
        return {
          icon: sourceBadge === 'dir'
            ? <Folder size={13} className="text-blue-400 shrink-0" />
            : <FileText size={13} className="text-sky-300 shrink-0" />,
          badgeClass: 'bg-blue-950/90 text-blue-300 border-blue-700/70'
        };
      case 'flag':
        return {
          icon: <SlidersHorizontal size={13} className="text-purple-400 shrink-0" />,
          badgeClass: 'bg-purple-950/90 text-purple-300 border-purple-700/70'
        };
      default:
        return {
          icon: <TerminalIcon size={13} className="text-indigo-400 shrink-0" />,
          badgeClass: 'bg-indigo-950/90 text-indigo-300 border-indigo-700/70'
        };
    }
  };

  // Nano Shortcuts Handler
  const handleNanoShortcut = (action: 'save' | 'exit') => {
    if (action === 'save') {
      const writeRes = createFileNode(fs, cwd, nanoFile, nanoContent);
      setFs(writeRes.fs);
      setNanoStatus(`Wrote ${nanoContent.length} bytes to ${nanoFile}`);
    } else if (action === 'exit') {
      // Go back to main shell
      setReplMode(null);
    }
  };

  const handleNanoKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Intercept Ctrl+O (Save) and Ctrl+X (Exit)
    if (e.ctrlKey) {
      if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        handleNanoShortcut('save');
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        handleNanoShortcut('exit');
      }
    }
  };

  return (
    <div 
      className={`flex flex-col h-full min-h-0 rounded-xl border overflow-hidden font-mono text-sm shadow-2xl transition-all duration-200 ${theme.bg} ${theme.text} ${theme.border} ${theme.isRetro ? 'scanlines' : ''}`}
      id="ish-terminal-container"
      onClick={focusInput}
      style={{ fontFamily: theme.font }}
    >
      {/* Terminal Header: Titlebar Controls + Quick-Action Command Bar */}
      <div
        id="terminal-header"
        className="border-b border-neutral-800/80 bg-neutral-900/90 text-neutral-300 select-none shrink-0"
      >
        <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-xs overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-0 shrink-0">
            <div className="hidden xl:flex items-center space-x-1.5 mr-0.5">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500/80"></div>
              <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80"></div>
              <div className="w-2.5 h-2.5 rounded-full bg-green-500/80"></div>
            </div>
            <span className="font-semibold text-neutral-200 whitespace-nowrap">
              {replMode === 'nano' ? `nano ${nanoFile}` : replMode === 'htop' ? 'htop' : 'sh'}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.dispatchEvent(new CustomEvent('ish:open-root-menu'));
              }}
              className="text-[11px] px-2 py-0.5 rounded bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 font-bold border border-emerald-700/60 hover:border-emerald-500 flex items-center space-x-1 cursor-pointer transition-all active:scale-95 whitespace-nowrap shrink-0"
              title="Open Root Environment & Privilege Menu"
              id="terminal-titlebar-root-menu-btn"
            >
              <span>root@ish</span>
            </button>
            <span className="hidden xl:inline text-[11px] text-neutral-400 font-mono font-semibold bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800 max-w-[130px] truncate">
              {cwd}
            </span>
            <button
              type="button"
              id="terminal-wallet-pill"
              onClick={(e) => {
                e.stopPropagation();
                onOpenWalletModal?.('connect');
              }}
              className={`text-[11px] px-2 py-0.5 rounded font-mono font-semibold border flex items-center space-x-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                connectedWallet
                  ? 'bg-orange-950/80 hover:bg-orange-900/90 text-orange-200 border-orange-500/60'
                  : 'bg-neutral-950 hover:bg-neutral-800 text-neutral-400 hover:text-orange-200 border-neutral-700'
              }`}
              title={
                connectedWallet
                  ? `Linked $WALLET=${connectedWallet.address} (${connectedWallet.chainLabel}) — click to manage`
                  : 'Link MetaMask / Web3 wallet to terminal $WALLET commands'
              }
            >
              <Wallet size={11} className={connectedWallet ? 'text-orange-400' : 'text-neutral-500'} />
              <span>
                {connectedWallet
                  ? `$WALLET:${shortenWalletAddress(connectedWallet.address, 4, 3)}`
                  : 'Wallet'}
              </span>
            </button>
            {transferToast && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-900/90 text-emerald-200 border border-emerald-500/60 font-sans font-semibold whitespace-nowrap">
                {transferToast}
              </span>
            )}
          </div>

          {/* Right Control Strip: Quick Tools Toggle, Copy, Paste, Import, Clipboard Hub, Log, Text Zoom, Keys Toggle, Expand Screen */}
          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              id="terminal-toggle-quickbar-btn"
              onClick={() => setShowQuickCommandBar((prev) => !prev)}
              className={`h-7 px-2 rounded-md font-sans text-xs font-semibold flex items-center space-x-1 border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showQuickCommandBar
                  ? 'bg-cyan-950/70 text-cyan-200 border-cyan-600/70 hover:bg-cyan-900/80'
                  : 'bg-neutral-800 text-neutral-300 border-neutral-600/80 hover:bg-neutral-700'
              }`}
              title={showQuickCommandBar ? 'Hide quick-action command bar' : 'Show quick-action command bar'}
            >
              <Wrench size={12} />
              <span className="hidden sm:inline">Tools</span>
            </button>

            <button
              type="button"
              id="terminal-titlebar-copy-btn"
              onClick={handleCopyCurrentOrLast}
              className={`h-7 px-2 rounded-md font-sans text-xs font-semibold flex items-center space-x-1 transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
                copiedId === 'top-copy'
                  ? 'bg-emerald-900/80 text-emerald-200 border-emerald-500'
                  : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border-neutral-600/80'
              }`}
              title="Copy selected text or latest command result"
            >
              {copiedId === 'top-copy' ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
              <span className="hidden sm:inline">{copiedId === 'top-copy' ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              id="terminal-titlebar-paste-btn"
              onClick={handlePasteAction}
              className="h-7 px-2 rounded-md font-sans text-xs font-semibold bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600/80 flex items-center space-x-1 transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Paste clipboard or transfer buffer data"
            >
              <Clipboard size={13} />
              <span className="hidden sm:inline">Paste</span>
            </button>

            <button
              type="button"
              id="terminal-import-btn"
              onClick={() =>
                window.dispatchEvent(new CustomEvent('ish:open-import-modal', { detail: 'files' }))
              }
              className="h-7 px-2 rounded-md font-sans text-xs font-semibold bg-indigo-950/80 hover:bg-indigo-700 text-indigo-200 hover:text-white border border-indigo-600/70 flex items-center space-x-1 transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Import local files, folders, pasted text, or raw URLs into VFS"
            >
              <Upload size={13} />
              <span className="hidden xl:inline">Import</span>
            </button>

            <button
              type="button"
              id="terminal-transfer-hub-btn"
              onClick={() => {
                const buf = getTransferBuffer();
                setManualPasteText(buf?.text || '');
                setIsTransferModalOpen(true);
              }}
              className="h-7 px-2 rounded-md font-sans text-xs font-semibold bg-neutral-800/80 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 flex items-center space-x-1 transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Open Data Transfer & Clipboard History"
            >
              <History size={13} />
              <span className="hidden xl:inline">Clipboard</span>
            </button>

            {/* Session Command & Result Log (.log Export) Controls */}
            <div className="flex items-center rounded-md overflow-hidden border border-emerald-700/60 bg-emerald-950/60 h-7 shrink-0">
              <button
                type="button"
                id="terminal-session-log-btn"
                onClick={() => setIsLogModalOpen(true)}
                className="px-2 h-full hover:bg-emerald-900/70 text-emerald-200 font-sans text-xs font-semibold flex items-center space-x-1 cursor-pointer whitespace-nowrap"
                title={`View full command & result log (${SESSION_LOG_VFS_PATH})`}
              >
                <ScrollText size={13} className="text-emerald-400" />
                <span className="hidden sm:inline">Log</span>
                <span className="text-[10px] font-mono tabular-nums bg-emerald-900/80 text-emerald-200 px-1 rounded">
                  {sessionLog.length}
                </span>
              </button>
              <button
                type="button"
                id="terminal-quick-export-log-btn"
                onClick={handleExportLogFile}
                className="px-1.5 h-full border-l border-emerald-700/60 bg-emerald-900/50 hover:bg-emerald-700 text-emerald-100 font-sans text-xs font-bold flex items-center space-x-1 cursor-pointer whitespace-nowrap"
                title="Download all commands & results as a .log file"
              >
                <Download size={12} />
                <span className="hidden xl:inline">.log</span>
              </button>
            </div>

            {/* Font Size Zoom */}
            {setFontSize && (
              <div className="flex items-center bg-neutral-950 border border-neutral-700/80 rounded-md overflow-hidden h-7 shrink-0">
                <button
                  type="button"
                  onClick={() => setFontSize(prev => Math.max(11, prev - 1))}
                  className="px-2 h-full hover:bg-neutral-800 text-neutral-100 font-bold text-xs cursor-pointer"
                  title="Decrease command result text size"
                >
                  A-
                </button>
                <span className="px-1.5 text-[11px] font-mono tabular-nums text-neutral-200 border-x border-neutral-800">
                  {fontSize}px
                </span>
                <button
                  type="button"
                  onClick={() => setFontSize(prev => Math.min(28, prev + 1))}
                  className="px-2 h-full hover:bg-neutral-800 text-neutral-100 font-bold text-xs cursor-pointer"
                  title="Increase command result text size"
                >
                  A+
                </button>
              </div>
            )}

            {/* Auxiliary Keys Bar Visibility Toggle */}
            {replMode !== 'nano' && replMode !== 'htop' && (
              <button
                type="button"
                id="terminal-toggle-keys-btn"
                onClick={() => setShowAccessoryBar(prev => !prev)}
                className={`h-7 px-2 rounded-md font-sans text-xs font-semibold flex items-center space-x-1 border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  showAccessoryBar
                    ? 'bg-neutral-800 text-neutral-200 border-neutral-600/80 hover:bg-neutral-700'
                    : 'bg-indigo-950/70 text-indigo-300 border-indigo-600/70 hover:bg-indigo-900'
                }`}
                title={showAccessoryBar ? 'Hide touch keys bar for more output room' : 'Show touch keys bar'}
              >
                <Keyboard size={13} />
                <span className="hidden xl:inline">{showAccessoryBar ? 'Hide Keys' : 'Keys'}</span>
              </button>
            )}

            {/* Expand / Restore Terminal Screen Toggle */}
            {onToggleMaximize && (
              <button
                type="button"
                id="terminal-maximize-btn"
                onClick={onToggleMaximize}
                className={`h-7 px-2 rounded-md font-sans text-xs font-semibold flex items-center space-x-1 border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isMaximized
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-400'
                    : 'bg-indigo-950/80 hover:bg-indigo-800 text-indigo-200 border-indigo-600/80'
                }`}
                title={isMaximized ? 'Restore Split Screen' : 'Maximize Terminal Screen for Larger Output'}
              >
                {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                <span className="hidden sm:inline">{isMaximized ? 'Split' : 'Expand'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick-Action Tool Command Bar inside Terminal Header */}
        {showQuickCommandBar && (
          <div
            id="terminal-quick-action-bar"
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 border-t border-neutral-800/80 bg-neutral-950/65 text-xs overflow-x-auto"
          >
            <span className="font-sans text-[11px] font-medium text-neutral-400 whitespace-nowrap shrink-0">
              Quick Run
            </span>
            <input
              id="terminal-quick-target-input"
              type="text"
              value={quickTarget}
              onChange={(e) => setQuickTarget(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleRunQuickTool(quickActionTools[0]);
                }
              }}
              placeholder="Target host or URL"
              aria-label="Quick-action target host or URL"
              spellCheck={false}
              className="h-7 w-32 sm:w-40 shrink-0 rounded-md bg-neutral-900 border border-neutral-700/80 focus:border-cyan-500 px-2 font-mono text-[11px] text-neutral-100 placeholder-neutral-500 outline-none transition-colors"
            />
            {quickTarget && (
              <button
                type="button"
                onClick={() => setQuickTarget('')}
                className="h-7 px-1.5 rounded-md bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 border border-neutral-800 cursor-pointer shrink-0"
                title="Reset target to tool defaults"
              >
                <X size={12} />
              </button>
            )}
            <div className="h-4 w-px bg-neutral-800 shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-1.5 shrink-0">
              {quickActionTools.map((tool) => {
                const ToolIcon = tool.Icon;
                const isFlashing = activeQuickToolId === tool.id;
                const isInstalled =
                  !tool.requiredPkg || installedPackages.includes(tool.requiredPkg);
                return (
                  <button
                    key={tool.id}
                    type="button"
                    id={`quick-action-${tool.id}-btn`}
                    onClick={() => handleRunQuickTool(tool)}
                    title={
                      isInstalled
                        ? tool.title
                        : `${tool.title} (auto-installs ${tool.requiredPkg})`
                    }
                    className={`h-7 px-2.5 rounded-md font-mono text-[11px] font-semibold border flex items-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap shrink-0 active:scale-95 ${
                      isFlashing
                        ? 'bg-emerald-700 text-white border-emerald-400 shadow-sm'
                        : tool.accentClass
                    }`}
                  >
                    <ToolIcon size={12} />
                    <span>{tool.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* htop Mode Overlay */}
      {replMode === 'htop' && (
        <div className="flex-1 min-h-0 flex flex-col p-3 sm:p-4 bg-black text-emerald-400 font-mono select-none overflow-y-auto">
          {/* htop meters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs sm:text-sm border-b border-neutral-800 pb-2 mb-2">
            <div>
              <div className="flex items-center space-x-1">
                <span className="w-12 text-neutral-400">1 [</span>
                <div className="flex-1 bg-neutral-800 h-3 rounded overflow-hidden flex">
                  <div className="bg-blue-600" style={{ width: `${Math.min(100, cpuUsage * 0.7)}%` }}></div>
                  <div className="bg-green-600" style={{ width: `${Math.min(100, cpuUsage * 0.2)}%` }}></div>
                  <div className="bg-red-600" style={{ width: `${Math.min(100, cpuUsage * 0.1)}%` }}></div>
                </div>
                <span className="w-16 text-right font-bold tabular-nums">{cpuUsage}%]</span>
              </div>
              <div className="flex items-center space-x-1 mt-1">
                <span className="w-12 text-neutral-400">Mem[</span>
                <div className="flex-1 bg-neutral-800 h-3 rounded overflow-hidden flex">
                  <div className="bg-green-600" style={{ width: `${(ramUsage / 2048) * 100}%` }}></div>
                </div>
                <span className="w-20 text-right font-bold tabular-nums">{ramUsage.toFixed(0)}/2048M]</span>
              </div>
            </div>
            <div className="text-right text-neutral-400 tabular-nums">
              <div>Tasks: <span className="text-white font-bold">{processes.length}</span>, 1 running</div>
              <div>Load average: <span className="text-white font-bold">0.05 0.03 0.01</span></div>
              <div>Uptime: <span className="text-white font-bold">1h, 24m, 12s</span></div>
            </div>
          </div>

          {/* Process Table */}
          <div className="flex-1 overflow-auto text-xs sm:text-sm min-w-[500px]">
            <table className="w-full text-left tabular-nums">
              <thead>
                <tr className="bg-emerald-950 text-emerald-300">
                  <th className="px-1.5 py-1">PID</th>
                  <th className="px-1.5 py-1">USER</th>
                  <th className="px-1.5 py-1">PRI</th>
                  <th className="px-1.5 py-1">NI</th>
                  <th className="px-1.5 py-1">VIRT</th>
                  <th className="px-1.5 py-1">RES</th>
                  <th className="px-1.5 py-1">CPU%</th>
                  <th className="px-1.5 py-1">MEM%</th>
                  <th className="px-1.5 py-1">Command</th>
                </tr>
              </thead>
              <tbody>
                {processes.map(proc => (
                  <tr 
                    key={proc.pid} 
                    className={`cursor-pointer ${selectedPid === proc.pid ? 'bg-emerald-500 text-black font-bold' : 'hover:bg-neutral-900'}`}
                    onClick={() => setSelectedPid(proc.pid)}
                  >
                    <td className="px-1.5 py-1">{proc.pid}</td>
                    <td className="px-1.5 py-1">root</td>
                    <td className="px-1.5 py-1">20</td>
                    <td className="px-1.5 py-1">0</td>
                    <td className="px-1.5 py-1">{proc.pid === 1 ? '12.4M' : '8.6M'}</td>
                    <td className="px-1.5 py-1">{proc.memory.toFixed(1)}M</td>
                    <td className="px-1.5 py-1">{proc.cpu}%</td>
                    <td className="px-1.5 py-1">{(proc.memory / 20.48).toFixed(1)}%</td>
                    <td className="px-1.5 py-1 truncate">{proc.command}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Footer Keyboard actions */}
          <div className="flex flex-wrap justify-between items-center gap-2 text-xs mt-2 border-t border-neutral-700/80 pt-2.5 text-neutral-200 bg-neutral-900/80 px-3 py-2 rounded-lg shadow-inner">
            <div className="flex space-x-2">
              <span className="bg-neutral-800 text-white font-mono font-bold px-2.5 py-1 rounded text-xs border border-neutral-600 select-none">F9 Kill</span>
              <span className="bg-neutral-800 text-white font-mono font-bold px-2.5 py-1 rounded text-xs border border-neutral-600 select-none">F10 Quit</span>
            </div>
            <button 
              className="bg-red-900 hover:bg-red-800 border border-red-600 text-red-100 font-bold px-3.5 py-1.5 rounded-lg text-xs flex items-center space-x-1.5 shadow-sm transition-colors cursor-pointer"
              onClick={() => {
                if (selectedPid === 1205) {
                  showToast('Cannot kill active shell init process');
                } else {
                  setProcesses(prev => prev.filter(p => p.pid !== selectedPid));
                }
              }}
            >
              <Square size={12} className="fill-red-200" />
              <span>Kill Selected (PID {selectedPid})</span>
            </button>
            <button 
              className="bg-neutral-800 hover:bg-neutral-700 text-white font-bold border border-neutral-600 px-3.5 py-1.5 rounded-lg text-xs flex items-center space-x-1 shadow-sm transition-colors cursor-pointer"
              onClick={() => setReplMode(null)}
            >
              <span>Quit (q)</span>
            </button>
          </div>
        </div>
      )}

      {/* GNU Nano Editor Mode Overlay */}
      {replMode === 'nano' && (
        <div className="flex-1 min-h-0 flex flex-col bg-[#110101] text-neutral-100 font-mono p-1.5 text-xs select-none">
          <div className="bg-neutral-200 text-black font-semibold py-1.5 mb-1 flex justify-between items-center px-3 rounded">
            <span className="font-bold">GNU nano 7.2</span>
            <span className="font-bold underline">{nanoFile}</span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => handleCopyAction(nanoContent, 'nano-copy', `nano: ${nanoFile}`)}
                className="px-2 py-0.5 rounded bg-neutral-900 text-white text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
              >
                <Copy size={11} />
                <span>{copiedId === 'nano-copy' ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handlePasteAction}
                className="px-2 py-0.5 rounded bg-indigo-700 text-white text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
              >
                <Clipboard size={11} />
                <span>Paste</span>
              </button>
            </div>
          </div>

          <textarea
            ref={nanoTextAreaRef}
            className="flex-1 bg-transparent border-0 outline-none resize-none p-3 font-mono text-neutral-100 placeholder-neutral-600 caret-white leading-relaxed"
            style={{ fontSize: `${fontSize}px` }}
            value={nanoContent}
            onChange={(e) => setNanoContent(e.target.value)}
            onKeyDown={handleNanoKeyDown}
            placeholder="Write file content here... Press Ctrl+O to Save, Ctrl+X to Exit"
          />

          <div className="bg-neutral-900 px-3 py-1 border-t border-neutral-700 flex justify-between text-xs text-neutral-300 font-medium tabular-nums">
            <span className="text-emerald-400 font-semibold">[ {nanoStatus} ]</span>
            <span>Lines: {nanoContent.split('\n').length} | Chars: {nanoContent.length}</span>
          </div>

          {/* Keybindings helper bar */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 p-2 text-xs font-semibold bg-neutral-950 text-neutral-200 mt-1 rounded-lg border border-neutral-800 shadow-inner">
            <button onClick={() => handleNanoShortcut('exit')} className="flex items-center hover:bg-neutral-800 p-1.5 rounded-md text-left transition-colors border border-neutral-800 hover:border-neutral-700 cursor-pointer">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^X</span> 
              <span>Exit</span>
            </button>
            <button onClick={() => handleNanoShortcut('save')} className="flex items-center hover:bg-neutral-800 p-1.5 rounded-md text-left transition-colors border border-neutral-800 hover:border-neutral-700 cursor-pointer">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^O</span> 
              <span>WriteOut</span>
            </button>
            <button onClick={handlePasteAction} className="flex items-center hover:bg-neutral-800 p-1.5 rounded-md text-left transition-colors border border-neutral-800 hover:border-neutral-700 cursor-pointer">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^U</span> 
              <span>Paste</span>
            </button>
            <button onClick={() => handleCopyAction(nanoContent, 'nano-copy', `nano: ${nanoFile}`)} className="flex items-center hover:bg-neutral-800 p-1.5 rounded-md text-left transition-colors border border-neutral-800 hover:border-neutral-700 cursor-pointer">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^C</span> 
              <span>CopyAll</span>
            </button>
            <div className="hidden sm:flex items-center p-1.5 border border-neutral-800/80 rounded-md text-neutral-400">
              <span className="text-black bg-neutral-300 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^W</span> 
              <span>WhereIs</span>
            </div>
            <div className="hidden sm:flex items-center p-1.5 border border-neutral-800/80 rounded-md text-neutral-400">
              <span className="text-black bg-neutral-300 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^K</span> 
              <span>Cut</span>
            </div>
          </div>
        </div>
      )}

      {/* Standard Terminal and Python/JS REPL scrollback area (Larger & Clearer Output Results) */}
      {replMode !== 'nano' && replMode !== 'htop' && (
        <div 
          className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto space-y-4 select-text"
          ref={scrollRef}
          style={{ fontSize: `${fontSize}px` }}
          id="terminal-output-screen"
        >
          {/* Main prompt history */}
          {!replMode ? (
            <>
              {history.map((h, idx) => (
                <div
                  key={idx}
                  className={`group space-y-2 pb-2.5 border-b border-neutral-800/70 last:border-b-0 transition-colors duration-300 ${
                    flashLatestEntry && idx === history.length - 1
                      ? 'bg-emerald-950/25 ring-1 ring-emerald-500/45 rounded-lg px-2.5 py-1.5 -mx-2.5'
                      : ''
                  }`}
                >
                  {h.command !== 'system_boot' ? (
                    <div className="flex items-center justify-between gap-2 select-none bg-neutral-900/50 rounded-md px-2.5 py-1">
                      <div className="flex items-center space-x-1 font-bold min-w-0 truncate">
                        {activePrompt.isDefaultLayout ? (
                          <>
                            <span className="text-emerald-400 shrink-0">{activePrompt.userHostLabel}</span>
                            <span className="text-neutral-500">:</span>
                            <span className="text-blue-400 font-semibold truncate max-w-[100px] sm:max-w-[200px]">
                              {h.cwd === '/' ? '~' : h.cwd.replace(/^\/home\/root/, '~')}
                            </span>
                            <span className="text-neutral-500">#</span>
                          </>
                        ) : (
                          <span className="text-emerald-400 shrink-0">
                            {formatZshPrompt(shellEnv, h.cwd).renderedText}
                          </span>
                        )}
                        <span className="text-white ml-1 font-mono truncate">{h.command}</span>
                      </div>

                      {/* Quick Copy & Enlarge Output buttons for command results */}
                      {h.output && (
                        <div className="flex items-center space-x-1 shrink-0 opacity-85 sm:opacity-60 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyAction(h.output, `item-${idx}`, h.command);
                            }}
                            className={`px-2 py-0.5 rounded font-sans text-[11px] font-semibold border flex items-center space-x-1 cursor-pointer transition-colors ${
                              copiedId === `item-${idx}`
                                ? 'bg-emerald-950 text-emerald-300 border-emerald-500/70'
                                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border-neutral-700/80'
                            }`}
                            title="Copy this command's result"
                          >
                            {copiedId === `item-${idx}` ? <Check size={11} /> : <Copy size={11} />}
                            <span>{copiedId === `item-${idx}` ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedOutput(h);
                            }}
                            className="px-2 py-0.5 rounded font-sans text-[11px] font-semibold bg-neutral-900 hover:bg-indigo-900/70 text-neutral-300 hover:text-white border border-neutral-700/80 hover:border-indigo-500/70 flex items-center space-x-1 cursor-pointer transition-colors"
                            title="View full command output in large screen"
                          >
                            <Maximize2 size={11} />
                            <span>Enlarge</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-end space-x-1 select-none">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyAction(h.output, `item-${idx}`, 'Welcome banner');
                        }}
                        className="px-2 py-0.5 rounded font-sans text-[11px] font-semibold bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 flex items-center space-x-1 cursor-pointer"
                      >
                        {copiedId === `item-${idx}` ? <Check size={11} /> : <Copy size={11} />}
                        <span>{copiedId === `item-${idx}` ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  )}

                  {h.appliedSnippets && h.appliedSnippets.length > 0 && h.expandedCommand && (
                    <div className="flex items-center space-x-1.5 text-[11px] font-mono text-fuchsia-300/90 bg-fuchsia-950/25 border border-fuchsia-800/40 rounded px-2 py-0.5 select-none">
                      <Bookmark size={11} className="text-fuchsia-400 shrink-0" />
                      <span className="font-bold shrink-0">{h.appliedSnippets.join(', ')}</span>
                      <span className="text-neutral-500">→</span>
                      <span className="truncate text-neutral-300">{h.expandedCommand}</span>
                    </div>
                  )}

                  {h.output && (
                    <pre className={`whitespace-pre-wrap break-words leading-[1.68] tracking-[0.01em] px-1 font-mono ${h.isError ? 'text-rose-400' : 'text-neutral-100'}`}>
                      {h.output}
                    </pre>
                  )}
                </div>
              ))}

              {/* Active Prompt Line with Flashing Retro Block Cursor */}
              <div
                onClick={focusInput}
                className="flex flex-wrap items-center font-mono pt-1 cursor-text"
              >
                {activePrompt.isDefaultLayout ? (
                  <>
                    <span className="text-emerald-400 font-bold">{activePrompt.userHostLabel}</span>
                    <span className="text-neutral-500">:</span>
                    <span className="text-blue-400 font-semibold">{activePrompt.cwdLabel}</span>
                    <span className="text-neutral-500 ml-0.5 mr-1.5 font-bold">#</span>
                  </>
                ) : (
                  <span className="text-emerald-400 font-bold mr-1.5">{activePrompt.renderedText}</span>
                )}
                {input && (
                  <span className="text-neutral-100 whitespace-pre-wrap break-all">{input}</span>
                )}
                <span
                  id="terminal-flashing-cursor"
                  className="cursor-blink inline-block w-2.5 h-[1.15em] bg-emerald-400 align-middle rounded-[1px] shadow-[0_0_8px_rgba(52,211,153,0.6)] ml-0.5"
                  aria-hidden="true"
                />
              </div>
            </>
          ) : (
            // Python or JS REPL scrollback
            <div className="space-y-1.5">
              {replHistory.map((line, idx) => (
                <pre key={idx} className="whitespace-pre-wrap break-words leading-relaxed font-mono">
                  {line}
                </pre>
              ))}
              <div onClick={focusInput} className="flex flex-wrap items-center font-mono pt-1 cursor-text">
                <span className="text-yellow-400 font-bold mr-1.5">
                  {replMode === 'python' ? '>>>' : '>'}
                </span>
                {replInput && (
                  <span className="text-neutral-100 whitespace-pre-wrap break-all">{replInput}</span>
                )}
                <span
                  id="terminal-flashing-cursor"
                  className="cursor-blink inline-block w-2.5 h-[1.15em] bg-emerald-400 align-middle rounded-[1px] shadow-[0_0_8px_rgba(52,211,153,0.6)] ml-0.5"
                  aria-hidden="true"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dedicated Large Mobile-Friendly Command Input Bar with Above-Input Autocomplete & Reverse-i-Search Box */}
      {replMode !== 'nano' && replMode !== 'htop' && (
        <div 
          className="relative z-30 p-1.5 sm:p-2 bg-neutral-950/95 border-t-2 border-neutral-800/90 shadow-2xl backdrop-blur-md shrink-0"
          id="terminal-bottom-input-dock"
        >
          {/* Reverse-i-search (Ctrl+R) Live Filtered History Overlay */}
          {!replMode && reverseSearchOpen && (
            <div
              id="terminal-reverse-search-box"
              role="dialog"
              aria-label="Reverse History Search"
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-full left-1.5 right-1.5 sm:left-2 sm:right-2 mb-1.5 z-40 rounded-xl border border-emerald-500/50 bg-neutral-950/95 backdrop-blur-md shadow-[0_-14px_40px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col font-sans"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-neutral-900/95 border-b border-neutral-800 text-[11px]">
                <div className="flex items-center space-x-2 min-w-0">
                  <Search size={12} className="text-emerald-400 shrink-0" />
                  <span className="font-mono font-bold text-emerald-300 truncate">
                    (reverse-i-search)
                  </span>
                  <span className="font-mono tabular-nums px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 border border-neutral-700/80 text-[10px]">
                    {reverseSearchMatches.length} {reverseSearchMatches.length === 1 ? 'match' : 'matches'}
                  </span>
                </div>
                <button
                  type="button"
                  id="terminal-reverse-search-close-btn"
                  onClick={() => closeReverseSearch(true)}
                  className="p-0.5 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
                  title="Close reverse-i-search (Esc)"
                >
                  <X size={13} />
                </button>
              </div>

              {/* Search Query Input Bar */}
              <div className="flex items-center gap-2 px-3 py-2 bg-neutral-950 border-b border-neutral-800/90 font-mono text-xs sm:text-sm">
                <span className="text-emerald-400 font-bold shrink-0">(bck-i-search)`</span>
                <input
                  ref={reverseSearchInputRef}
                  id="terminal-reverse-search-input"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={reverseSearchQuery}
                  onChange={(e) => setReverseSearchQuery(e.target.value)}
                  onKeyDown={handleReverseSearchKeyDown}
                  placeholder="type to search command history..."
                  className="flex-1 min-w-0 bg-transparent border-0 outline-none text-neutral-100 placeholder-neutral-500 font-mono"
                />
                <span className="text-neutral-500 shrink-0">`:</span>
              </div>

              {/* Live-Filtered History Matches */}
              <div className="max-h-52 sm:max-h-64 overflow-y-auto divide-y divide-neutral-900/80 p-1 space-y-0.5">
                {reverseSearchMatches.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-neutral-400 font-mono">
                    No matching commands in history for &quot;{reverseSearchQuery}&quot;.
                  </div>
                ) : (
                  reverseSearchMatches.map((entry, idx) => {
                    const isActive = idx === reverseSearchIdx;
                    return (
                      <div
                        key={`${entry.command}-${entry.recencyIndex}`}
                        ref={(el) => {
                          reverseSearchItemRefs.current[idx] = el;
                        }}
                        id={`reverse-search-item-${idx}`}
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setReverseSearchIdx(idx)}
                        className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                          isActive
                            ? 'bg-emerald-600/25 border border-emerald-400/60 text-white shadow-sm'
                            : 'bg-transparent border border-transparent hover:bg-neutral-900/90 text-neutral-200'
                        }`}
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => applyReverseSearchMatch(entry.command, false)}
                          className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer focus:outline-none"
                          title="Tap or Tab to insert into prompt"
                        >
                          <History size={12} className="text-emerald-400 shrink-0" />
                          <span className="font-mono text-xs sm:text-sm font-medium truncate">
                            {renderHighlightedSuggestionLabel(entry.command, reverseSearchQuery)}
                          </span>
                        </button>
                        <div className="flex items-center space-x-1.5 shrink-0">
                          <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-neutral-900 text-neutral-400 border border-neutral-800">
                            #{entry.recencyIndex}
                          </span>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              applyReverseSearchMatch(entry.command, true);
                            }}
                            className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-600/85 hover:bg-emerald-500 text-white text-[10px] font-bold transition-colors cursor-pointer"
                            title={`Run "${entry.command}" immediately`}
                          >
                            Run ↵
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer Keybinding Hints */}
              <div className="flex items-center justify-between px-3 py-1 bg-neutral-900/90 border-t border-neutral-800/90 text-[10px] text-neutral-400">
                <div className="flex items-center space-x-2.5 truncate">
                  <span>
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">↑</kbd>{' '}
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">↓</kbd> /{' '}
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">Ctrl+R</kbd> Match
                  </span>
                  <span>
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">Tab</kbd> Edit
                  </span>
                  <span>
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">Enter</kbd> Run
                  </span>
                  <span className="hidden sm:inline">
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">Esc</kbd> Cancel
                  </span>
                </div>
                <span className="text-emerald-400/80 font-mono hidden xs:inline">Ctrl+R Search</span>
              </div>
            </div>
          )}

          {/* Floating Dynamic Autocomplete Suggestion Popup */}
          {showAutocomplete && (
            <div
              id="terminal-autocomplete-box"
              role="listbox"
              aria-label="Command Autocomplete Suggestions"
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.preventDefault()}
              className="absolute bottom-full left-1.5 right-1.5 sm:left-2 sm:right-2 mb-1.5 z-40 rounded-xl border border-indigo-500/45 bg-neutral-950/95 backdrop-blur-md shadow-[0_-14px_40px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col font-sans"
            >
              {/* Popup Header */}
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-neutral-900/95 border-b border-neutral-800 text-[11px]">
                <div className="flex items-center space-x-2 min-w-0">
                  <Sparkles size={12} className="text-indigo-400 shrink-0" />
                  <span className="font-semibold text-neutral-200 truncate">
                    {autocompleteResult.contextLabel}
                  </span>
                  <span className="font-mono tabular-nums px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 border border-neutral-700/80 text-[10px]">
                    {autocompleteSuggestions.length}
                  </span>
                  <span className="hidden sm:inline-flex items-center space-x-1 font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-700/60">
                    <Package size={10} />
                    <span>{installedPackages.length} apk installed</span>
                  </span>
                </div>
                <button
                  type="button"
                  id="terminal-autocomplete-close-btn"
                  onClick={() => {
                    setAutocompleteDismissed(true);
                    focusInput();
                  }}
                  className="p-0.5 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
                  title="Close suggestions (Esc)"
                >
                  <X size={13} />
                </button>
              </div>

              {/* Suggestion Items List */}
              <div className="max-h-52 sm:max-h-64 overflow-y-auto divide-y divide-neutral-900/80 p-1 space-y-0.5">
                {autocompleteSuggestions.map((item, idx) => {
                  const isActive = idx === activeSuggestionIdx;
                  const visuals = getSuggestionCategoryVisuals(item.category, item.sourceBadge);
                  return (
                    <div
                      key={item.id}
                      ref={(el) => {
                        suggestionItemRefs.current[idx] = el;
                      }}
                      id={`autocomplete-item-${idx}`}
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveSuggestionIdx(idx)}
                      className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-indigo-600/30 border border-indigo-400/60 text-white shadow-sm'
                          : 'bg-transparent border border-transparent hover:bg-neutral-900/90 text-neutral-200'
                      }`}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyAutocompleteSuggestion(item)}
                        className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-2.5 text-left cursor-pointer focus:outline-none"
                      >
                        <div className="flex items-center space-x-1.5 min-w-0 shrink-0">
                          {visuals.icon}
                          <span className="font-mono text-xs sm:text-sm font-semibold truncate">
                            {renderHighlightedSuggestionLabel(item.displayLabel, item.matchQuery)}
                          </span>
                          {item.syntaxHint && (
                            <span className="hidden md:inline font-mono text-[11px] text-neutral-400 truncate">
                              {item.syntaxHint}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-neutral-400 truncate">
                          {item.description}
                        </span>
                      </button>

                      <div className="flex items-center space-x-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${visuals.badgeClass}`}
                        >
                          {item.sourceBadge}
                        </span>
                        {item.metaBadge && (
                          <span className="hidden xs:inline text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-neutral-900 text-neutral-400 border border-neutral-800 max-w-[110px] truncate">
                            {item.metaBadge}
                          </span>
                        )}
                        {item.canRunDirectly && (
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              applyAutocompleteSuggestion(item, true);
                            }}
                            className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-600/80 hover:bg-indigo-500 text-white text-[10px] font-bold transition-colors cursor-pointer"
                            title={`Run "${item.insertText}" immediately`}
                          >
                            Run ↵
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Shortcut Hints */}
              <div className="flex items-center justify-between px-3 py-1 bg-neutral-900/90 border-t border-neutral-800/90 text-[10px] text-neutral-400">
                <div className="flex items-center space-x-2.5 truncate">
                  <span>
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">↑</kbd>{' '}
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">↓</kbd> Select
                  </span>
                  <span>
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">Tab</kbd> / Tap Complete
                  </span>
                  <span className="hidden sm:inline">
                    <kbd className="font-mono px-1 py-[1px] bg-neutral-800 text-neutral-200 rounded border border-neutral-700">Esc</kbd> History/Close
                  </span>
                </div>
                <span className="text-neutral-500 font-mono hidden xs:inline">iSH Autocomplete</span>
              </div>
            </div>
          )}

          <form 
            onSubmit={replMode ? handleReplSubmit : handleCommandSubmit}
            className="flex items-center gap-2 bg-neutral-900/95 hover:bg-neutral-900 border-2 border-neutral-700/90 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/40 rounded-xl px-3 py-1.5 min-h-[44px] sm:min-h-[48px] transition-all shadow-inner"
            onClick={focusInput}
          >
            {/* Prompt Indicator */}
            <div className="flex items-center space-x-1 shrink-0 select-none font-mono font-bold text-xs sm:text-sm">
              {!replMode ? (
                activePrompt.isDefaultLayout ? (
                  <>
                    <span className="text-emerald-400 font-bold">{activePrompt.userHostLabel}</span>
                    <span className="text-neutral-500">:</span>
                    <span className="text-blue-400 font-semibold max-w-[65px] sm:max-w-[140px] truncate">
                      {activePrompt.cwdLabel}
                    </span>
                    <span className="text-amber-400 font-black">#</span>
                  </>
                ) : (
                  <span className="text-emerald-400 font-bold max-w-[140px] sm:max-w-[220px] truncate">
                    {activePrompt.renderedText}
                  </span>
                )
              ) : (
                <span className="text-yellow-400 font-black">
                  {replMode === 'python' ? 'python >>>' : 'node >'}
                </span>
              )}
            </div>

            {/* Big Input Area */}
            <div className="flex-1 flex items-center relative min-w-0">
              <input
                ref={replMode ? replInputRef : inputRef}
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={replMode ? replInput : input}
                onChange={(e) => replMode ? setReplInput(e.target.value) : handleShellInputChange(e.target.value)}
                onKeyDown={handleKeyDown}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text');
                  if (pasted && (pasted.includes('\n') || pasted.includes('\\') || pasted.trim().startsWith('#'))) {
                    e.preventDefault();
                    const sanitized = preprocessCommandString(pasted);
                    if (replMode) {
                      setReplInput(sanitized || pasted.replace(/[\r\n]+/g, ' '));
                    } else {
                      handleShellInputChange(sanitized || pasted.replace(/[\r\n]+/g, ' '));
                    }
                  }
                }}
                placeholder={replMode ? "Enter Python expression or statement..." : "Type command (e.g. apk add, ls -la, help, nmap)..."}
                className="w-full bg-transparent border-0 outline-none ring-0 p-0 font-mono text-base sm:text-base md:text-lg text-neutral-100 placeholder-neutral-500 caret-emerald-400 leading-normal"
              />
            </div>

            {/* Clear current text button (if text present) */}
            {(replMode ? replInput : input).length > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (replMode) setReplInput('');
                  else handleShellInputChange('');
                  focusInput();
                }}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer"
                title="Clear input"
              >
                <X size={16} />
              </button>
            )}

            {/* Inline Quick Paste trigger inside dock */}
            <button
              type="button"
              id="dock-paste-btn"
              onClick={(e) => {
                e.stopPropagation();
                handlePasteAction();
              }}
              className="hidden sm:flex h-9 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white border border-neutral-600/80 font-sans text-xs font-semibold items-center space-x-1 transition-colors shrink-0 cursor-pointer"
              title="Paste clipboard or copied command data into input"
            >
              <Clipboard size={14} />
              <span>Paste</span>
            </button>

            {/* Touch Execute / Return Button */}
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold px-3.5 py-2 rounded-lg text-xs sm:text-sm flex items-center space-x-1.5 shadow-md transition-all shrink-0 cursor-pointer active:scale-95"
              title="Execute command (Return ↵)"
            >
              <CornerDownLeft size={16} className="font-bold stroke-[2.5]" />
              <span className="hidden xs:inline">Run</span>
            </button>
          </form>
        </div>
      )}

      {/* Single-Row Collapsible Auxiliary Touch Keyboard Bar (keeps vertical screen room large!) */}
      {showAccessoryBar && (
        <div 
          className="border-t border-neutral-700/80 bg-neutral-900/95 backdrop-blur-md px-2.5 py-1.5 flex items-center justify-between gap-1.5 select-none shadow-xl overflow-x-auto shrink-0"
          id="terminal-accessory-bar"
        >
          {/* Left cluster: Modifiers, Symbols & Quick Interrupt */}
          <div className="flex items-center gap-1.5 shrink-0">
            {['Esc', 'Tab'].map((btn) => (
              <button
                key={btn}
                type="button"
                onClick={() => handleToolbarPress(btn)}
                className="h-9 px-3 rounded-lg text-xs font-bold text-neutral-100 bg-neutral-800 hover:bg-neutral-700 active:bg-neutral-600 border border-neutral-600/80 transition-all shadow-sm flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer"
              >
                {btn}
              </button>
            ))}

            <button
              type="button"
              onClick={() => handleToolbarPress('Ctrl')}
              className={`h-9 px-3 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center justify-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer ${
                ctrlActive 
                  ? 'bg-indigo-600 text-white border-2 border-indigo-300 ring-2 ring-indigo-400/50' 
                  : 'text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600/80'
              }`}
              title="Toggle Control key modifier"
            >
              <span>Ctrl</span>
            </button>

            <button
              type="button"
              onClick={() => handleToolbarPress('Alt')}
              className={`h-9 px-3 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center justify-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer ${
                altActive 
                  ? 'bg-indigo-600 text-white border-2 border-indigo-300 ring-2 ring-indigo-400/50' 
                  : 'text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600/80'
              }`}
              title="Toggle Alt key modifier"
            >
              <span>Alt</span>
            </button>

            <div className="flex items-center space-x-1 pl-1 border-l border-neutral-700/80">
              {['~', '/', '|', '-'].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => handleToolbarPress(sym)}
                  className="h-9 px-2.5 rounded-lg font-mono text-sm font-bold text-amber-300 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-neutral-500 transition-all flex items-center justify-center min-w-[34px] shrink-0 cursor-pointer"
                  title={`Insert ${sym} into command`}
                >
                  {sym}
                </button>
              ))}
            </div>

            <button
              type="button"
              id="accessory-ctrl-r-btn"
              onClick={() => handleToolbarPress('^R')}
              className={`h-9 px-2.5 rounded-lg text-xs font-bold border transition-all flex items-center justify-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer ${
                reverseSearchOpen
                  ? 'bg-emerald-600 text-white border-emerald-400'
                  : 'text-emerald-300 bg-emerald-950/60 hover:bg-emerald-900/80 border-emerald-700/80'
              }`}
              title="Reverse-i-search command history (Ctrl+R)"
            >
              <Search size={12} />
              <span>^R</span>
            </button>
            <button
              type="button"
              onClick={() => handleToolbarPress('^C')}
              className="h-9 px-2.5 rounded-lg text-xs font-bold text-rose-300 bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/80 transition-all flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer"
              title="Cancel current input (Ctrl+C)"
            >
              ^C
            </button>
            <button
              type="button"
              onClick={() => handleToolbarPress('Clear')}
              className="h-9 px-3 rounded-lg text-xs font-bold text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600/80 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              title="Clear terminal screen (Ctrl+L)"
            >
              Clear
            </button>
          </div>

          {/* Right cluster: Dedicated Copy, Paste & History Up/Down */}
          <div className="flex items-center space-x-1.5 shrink-0">
            <button 
              type="button"
              id="accessory-copy-btn"
              onClick={() => handleToolbarPress('Copy')}
              className={`h-9 px-3 rounded-lg text-xs font-bold border transition-all shadow-sm flex items-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer ${
                copiedId === 'top-copy'
                  ? 'bg-emerald-900/90 text-emerald-200 border-emerald-500'
                  : 'text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border-neutral-600/80'
              }`}
              title="Copy selection or latest command output"
            >
              {copiedId === 'top-copy' ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
              <span>{copiedId === 'top-copy' ? 'Copied' : 'Copy'}</span>
            </button>

            <button 
              type="button"
              id="accessory-paste-btn"
              onClick={() => handleToolbarPress('Paste')}
              className="h-9 px-3 rounded-lg text-xs font-bold text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600/80 transition-all shadow-sm flex items-center space-x-1 whitespace-nowrap shrink-0 cursor-pointer"
              title="Paste text from clipboard or transfer buffer"
            >
              <Clipboard size={14} className="text-neutral-200" />
              <span>Paste</span>
            </button>

            <div className="flex items-center bg-neutral-800 border border-neutral-600/80 rounded-lg overflow-hidden shadow-sm shrink-0">
              <button 
                type="button"
                onClick={() => handleToolbarPress('▲')}
                className="h-9 px-3 hover:bg-neutral-700 active:bg-indigo-600 text-neutral-100 font-bold text-xs flex items-center space-x-1 border-r border-neutral-600/80 transition-colors cursor-pointer"
                title="History Up (Previous Command)"
              >
                <ArrowUp size={14} />
                <span>Up</span>
              </button>
              <button 
                type="button"
                onClick={() => handleToolbarPress('▼')}
                className="h-9 px-3 hover:bg-neutral-700 active:bg-indigo-600 text-neutral-100 font-bold text-xs flex items-center space-x-1 transition-colors cursor-pointer"
                title="History Down (Next Command)"
              >
                <ArrowDown size={14} />
                <span>Down</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enlarged Command Result Viewer Modal */}
      {expandedOutput && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-6"
          onClick={() => setExpandedOutput(null)}
        >
          <div
            className="bg-neutral-950 border border-neutral-700 rounded-2xl w-full max-w-6xl h-[86vh] flex flex-col shadow-2xl overflow-hidden"
            id="command-output-viewer-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Viewer Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-neutral-900 border-b border-neutral-800 shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center space-x-2 text-xs font-mono text-neutral-400">
                  <span className="text-emerald-400 font-bold">{expandedOutput.cwd}</span>
                  <span>·</span>
                  <span>{expandedOutput.timestamp}</span>
                </div>
                <h3 className="text-sm sm:text-base font-bold font-mono text-neutral-100 truncate mt-0.5">
                  $ {expandedOutput.command}
                </h3>
                {expandedOutput.appliedSnippets &&
                  expandedOutput.appliedSnippets.length > 0 &&
                  expandedOutput.expandedCommand && (
                    <div className="mt-1 inline-flex items-center space-x-1.5 text-[11px] font-mono text-fuchsia-300 bg-fuchsia-950/40 border border-fuchsia-800/50 rounded px-2 py-0.5 max-w-full">
                      <Bookmark size={11} className="text-fuchsia-400 shrink-0" />
                      <span className="font-bold shrink-0">{expandedOutput.appliedSnippets.join(', ')}</span>
                      <span className="text-neutral-500">→</span>
                      <span className="truncate text-neutral-200">{expandedOutput.expandedCommand}</span>
                    </div>
                  )}
              </div>

              <div className="flex items-center flex-wrap gap-2 shrink-0 font-sans">
                {setFontSize && (
                  <div className="flex items-center bg-neutral-950 border border-neutral-700 rounded-lg overflow-hidden h-9">
                    <button
                      type="button"
                      onClick={() => setFontSize(prev => Math.max(12, prev - 1))}
                      className="px-2.5 h-full hover:bg-neutral-800 text-neutral-200 font-bold text-xs cursor-pointer"
                    >
                      A-
                    </button>
                    <span className="px-2 text-xs font-mono tabular-nums text-neutral-300 border-x border-neutral-800">
                      {fontSize}px
                    </span>
                    <button
                      type="button"
                      onClick={() => setFontSize(prev => Math.min(28, prev + 1))}
                      className="px-2.5 h-full hover:bg-neutral-800 text-neutral-200 font-bold text-xs cursor-pointer"
                    >
                      A+
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setViewerWrapLines(prev => !prev)}
                  className={`h-9 px-3 rounded-lg text-xs font-semibold border flex items-center space-x-1.5 cursor-pointer ${
                    viewerWrapLines
                      ? 'bg-neutral-800 text-neutral-100 border-neutral-600'
                      : 'bg-indigo-950 text-indigo-200 border-indigo-600'
                  }`}
                >
                  <WrapText size={14} />
                  <span>{viewerWrapLines ? 'Wrap On' : 'Scroll Wide'}</span>
                </button>

                {onTransferToFile && (
                  <button
                    type="button"
                    onClick={() => {
                      const cleanName = expandedOutput.command.split(/\s+/)[0]?.replace(/[^a-zA-Z0-9_-]/g, '') || 'output';
                      onTransferToFile(expandedOutput.output, `${cleanName}_output.txt`);
                      setExpandedOutput(null);
                    }}
                    className="h-9 px-3 rounded-lg text-xs font-semibold bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <FilePlus size={14} />
                    <span>Open in Editor</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyAction(expandedOutput.output, 'viewer-copy', expandedOutput.command)}
                  className={`h-9 px-3.5 rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition-colors ${
                    copiedId === 'viewer-copy'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  }`}
                >
                  {copiedId === 'viewer-copy' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedId === 'viewer-copy' ? 'Copied Result!' : 'Copy Full Output'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedOutput(null)}
                  className="h-9 w-9 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center cursor-pointer"
                  title="Close Output Viewer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Large Output Content Body */}
            <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 bg-[#07080a] select-text">
              <pre
                className={`${viewerWrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'} font-mono leading-relaxed ${
                  expandedOutput.isError ? 'text-rose-400' : 'text-neutral-100'
                }`}
                style={{ fontSize: `${Math.max(fontSize, 14)}px` }}
              >
                {expandedOutput.output}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Copy & Paste Data Transfer Modal */}
      {isTransferModalOpen && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-5"
          onClick={() => setIsTransferModalOpen(false)}
        >
          <div
            className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-2xl max-h-[86vh] flex flex-col shadow-2xl overflow-hidden font-sans"
            id="transfer-paste-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800 bg-neutral-950/70">
              <div className="flex items-center space-x-2">
                <Clipboard size={18} className="text-indigo-400" />
                <h3 className="text-sm sm:text-base font-bold text-neutral-100">
                  Copy & Paste Data Transfer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTransferModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-neutral-300">
                  Paste or edit text, keys, outputs, or multi-line commands to transfer:
                </label>
                <textarea
                  autoFocus
                  value={manualPasteText}
                  onChange={(e) => setManualPasteText(e.target.value)}
                  placeholder="Press Ctrl+V / Cmd+V or long-press Paste here..."
                  className="w-full h-36 bg-neutral-950 border border-neutral-700 rounded-xl p-3 font-mono text-xs sm:text-sm text-neutral-100 placeholder-neutral-500 outline-none focus:border-indigo-500 resize-y"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await handleCopyAction(manualPasteText, 'modal-copy', 'Transfer box');
                    }}
                    disabled={!manualPasteText}
                    className="h-9 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-100 text-xs font-semibold flex items-center space-x-1.5 border border-neutral-700 cursor-pointer"
                  >
                    <Copy size={13} />
                    <span>Copy Text</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {onTransferToFile && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!manualPasteText) return;
                          saveToTransferBuffer(manualPasteText, 'Saved file');
                          onTransferToFile(manualPasteText, 'transferred_data.txt');
                          setIsTransferModalOpen(false);
                        }}
                        disabled={!manualPasteText}
                        className="h-9 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-100 text-xs font-semibold flex items-center space-x-1.5 border border-neutral-700 cursor-pointer"
                      >
                        <FilePlus size={13} />
                        <span>Save to File</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (!manualPasteText) return;
                        saveToTransferBuffer(manualPasteText, 'Transferred input');
                        applyPastedText(manualPasteText);
                        setIsTransferModalOpen(false);
                        showToast('Inserted into active screen');
                      }}
                      disabled={!manualPasteText}
                      className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Clipboard size={13} />
                      <span>Insert into Terminal</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Recent Copied / Transferred Items */}
              <div className="space-y-2 border-t border-neutral-800 pt-3">
                <div className="flex items-center justify-between text-xs text-neutral-400">
                  <span className="font-semibold text-neutral-300">Recent Copied Items ({transferHistory.length})</span>
                  <div className="flex items-center space-x-3">
                    <span>Click Paste to insert</span>
                    {transferHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          clearTransferHistory();
                          setManualPasteText('');
                          showToast('Cleared transfer history');
                        }}
                        className="text-rose-400 hover:text-rose-300 underline cursor-pointer font-medium"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                {transferHistory.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-3 text-center bg-neutral-950/60 rounded-lg border border-neutral-800">
                    Nothing copied yet. Click Copy on any command result, workflow, or file to stage it here.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {transferHistory.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center space-x-2 text-[11px] text-neutral-400">
                            <span className="font-semibold text-indigo-300 truncate">{item.label}</span>
                            <span>·</span>
                            <span className="tabular-nums">{item.timestamp}</span>
                          </div>
                          <div className="font-mono text-neutral-200 truncate mt-0.5">{item.text}</div>
                        </div>
                        <div className="flex items-center space-x-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyAction(item.text, `hist-${idx}`, item.label)}
                            className="h-8 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold cursor-pointer"
                          >
                            {copiedId === `hist-${idx}` ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              applyPastedText(item.text);
                              setIsTransferModalOpen(false);
                              showToast('Pasted from history');
                            }}
                            className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            Paste
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Session Command & Result Log Viewer & Export Modal */}
      {isLogModalOpen && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-6"
          onClick={() => setIsLogModalOpen(false)}
        >
          <div
            className="bg-neutral-950 border border-neutral-700 rounded-2xl w-full max-w-5xl h-[86vh] flex flex-col shadow-2xl overflow-hidden font-sans"
            id="session-log-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-neutral-900 border-b border-neutral-800 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center space-x-2">
                  <ScrollText size={18} className="text-emerald-400 shrink-0" />
                  <h3 className="text-sm sm:text-base font-bold text-neutral-100">
                    Session Command &amp; Result Log
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums bg-emerald-950 text-emerald-300 border border-emerald-700/60 px-2 py-0.5 rounded">
                    {sessionLog.length} entries
                  </span>
                </div>
                <p className="text-[11px] font-mono text-neutral-400 mt-0.5 truncate">
                  Live VFS Path: <span className="text-indigo-300">{SESSION_LOG_VFS_PATH}</span>
                </p>
              </div>

              <div className="flex items-center flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleClearLogEntries}
                  className="h-9 px-3 rounded-lg text-xs font-semibold bg-neutral-800 hover:bg-rose-950/70 text-rose-300 border border-neutral-700 hover:border-rose-700 flex items-center space-x-1.5 cursor-pointer"
                  title="Clear recorded session log entries"
                >
                  <Trash2 size={13} />
                  <span>Clear Log</span>
                </button>

                {onTransferToFile && (
                  <button
                    type="button"
                    onClick={() => {
                      onTransferToFile(formatSessionLogText(sessionLog), 'ish-session.log');
                      setIsLogModalOpen(false);
                    }}
                    className="h-9 px-3 rounded-lg text-xs font-semibold bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <FilePlus size={14} />
                    <span>Open in Editor</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    handleCopyAction(formatSessionLogText(sessionLog), 'full-log-copy', 'Full Session Log')
                  }
                  className="h-9 px-3 rounded-lg text-xs font-semibold bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600 flex items-center space-x-1.5 cursor-pointer"
                >
                  {copiedId === 'full-log-copy' ? (
                    <Check size={14} className="text-emerald-400" />
                  ) : (
                    <Copy size={14} />
                  )}
                  <span>{copiedId === 'full-log-copy' ? 'Copied Log' : 'Copy All'}</span>
                </button>

                <button
                  type="button"
                  id="session-log-download-btn"
                  onClick={handleExportLogFile}
                  className="h-9 px-3.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center space-x-1.5 shadow cursor-pointer"
                >
                  <Download size={14} />
                  <span>Export .log File</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsLogModalOpen(false)}
                  className="h-9 w-9 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center cursor-pointer"
                  title="Close Log Viewer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Log Content Preview */}
            <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-5 bg-[#07080a] select-text">
              <pre
                className="whitespace-pre-wrap break-words font-mono text-neutral-200 leading-relaxed"
                style={{ fontSize: `${Math.max(13, fontSize - 1)}px` }}
              >
                {formatSessionLogText(sessionLog)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
