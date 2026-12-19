import React, { useState, useEffect, useRef } from 'react';
import { PREMADE_WORKFLOWS, Workflow } from '../utils/workflows';
import { copyDataToClipboard } from '../utils/clipboard';
import {
  FavoriteCommand,
  loadFavoriteCommands,
  addFavoriteCommand,
  updateFavoriteCommand,
  removeFavoriteCommand,
  isCommandFavorited,
  formatFavoriteCommandForExec
} from '../utils/favoriteCommands';
import {
  validateWalletAddress,
  validateWalletAddressesInScript,
  emitTerminalValidationFeedback,
  WalletValidationResult,
  ScriptWalletValidationSummary
} from '../utils/walletValidator';
import {
  ConnectedWalletState,
  normalizeWalletAddressInput,
  shortenWalletAddress
} from '../utils/walletConnector';
import { BUNDLE_ALIASES } from '../utils/bundles';
import { 
  ShieldAlert, 
  Key, 
  Coins, 
  Play, 
  CheckCircle, 
  Clock, 
  Search, 
  Download,
  Copy,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Star,
  Plus,
  Trash2,
  Edit3,
  X,
  Check,
  ShieldCheck,
  AlertTriangle,
  Wallet,
  KeyRound,
  Send
} from 'lucide-react';

export { validateWalletAddress, validateWalletAddressesInScript };

interface WorkflowsProps {
  installedPackages: string[];
  setInstalledPackages: React.Dispatch<React.SetStateAction<string[]>>;
  onExecuteCommand: (cmd: string) => void;
  externalSearchQuery?: string;
  onExternalSearchChange?: (q: string) => void;
  connectedWallet?: ConnectedWalletState | null;
  onOpenWalletModal?: () => void;
  onOpenTransferModal?: (prefillDestAddress?: string) => void;
  onOpenSeedVault?: () => void;
}

export default function Workflows({
  installedPackages,
  setInstalledPackages,
  onExecuteCommand,
  externalSearchQuery,
  onExternalSearchChange,
  connectedWallet,
  onOpenWalletModal,
  onOpenTransferModal,
  onOpenSeedVault
}: WorkflowsProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'hacking' | 'cryptography' | 'cryptocurrency'>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'Advanced'>('all');
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const searchQuery = externalSearchQuery !== undefined ? externalSearchQuery : internalSearchQuery;
  const setSearchQuery = (val: string) => {
    setInternalSearchQuery(val);
    onExternalSearchChange?.(val);
  };
  const [expandedWorkflows, setExpandedWorkflows] = useState<Record<string, boolean>>({
    'crypto-transfer-sequence': true,
    'crypto-rsa-aes': true,
    'crypto-btc-mining': true,
    'hack-recon-surface': true,
    'metamask-live-automation': true
  });
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [runningPipelineId, setRunningPipelineId] = useState<string | null>(null);
  const pipelineTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      pipelineTimersRef.current.forEach((id) => window.clearTimeout(id));
      pipelineTimersRef.current = [];
    };
  }, []);

  // Saved Favorites state (persisted in localStorage)
  const [favorites, setFavorites] = useState<FavoriteCommand[]>(() => loadFavoriteCommands());
  const [favoritesExpanded, setFavoritesExpanded] = useState(true);
  const [showFavoriteForm, setShowFavoriteForm] = useState(false);
  const [editingFavoriteId, setEditingFavoriteId] = useState<string | null>(null);
  const [favNameInput, setFavNameInput] = useState('');
  const [favCmdInput, setFavCmdInput] = useState('');
  const [favCategoryInput, setFavCategoryInput] = useState<FavoriteCommand['category']>('custom');

  // Wallet Address Pre-Flight Validator state
  const [walletInput, setWalletInput] = useState('');
  const [walletCheckResult, setWalletCheckResult] = useState<WalletValidationResult | null>(null);
  const [walletValidatorExpanded, setWalletValidatorExpanded] = useState(true);
  const [walletBlockedNotice, setWalletBlockedNotice] = useState<string | null>(null);

  useEffect(() => {
    const syncFavorites = (e: Event) => {
      const custom = e as CustomEvent<FavoriteCommand[] | undefined>;
      if (Array.isArray(custom.detail)) {
        setFavorites(custom.detail);
      } else {
        setFavorites(loadFavoriteCommands());
      }
    };
    window.addEventListener('ish:favorites-updated', syncFavorites);
    return () => window.removeEventListener('ish:favorites-updated', syncFavorites);
  }, []);

  useEffect(() => {
    const onUseWallet = (e: Event) => {
      const addr = (e as CustomEvent<string>).detail;
      if (!addr) return;
      setWalletValidatorExpanded(true);
      handleValidateWalletInput(addr);
    };
    window.addEventListener('ish:use-wallet-in-workflows', onUseWallet);
    return () => window.removeEventListener('ish:use-wallet-in-workflows', onUseWallet);
  }, []);

  const openNewFavoriteForm = () => {
    setEditingFavoriteId(null);
    setFavNameInput('');
    setFavCmdInput('');
    setFavCategoryInput('custom');
    setShowFavoriteForm(true);
    setFavoritesExpanded(true);
  };

  const openEditFavoriteForm = (fav: FavoriteCommand) => {
    setEditingFavoriteId(fav.id);
    setFavNameInput(fav.name);
    setFavCmdInput(fav.command);
    setFavCategoryInput(fav.category);
    setShowFavoriteForm(true);
    setFavoritesExpanded(true);
  };

  const handleSaveFavoriteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!favCmdInput.trim()) return;

    if (editingFavoriteId) {
      setFavorites(
        updateFavoriteCommand(editingFavoriteId, {
          name: favNameInput,
          command: favCmdInput,
          category: favCategoryInput
        })
      );
    } else {
      setFavorites(
        addFavoriteCommand({
          name: favNameInput,
          command: favCmdInput,
          category: favCategoryInput
        })
      );
    }
    setShowFavoriteForm(false);
    setEditingFavoriteId(null);
    setFavNameInput('');
    setFavCmdInput('');
  };

  const handleToggleStepFavorite = (
    stepTitle: string,
    stepCommand: string,
    category: Workflow['category']
  ) => {
    const normalized = stepCommand.trim();
    const existing = favorites.find(f => f.command.trim() === normalized);
    if (existing) {
      setFavorites(removeFavoriteCommand(existing.id));
    } else {
      setFavorites(
        addFavoriteCommand({
          name: stepTitle,
          command: normalized,
          category
        })
      );
      setFavoritesExpanded(true);
    }
  };

  /**
   * Pre-flight helper: validates any blockchain wallet addresses embedded in a
   * script before dispatching it to the shell, emitting immediate terminal feedback.
   */
  const validateScriptWalletsBeforeRun = (
    script: string,
    explicitAddress?: string
  ): { allowed: boolean; summary: ScriptWalletValidationSummary } => {
    const summary = validateWalletAddressesInScript(script, explicitAddress);
    if (summary.hasWalletAddresses) {
      emitTerminalValidationFeedback(
        summary.terminalCommandLabel,
        summary.terminalOutput,
        !summary.allValid
      );
      if (!summary.allValid) {
        const firstBad = summary.invalidResults[0];
        setWalletBlockedNotice(
          `Blocked execution: invalid wallet "${firstBad.address}" (${firstBad.reason})`
        );
        setTimeout(() => setWalletBlockedNotice(null), 4500);
        return { allowed: false, summary };
      }
      setWalletBlockedNotice(null);
    }
    return { allowed: true, summary };
  };

  const handleValidateWalletInput = (addressOverride?: string) => {
    const rawTarget = (addressOverride !== undefined ? addressOverride : walletInput).trim();
    const target = normalizeWalletAddressInput(rawTarget) || rawTarget;
    if (addressOverride !== undefined) {
      setWalletInput(target);
    }
    const result = validateWalletAddress(target);
    setWalletCheckResult(result);

    const outputLines = result.valid
      ? [
          `[PASS] ${result.networkLabel} (${result.format})`,
          `       Address: ${result.address}`,
          `       Detail : ${result.reason}`
        ].join('\n')
      : [
          `[FAIL] ${result.networkLabel} (${result.format})`,
          `       Address: ${result.address || '(empty)'}`,
          `       Reason : ${result.reason}`
        ].join('\n');

    emitTerminalValidationFeedback(
      target ? `wallet-check "${target}"` : 'wallet-check ""',
      outputLines,
      !result.valid
    );
    return result;
  };

  const handleUseValidatedWalletInScript = () => {
    const result = handleValidateWalletInput();
    if (!result.valid) {
      setWalletBlockedNotice(`Cannot insert invalid address: ${result.reason}`);
      setTimeout(() => setWalletBlockedNotice(null), 4000);
      return;
    }
    setEditingFavoriteId(null);
    setFavNameInput(`${result.networkLabel} Wallet Check`);
    setFavCmdInput(
      result.network === 'ethereum'
        ? `WALLET="${result.address}"\nwallet balance $WALLET\nwallet rpc eth_gasPrice`
        : `WALLET="${result.address}"\necho "Target ${result.networkLabel} wallet: $WALLET"`
    );
    setFavCategoryInput('cryptocurrency');
    setShowFavoriteForm(true);
    setFavoritesExpanded(true);
  };

  const isWalletLinkedCommand = (cmd: string) =>
    /(\$WALLET|\$METAMASK_ADDRESS|\$ETH_ADDRESS|\$EVM_RPC_URL|^\s*(?:wallet|metamask)\b|;\s*(?:wallet|metamask)\b|&&\s*(?:wallet|metamask)\b)/im.test(
      cmd
    );

  const handleRunFavorite = (fav: FavoriteCommand) => {
    const runnable = formatFavoriteCommandForExec(fav.command);
    if (!runnable) return;
    const { allowed } = validateScriptWalletsBeforeRun(runnable);
    if (!allowed) return;
    onExecuteCommand(runnable);
  };

  const handleRunWorkflowStep = (stepCommand: string) => {
    const { allowed } = validateScriptWalletsBeforeRun(stepCommand);
    if (!allowed) return;
    onExecuteCommand(stepCommand);
  };

  const toggleExpand = (id: string) => {
    setExpandedWorkflows(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleCopy = async (text: string) => {
    await copyDataToClipboard(text, 'Workflow command');
    setCopiedCmd(text);
    setTimeout(() => setCopiedCmd(null), 2000);
  };

  const handleInstallMissing = (required: string[]) => {
    const missing = required.filter(p => !installedPackages.includes(p));
    if (missing.length === 0) return;
    const cmd = `apk add ${missing.join(' ')}`;
    onExecuteCommand(cmd);
    setInstalledPackages(prev => Array.from(new Set([...prev, ...missing])));
  };

  const handleRunFullWorkflow = (workflow: Workflow) => {
    const combinedScript = workflow.steps.map(s => s.command).join('\n');
    const { allowed } = validateScriptWalletsBeforeRun(combinedScript);
    if (!allowed) return;

    pipelineTimersRef.current.forEach((id) => window.clearTimeout(id));
    pipelineTimersRef.current = [];
    setRunningPipelineId(workflow.id);

    // First, install missing packages if any
    const missing = workflow.requiredPackages.filter(p => !installedPackages.includes(p));
    let stepDelay = 200;

    if (missing.length > 0) {
      const pkgTimer = window.setTimeout(() => {
        onExecuteCommand(`apk add ${missing.join(' ')}`);
        setInstalledPackages(prev => Array.from(new Set([...prev, ...missing])));
      }, stepDelay);
      pipelineTimersRef.current.push(pkgTimer);
      stepDelay += 1200;
    }

    const runnableSteps = workflow.steps.filter(
      step => !(step.command.startsWith('apk add') && missing.length === 0)
    );

    if (runnableSteps.length === 0) {
      const doneTimer = window.setTimeout(() => setRunningPipelineId(null), 500);
      pipelineTimersRef.current.push(doneTimer);
      return;
    }

    // Execute each runnable step sequentially with pacing for realistic terminal output
    runnableSteps.forEach((step, index) => {
      const trimmedCmd = step.command.trim();
      const commandToRun =
        connectedWallet && /^wallet\s+connect(\s*&&\s*wallet\s+status)?$/i.test(trimmedCmd)
          ? 'wallet status'
          : step.command;
      const stepTimer = window.setTimeout(() => {
        onExecuteCommand(commandToRun);
        if (index === runnableSteps.length - 1) {
          const endTimer = window.setTimeout(() => setRunningPipelineId(null), 800);
          pipelineTimersRef.current.push(endTimer);
        }
      }, stepDelay);
      pipelineTimersRef.current.push(stepTimer);
      stepDelay += 1400;
    });
  };

  const filteredFavorites = favorites.filter(fav => {
    const matchesCat =
      selectedCategory === 'all' || fav.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      fav.name.toLowerCase().includes(q) ||
      fav.command.toLowerCase().includes(q) ||
      fav.category.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const filteredWorkflows = PREMADE_WORKFLOWS.filter(wf => {
    const matchesCat = selectedCategory === 'all' || wf.category === selectedCategory;
    const matchesDifficulty = difficultyFilter === 'all' || wf.difficulty === difficultyFilter;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch = !q || 
      wf.title.toLowerCase().includes(q) || 
      wf.category.toLowerCase().includes(q) ||
      wf.description.toLowerCase().includes(q) ||
      wf.objective.toLowerCase().includes(q) ||
      wf.badge.toLowerCase().includes(q) ||
      wf.steps.some(s => s.command.toLowerCase().includes(q) || s.title.toLowerCase().includes(q));
    return matchesCat && matchesDifficulty && matchesSearch;
  });

  const getCategoryMeta = (cat: 'hacking' | 'cryptography' | 'cryptocurrency') => {
    switch (cat) {
      case 'hacking':
        return {
          icon: ShieldAlert,
          color: 'text-rose-400',
          bg: 'bg-rose-950/40 border-rose-800/40',
          badgeBg: 'bg-rose-900/60 text-rose-300 border-rose-700/50',
          buttonBg: 'bg-rose-600 hover:bg-rose-500'
        };
      case 'cryptography':
        return {
          icon: Key,
          color: 'text-indigo-400',
          bg: 'bg-indigo-950/40 border-indigo-800/40',
          badgeBg: 'bg-indigo-900/60 text-indigo-300 border-indigo-700/50',
          buttonBg: 'bg-indigo-600 hover:bg-indigo-500'
        };
      case 'cryptocurrency':
        return {
          icon: Coins,
          color: 'text-amber-400',
          bg: 'bg-amber-950/40 border-amber-800/40',
          badgeBg: 'bg-amber-900/60 text-amber-300 border-amber-700/50',
          buttonBg: 'bg-amber-600 hover:bg-amber-500'
        };
    }
  };

  const favFormWalletSummary = favCmdInput.trim()
    ? validateWalletAddressesInScript(favCmdInput)
    : null;

  return (
    <div className="flex flex-col h-full space-y-4">
      {walletBlockedNotice && (
        <div
          id="workflows-wallet-blocked-alert"
          className="bg-rose-950/80 border border-rose-700/70 text-rose-200 rounded-xl px-3 py-2 text-xs font-mono flex items-center justify-between gap-2 shadow-sm"
        >
          <div className="flex items-center space-x-2 min-w-0">
            <AlertTriangle size={14} className="text-rose-400 shrink-0" />
            <span className="truncate">{walletBlockedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setWalletBlockedNotice(null)}
            className="text-rose-300 hover:text-white p-0.5 rounded cursor-pointer shrink-0"
            aria-label="Dismiss wallet alert"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Wallet Address Pre-Flight Validator */}
      <div
        id="workflows-wallet-validator-card"
        className="bg-neutral-900/60 border border-emerald-500/30 rounded-xl overflow-hidden shadow-md"
      >
        <div className="p-3 flex flex-wrap items-center justify-between gap-2 bg-neutral-900/90 border-b border-neutral-800/80">
          <button
            type="button"
            onClick={() => setWalletValidatorExpanded(prev => !prev)}
            className="flex items-center space-x-2 text-left cursor-pointer focus:outline-none"
          >
            <Wallet size={15} className="text-emerald-400 shrink-0" />
            <h2 className="text-xs sm:text-sm font-bold text-neutral-100 uppercase tracking-wide">
              Wallet Address Pre-Flight Validator
            </h2>
            <span className="text-[10px] font-mono bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 px-1.5 py-0.5 rounded">
              BTC · ETH · SOL · TRX
            </span>
            <span className="text-neutral-500">
              {walletValidatorExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenWalletModal && (
              <button
                type="button"
                id="workflows-connect-wallet-btn"
                onClick={onOpenWalletModal}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  connectedWallet
                    ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border-neutral-700'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                }`}
              >
                <Wallet size={12} />
                <span>{connectedWallet ? 'Manage Wallet' : 'Connect Wallet'}</span>
              </button>
            )}
            {connectedWallet && (
              <button
                type="button"
                id="workflows-use-connected-wallet-btn"
                onClick={() => handleValidateWalletInput(connectedWallet.address)}
                className="px-2.5 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200 border border-emerald-700/60 text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                title={`Validate ${connectedWallet.address}`}
              >
                Use {shortenWalletAddress(connectedWallet.address, 5, 4)}
                {connectedWallet.balanceFormatted !== null
                  ? ` · ${connectedWallet.balanceFormatted} ${connectedWallet.nativeSymbol}`
                  : ''}
              </button>
            )}
            {onOpenSeedVault && (
              <button
                type="button"
                id="workflows-seed-vault-btn"
                onClick={onOpenSeedVault}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border bg-amber-950/80 hover:bg-amber-900 text-amber-200 border-amber-700/60 transition-colors"
                title="Search VFS & logs for wallet seed phrases and save them locally"
              >
                <KeyRound size={12} />
                <span>Seed Vault</span>
              </button>
            )}
            {onOpenTransferModal && (
              <button
                type="button"
                id="workflows-transfer-funds-btn"
                onClick={() => onOpenTransferModal(walletCheckResult?.valid ? walletCheckResult.address : undefined)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500 transition-colors"
                title="Open Transfer Funds directly (native sweep, ERC-20 tokens, or Electrum BTC helper)"
              >
                <Send size={12} />
                <span>Transfer Funds</span>
              </button>
            )}
          </div>
        </div>

        {walletValidatorExpanded && (
          <div className="p-3 space-y-2.5 bg-neutral-950/50">
            {/* Live MetaMask / Shell Variable Link Strip */}
            <div
              id="workflows-metamask-command-link"
              className={`rounded-lg border px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                connectedWallet
                  ? 'bg-orange-950/25 border-orange-600/45 text-orange-100'
                  : 'bg-neutral-900/70 border-neutral-800 text-neutral-300'
              }`}
            >
              {connectedWallet ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="font-bold text-orange-300">MetaMask CLI Link:</span>
                    <code className="px-1.5 py-0.5 rounded bg-black/50 text-emerald-300 font-mono text-[10px] border border-neutral-800">
                      $WALLET={shortenWalletAddress(connectedWallet.address, 5, 4)}
                    </code>
                    <span className="text-neutral-400 font-mono text-[10px]">
                      · {connectedWallet.chainLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 shrink-0">
                    <button
                      type="button"
                      id="workflows-quick-wallet-status-btn"
                      onClick={() => onExecuteCommand('wallet status && wallet env')}
                      className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700 font-mono text-[10px] font-semibold cursor-pointer"
                      title="Run wallet status && wallet env in terminal"
                    >
                      ▶ status
                    </button>
                    <button
                      type="button"
                      id="workflows-quick-wallet-balance-btn"
                      onClick={() => onExecuteCommand('wallet balance')}
                      className="px-2 py-0.5 rounded bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 border border-emerald-700/60 font-mono text-[10px] font-semibold cursor-pointer"
                      title="Query live on-chain balance via MetaMask"
                    >
                      ▶ balance
                    </button>
                    <button
                      type="button"
                      id="workflows-quick-wallet-rpc-btn"
                      onClick={() => onExecuteCommand('wallet rpc eth_blockNumber && wallet rpc eth_gasPrice')}
                      className="px-2 py-0.5 rounded bg-indigo-950/80 hover:bg-indigo-900 text-indigo-200 border border-indigo-700/60 font-mono text-[10px] font-semibold cursor-pointer"
                      title="Run eth_blockNumber & eth_gasPrice on connected EVM chain"
                    >
                      ▶ rpc gas
                    </button>
                    <button
                      type="button"
                      id="workflows-quick-wallet-sign-btn"
                      onClick={() => onExecuteCommand('wallet sign "Verify iSH Terminal session for $WALLET"')}
                      className="px-2 py-0.5 rounded bg-orange-950/80 hover:bg-orange-900 text-orange-200 border border-orange-600/60 font-mono text-[10px] font-semibold cursor-pointer"
                      title="Prompt MetaMask personal_sign in terminal"
                    >
                      ▶ sign
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-neutral-400">
                    Link MetaMask to automatically populate{' '}
                    <code className="text-orange-300 font-mono">$WALLET</code>,{' '}
                    <code className="text-orange-300 font-mono">$METAMASK_ADDRESS</code> & live RPC commands.
                  </span>
                  <button
                    type="button"
                    id="workflows-quick-metamask-connect-btn"
                    onClick={() => onExecuteCommand('wallet connect')}
                    className="px-2.5 py-0.5 rounded bg-orange-600 hover:bg-orange-500 text-white font-mono text-[10px] font-bold cursor-pointer shrink-0"
                    title="Execute wallet connect in terminal to link MetaMask"
                  >
                    ▶ wallet connect
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="workflows-wallet-validator-input"
                type="text"
                value={walletInput}
                onChange={e => {
                  const val = e.target.value;
                  setWalletInput(val);
                  if (!val.trim()) {
                    setWalletCheckResult(null);
                  }
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleValidateWalletInput();
                  }
                }}
                placeholder="Paste BTC (1.../3.../bc1...), ETH (0x...), SOL, or TRX address to check..."
                spellCheck={false}
                className="flex-1 bg-neutral-950 border border-neutral-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 rounded-lg px-3 py-1.5 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  id="workflows-wallet-validate-btn"
                  onClick={() => handleValidateWalletInput()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-sm transition-colors"
                  title="Validate wallet address and send immediate feedback to terminal output"
                >
                  <ShieldCheck size={13} />
                  <span>Validate</span>
                </button>
                <button
                  type="button"
                  id="workflows-wallet-use-in-script-btn"
                  onClick={handleUseValidatedWalletInScript}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold cursor-pointer transition-colors"
                  title="Validate and insert WALLET=... into a new Favorite script"
                >
                  Use in Script
                </button>
              </div>
            </div>

            {/* Quick Format Samples */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="text-neutral-500 font-semibold uppercase tracking-wider mr-0.5">
                Samples:
              </span>
              {[
                { label: 'ETH (0x...)', addr: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e' },
                { label: 'BTC SegWit (bc1q)', addr: 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq' },
                { label: 'BTC Legacy (1...)', addr: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa' },
                { label: 'SOL (Base58)', addr: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU' },
                { label: 'Bad ETH', addr: '0x742d35CcInvalidAddr' }
              ].map(sample => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => handleValidateWalletInput(sample.addr)}
                  className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 font-mono cursor-pointer transition-colors"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            {walletCheckResult && (
              <div
                id="workflows-wallet-validator-result"
                className={`rounded-lg border px-3 py-2 text-[11px] font-mono flex items-start justify-between gap-2 ${
                  walletCheckResult.valid
                    ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                    : 'bg-rose-950/50 border-rose-700/60 text-rose-200'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center space-x-1.5 font-sans font-bold text-xs">
                    {walletCheckResult.valid ? (
                      <ShieldCheck size={13} className="text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle size={13} className="text-rose-400 shrink-0" />
                    )}
                    <span>
                      {walletCheckResult.valid ? 'Valid' : 'Invalid'} · {walletCheckResult.networkLabel} ({walletCheckResult.format})
                    </span>
                  </div>
                  <p className="text-neutral-300 break-words">{walletCheckResult.reason}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {walletCheckResult.valid && onOpenTransferModal && (
                    <button
                      type="button"
                      id="workflows-transfer-validated-btn"
                      onClick={() => onOpenTransferModal(walletCheckResult.address)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-sans font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm transition-colors"
                      title={`Pre-fill ${walletCheckResult.address} in Transfer Funds`}
                    >
                      <Send size={11} />
                      <span>Transfer Funds to Address</span>
                    </button>
                  )}
                  <span className="text-[10px] text-neutral-400 shrink-0">Logged to terminal</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {/* Saved Favorites Section */}
      <div
        id="workflows-favorites-section"
        className="bg-neutral-900/60 border border-amber-500/35 rounded-xl overflow-hidden shadow-md"
      >
        <div className="p-3.5 flex flex-wrap items-center justify-between gap-2 bg-neutral-900/90 border-b border-neutral-800/80">
          <button
            type="button"
            onClick={() => setFavoritesExpanded(prev => !prev)}
            className="flex items-center space-x-2 text-left cursor-pointer focus:outline-none"
          >
            <Star size={16} className="text-amber-400 fill-amber-400 shrink-0" />
            <h2 className="text-sm font-bold text-neutral-100 uppercase tracking-wide">
              Favorites
            </h2>
            <span className="text-[10px] font-mono tabular-nums bg-amber-950/80 text-amber-300 border border-amber-700/60 px-2 py-0.5 rounded-full">
              {favorites.length} saved
            </span>
            <span className="text-neutral-500">
              {favoritesExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </span>
          </button>

          <button
            type="button"
            id="favorites-add-toggle-btn"
            onClick={() => (showFavoriteForm ? setShowFavoriteForm(false) : openNewFavoriteForm())}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1 transition-colors cursor-pointer ${
              showFavoriteForm
                ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                : 'bg-amber-600 hover:bg-amber-500 text-white shadow-sm'
            }`}
          >
            {showFavoriteForm ? <X size={13} /> : <Plus size={13} />}
            <span>{showFavoriteForm ? 'Cancel' : 'Save Command'}</span>
          </button>
        </div>

        {/* Inline Add / Edit Favorite Script Form */}
        {showFavoriteForm && (
          <form
            id="favorites-editor-form"
            onSubmit={handleSaveFavoriteSubmit}
            className="p-3.5 bg-neutral-950/80 border-b border-neutral-800 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-1">
                  Command / Script Label
                </label>
                <input
                  id="favorite-name-input"
                  type="text"
                  value={favNameInput}
                  onChange={e => setFavNameInput(e.target.value)}
                  placeholder="e.g. Subdomain & Port Sweep"
                  className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-1">
                  Category
                </label>
                <select
                  id="favorite-category-select"
                  value={favCategoryInput}
                  onChange={e => setFavCategoryInput(e.target.value as FavoriteCommand['category'])}
                  className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-xs text-neutral-100 outline-none"
                >
                  <option value="custom">Custom Script</option>
                  <option value="hacking">Hacking & Recon</option>
                  <option value="cryptography">Cryptography</option>
                  <option value="cryptocurrency">Cryptocurrency</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-1">
                Terminal Command or Multi-Line Script
              </label>
              <textarea
                id="favorite-command-input"
                rows={3}
                value={favCmdInput}
                onChange={e => setFavCmdInput(e.target.value)}
                placeholder={'nmap -sT -Pn --top-ports 50 scanme.nmap.org\necho "Scan complete"'}
                spellCheck={false}
                required
                className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-500 rounded-lg p-2.5 font-mono text-xs text-emerald-300 placeholder-neutral-500 outline-none resize-y"
              />
              {favFormWalletSummary && favFormWalletSummary.hasWalletAddresses && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {favFormWalletSummary.results.map((res, idx) => (
                    <span
                      key={`${res.address}-${idx}`}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border inline-flex items-center space-x-1 ${
                        res.valid
                          ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                          : 'bg-rose-950/70 text-rose-300 border-rose-700/60'
                      }`}
                      title={res.reason}
                    >
                      <span>{res.valid ? '✓' : '✗'}</span>
                      <span>{res.networkLabel}:</span>
                      <span className="truncate max-w-[140px]">{res.address}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  id="favorites-insert-metamask-template-btn"
                  onClick={() => {
                    if (!favNameInput.trim()) {
                      setFavNameInput('MetaMask Status & Gas Check');
                    }
                    setFavCategoryInput('cryptocurrency');
                    setFavCmdInput(
                      'wallet status\nwallet balance $WALLET\nwallet rpc eth_gasPrice'
                    );
                  }}
                  className="px-2 py-1 rounded bg-orange-950/70 hover:bg-orange-900/90 text-orange-200 border border-orange-600/60 text-[10px] font-mono font-semibold cursor-pointer"
                  title="Insert a runnable script linked to your active $WALLET MetaMask address"
                >
                  + MetaMask $WALLET Script
                </button>
                <span className="text-[10px] text-neutral-500">
                  Multi-line scripts chain automatically and expand $WALLET.
                </span>
              </div>
              <button
                type="submit"
                id="favorite-save-submit-btn"
                disabled={!favCmdInput.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Check size={13} />
                <span>{editingFavoriteId ? 'Update Favorite' : 'Save to Favorites'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Saved Favorites List */}
        {favoritesExpanded && (
          <div className="p-3 space-y-2">
            {filteredFavorites.length === 0 ? (
              <div className="py-5 px-3 text-center bg-neutral-950/40 border border-dashed border-neutral-800 rounded-xl space-y-2">
                <p className="text-xs text-neutral-400">
                  {favorites.length === 0
                    ? 'No favorite commands saved yet.'
                    : `No favorites match "${searchQuery}".`}
                </p>
                {favorites.length === 0 && (
                  <button
                    type="button"
                    onClick={openNewFavoriteForm}
                    className="px-3 py-1 rounded-lg bg-amber-950/70 hover:bg-amber-900 text-amber-200 border border-amber-700/60 text-xs font-semibold cursor-pointer"
                  >
                    + Add your first command
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredFavorites.map(fav => {
                  const lineCount = fav.command.split(/\r?\n/).filter(Boolean).length;
                  return (
                    <div
                      key={fav.id}
                      id={`favorite-item-${fav.id}`}
                      className="bg-neutral-950/70 border border-neutral-800/90 hover:border-amber-500/40 rounded-xl p-2.5 space-y-2 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center space-x-2 min-w-0">
                          <Star size={12} className="text-amber-400 fill-amber-400 shrink-0" />
                          <span className="text-xs font-bold text-neutral-100 truncate">
                            {fav.name}
                          </span>
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 border border-neutral-700 shrink-0">
                            {fav.category}
                          </span>
                          {isWalletLinkedCommand(fav.command) && (
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-orange-950/70 text-orange-300 border border-orange-700/60 shrink-0">
                              MetaMask
                            </span>
                          )}
                          {lineCount > 1 && (
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-950/70 text-indigo-300 border border-indigo-800/60 shrink-0">
                              {lineCount} lines
                            </span>
                          )}
                        </div>

                        <div className="flex items-center space-x-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy(fav.command)}
                            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition-colors cursor-pointer"
                            title="Copy command"
                          >
                            {copiedCmd === fav.command ? (
                              <CheckCircle size={12} className="text-emerald-400" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditFavoriteForm(fav)}
                            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition-colors cursor-pointer"
                            title="Edit saved favorite"
                          >
                            <Edit3 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setFavorites(removeFavoriteCommand(fav.id))}
                            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-rose-900/80 text-neutral-400 hover:text-rose-200 transition-colors cursor-pointer"
                            title="Remove from Favorites"
                          >
                            <Trash2 size={12} />
                          </button>
                          <button
                            type="button"
                            id={`favorite-run-btn-${fav.id}`}
                            onClick={() => handleRunFavorite(fav)}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center space-x-1 shadow-sm transition-colors cursor-pointer"
                            title="Execute immediately in terminal"
                          >
                            <Play size={11} className="fill-white" />
                            <span>Run</span>
                          </button>
                        </div>
                      </div>

                      <pre className="bg-black/60 border border-neutral-800/80 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-emerald-300 whitespace-pre-wrap break-all max-h-28 overflow-y-auto">
                        {fav.command}
                      </pre>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top Banner & Filter Controls */}
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-xl p-3.5 space-y-3 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center space-x-2">
              <Sparkles size={16} className="text-amber-400" />
              <h2 className="text-sm font-bold text-neutral-100 uppercase tracking-wide">
                Pre-Made Command Workflows
              </h2>
              <span className="text-[10px] bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded-full font-mono">
                {PREMADE_WORKFLOWS.length} Runbooks
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Multi-step objective runbooks for ethical hacking, modern ciphers, and blockchain networks.
            </p>
          </div>

          {/* Inline Search Input (synced with Dashboard top filter) */}
          {externalSearchQuery === undefined && (
            <div className="relative min-w-[200px] sm:w-64">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search workflows, tools, ciphers..."
                className="w-full bg-neutral-950 border border-neutral-800 text-neutral-200 text-xs rounded-lg pl-8 pr-3 py-1.5 focus:border-indigo-500 outline-none placeholder:text-neutral-600"
              />
            </div>
          )}
        </div>

        {/* Filter Chips & Quick Crypto Bundle Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-800/60">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-neutral-200 text-neutral-950 font-bold shadow'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-neutral-200'
              }`}
            >
              All Workflows ({PREMADE_WORKFLOWS.length})
            </button>
            <button
              onClick={() => setSelectedCategory('cryptocurrency')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
                selectedCategory === 'cryptocurrency' && searchQuery.trim().toLowerCase() !== 'seed'
                  ? 'bg-amber-600 text-white font-bold shadow shadow-amber-950/40'
                  : 'bg-neutral-950 border border-neutral-800 text-amber-400 hover:bg-amber-950/20'
              }`}
            >
              <Coins size={13} />
              <span>Cryptocurrency & EVM ({PREMADE_WORKFLOWS.filter(w => w.category === 'cryptocurrency').length})</span>
            </button>

            <button
              type="button"
              id="workflows-filter-seeds-btn"
              onClick={() => {
                const isSeedFiltered = searchQuery.trim().toLowerCase() === 'seed';
                setSelectedCategory(isSeedFiltered ? 'all' : 'cryptocurrency');
                setSearchQuery(isSeedFiltered ? '' : 'seed');
              }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
                searchQuery.trim().toLowerCase() === 'seed'
                  ? 'bg-emerald-600 text-white font-bold shadow'
                  : 'bg-neutral-950 border border-neutral-800 text-emerald-300 hover:bg-emerald-950/30'
              }`}
              title="Filter workflows for wallet seed phrases and BIP-39 / Electrum backups"
            >
              <KeyRound size={13} />
              <span>Seed Phrases</span>
            </button>

            <button
              onClick={() => {
                if (searchQuery.trim().toLowerCase() === 'seed') setSearchQuery('');
                setSelectedCategory('cryptography');
              }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
                selectedCategory === 'cryptography' && searchQuery.trim().toLowerCase() !== 'seed'
                  ? 'bg-indigo-600 text-white font-bold shadow shadow-indigo-950/40'
                  : 'bg-neutral-950 border border-neutral-800 text-indigo-400 hover:bg-indigo-950/20'
              }`}
            >
              <Key size={13} />
              <span>Cryptography & PKI ({PREMADE_WORKFLOWS.filter(w => w.category === 'cryptography').length})</span>
            </button>

            <button
              onClick={() => {
                if (searchQuery.trim().toLowerCase() === 'seed') setSearchQuery('');
                setSelectedCategory('hacking');
              }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all cursor-pointer ${
                selectedCategory === 'hacking' && searchQuery.trim().toLowerCase() !== 'seed'
                  ? 'bg-rose-600 text-white font-bold shadow shadow-rose-950/40'
                  : 'bg-neutral-950 border border-neutral-800 text-rose-400 hover:bg-rose-950/20'
              }`}
            >
              <ShieldAlert size={13} />
              <span>Hacking & Recon ({PREMADE_WORKFLOWS.filter(w => w.category === 'hacking').length})</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center p-0.5 bg-neutral-950 border border-neutral-800 rounded-lg">
              <button
                type="button"
                id="workflows-difficulty-all-btn"
                onClick={() => setDifficultyFilter('all')}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  difficultyFilter === 'all'
                    ? 'bg-neutral-800 text-neutral-100'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                All Levels
              </button>
              <button
                type="button"
                id="workflows-difficulty-advanced-btn"
                onClick={() => setDifficultyFilter('Advanced')}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  difficultyFilter === 'Advanced'
                    ? 'bg-indigo-600 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Advanced ({PREMADE_WORKFLOWS.filter(w => w.difficulty === 'Advanced').length})
              </button>
            </div>

            <button
              type="button"
              id="workflows-install-crypto-bundle-btn"
              onClick={() => {
                const cryptoPkgs = BUNDLE_ALIASES.crypto || ['foundry-cast', 'bitcoin-cli', 'electrum', 'openssl', 'gnupg', 'hashcat', 'john', 'python3', 'curl', 'jq'];
                onExecuteCommand('apk add crypto');
                setInstalledPackages(prev => Array.from(new Set([...prev, ...cryptoPkgs])));
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900 text-amber-200 border border-amber-700/60 text-[11px] font-mono font-bold flex items-center space-x-1.5 cursor-pointer transition-colors shrink-0"
              title={`Install all tools in the crypto bundle (${(BUNDLE_ALIASES.crypto || []).join(', ')})`}
            >
              <Download size={12} />
              <span>apk add crypto</span>
            </button>
          </div>
        </div>
      </div>

      {/* Workflows List */}
      <div className="space-y-4">
        {filteredWorkflows.length === 0 ? (
          <div className="p-8 text-center bg-neutral-900/30 border border-neutral-800 rounded-xl">
            <p className="text-sm text-neutral-400">No workflows found matching "{searchQuery}".</p>
            <button
              onClick={() => { setSearchQuery(''); setSelectedCategory('all'); setDifficultyFilter('all'); }}
              className="mt-2 text-xs text-indigo-400 hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filteredWorkflows.map(wf => {
            const meta = getCategoryMeta(wf.category);
            const Icon = meta.icon;
            const isExpanded = !!expandedWorkflows[wf.id];
            const missingPkgs = wf.requiredPackages.filter(p => !installedPackages.includes(p));
            const allDepsInstalled = missingPkgs.length === 0;
            const isRunning = runningPipelineId === wf.id;

            return (
              <div 
                key={wf.id}
                className="bg-neutral-900/40 border border-neutral-800 rounded-xl overflow-hidden shadow-md transition-all hover:border-neutral-700/80"
              >
                {/* Header Summary */}
                <div className="p-4 flex flex-col space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start space-x-3">
                      <div className={`p-2.5 rounded-xl border ${meta.bg} shrink-0 mt-0.5`}>
                        <Icon size={20} className={meta.color} />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-neutral-100">{wf.title}</h3>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeBg}`}>
                            {wf.badge}
                          </span>
                          <span className="text-[10px] bg-neutral-800 text-neutral-300 font-medium px-2 py-0.5 rounded">
                            {wf.difficulty}
                          </span>
                          <span className="text-[10px] text-neutral-400 flex items-center font-mono">
                            <Clock size={11} className="mr-1 text-neutral-500" />
                            {wf.duration}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                          {wf.tagline}
                        </p>
                      </div>
                    </div>

                    {/* Toggle and Fast Run */}
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        onClick={() => handleRunFullWorkflow(wf)}
                        disabled={isRunning}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all text-white shadow-sm ${
                          isRunning ? 'bg-neutral-700 cursor-wait' : meta.buttonBg
                        }`}
                        title="Executes all workflow steps in order into the terminal"
                      >
                        <Play size={12} className={isRunning ? 'animate-spin' : 'fill-white'} />
                        <span>{isRunning ? 'Running...' : 'Run Pipeline'}</span>
                      </button>

                      <button
                        onClick={() => toggleExpand(wf.id)}
                        className="p-1.5 rounded-lg bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 transition-colors"
                        title={isExpanded ? 'Collapse Steps' : 'Expand Steps'}
                      >
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Objective Callout Box */}
                  <div className="bg-neutral-950/60 border border-neutral-800/80 rounded-lg p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-neutral-300 text-[11px] block uppercase tracking-wider text-indigo-400">
                        Target Objective:
                      </span>
                      <p className="text-neutral-300 mt-0.5">{wf.objective}</p>
                    </div>

                    {/* Required Packages Status */}
                    <div className="flex items-center space-x-2 shrink-0 pt-2 sm:pt-0 sm:border-l sm:border-neutral-800 sm:pl-3">
                      <div className="text-[11px]">
                        <span className="text-neutral-500 block text-[9px] uppercase font-semibold">Dependencies</span>
                        <div className="flex items-center space-x-1 mt-0.5">
                          {wf.requiredPackages.map(pkg => {
                            const isInstalled = installedPackages.includes(pkg);
                            return (
                              <span 
                                key={pkg}
                                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                  isInstalled 
                                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/50' 
                                    : 'bg-amber-950/60 text-amber-300 border-amber-800/50'
                                }`}
                                title={isInstalled ? `${pkg} is installed` : `${pkg} missing`}
                              >
                                {pkg} {isInstalled ? '✓' : '✗'}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {!allDepsInstalled && (
                        <button
                          onClick={() => handleInstallMissing(wf.requiredPackages)}
                          className="px-2 py-1 rounded text-[10px] font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center space-x-1 ml-1"
                          title="Installs missing packages with apk add"
                        >
                          <Download size={10} />
                          <span>Install</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Step-by-Step Runbook */}
                {isExpanded && (
                  <div className="border-t border-neutral-800 bg-neutral-950/40 p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs text-neutral-400 border-b border-neutral-800/60 pb-2">
                      <span className="font-semibold uppercase tracking-wider text-[10px]">
                        Execution Runbook ({wf.steps.length} Steps)
                      </span>
                      <span className="text-[10px] text-neutral-500 font-mono">
                        Click '▶ Run' to execute individual step in terminal
                      </span>
                    </div>

                    <div className="space-y-3">
                      {wf.steps.map(step => {
                        return (
                          <div 
                            key={step.stepNumber}
                            className="bg-neutral-900/60 border border-neutral-800/80 rounded-xl p-3 flex flex-col space-y-2 hover:border-neutral-700 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center space-x-2">
                                <span className="w-5 h-5 rounded-full bg-neutral-800 text-neutral-300 flex items-center justify-center text-[10px] font-bold font-mono shrink-0">
                                  {step.stepNumber}
                                </span>
                                <h4 className="text-xs font-semibold text-neutral-200">
                                  {step.title}
                                </h4>
                                {isWalletLinkedCommand(step.command) && (
                                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-orange-950/70 text-orange-300 border border-orange-700/50 shrink-0">
                                    MetaMask
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center space-x-1.5 shrink-0">
                                <button
                                  onClick={() => handleCopy(step.command)}
                                  className="p-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer"
                                  title="Copy command"
                                >
                                  {copiedCmd === step.command ? (
                                    <CheckCircle size={12} className="text-emerald-400" />
                                  ) : (
                                    <Copy size={12} />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleStepFavorite(step.title, step.command, wf.category)
                                  }
                                  className={`p-1 rounded transition-colors cursor-pointer ${
                                    isCommandFavorited(favorites, step.command)
                                      ? 'bg-amber-950/80 text-amber-300 border border-amber-600/60'
                                      : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-amber-300'
                                  }`}
                                  title={
                                    isCommandFavorited(favorites, step.command)
                                      ? 'Remove from Favorites'
                                      : 'Save step command to Favorites'
                                  }
                                >
                                  <Star
                                    size={12}
                                    className={
                                      isCommandFavorited(favorites, step.command)
                                        ? 'fill-amber-400 text-amber-400'
                                        : ''
                                    }
                                  />
                                </button>

                                <button
                                  onClick={() => handleRunWorkflowStep(step.command)}
                                  className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-semibold flex items-center space-x-1 transition-colors shadow-sm cursor-pointer"
                                  title="Validate wallet addresses (if any) and execute in active shell"
                                >
                                  <Play size={10} className="fill-white" />
                                  <span>Run Step</span>
                                </button>
                              </div>
                            </div>

                            {/* Command Snippet */}
                            <div className="bg-neutral-950 border border-neutral-800/80 rounded-lg p-2 font-mono text-[11px] text-emerald-400 flex items-center justify-between overflow-x-auto">
                              <div className="flex items-center space-x-2">
                                <span className="text-neutral-500 select-none">$</span>
                                <span className="break-all">{step.command}</span>
                              </div>
                            </div>

                            {/* Educational Explanation */}
                            <p className="text-[11px] text-neutral-400 leading-relaxed pl-1">
                              💡 <span className="text-neutral-300 font-medium">{step.explanation}</span>
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
