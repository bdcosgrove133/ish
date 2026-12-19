import React, { useState } from 'react';
import {
  ConnectedWalletState,
  DiscoveredWalletProvider,
  EVM_SUPPORTED_CHAINS,
  SavedWalletTarget,
  formatWalletError,
  getEvmChainMeta,
  isMetaMaskProvider,
  normalizeChainIdHex,
  normalizeWalletAddressInput,
  removeSavedWalletTarget,
  saveWalletTarget,
  shortenWalletAddress
} from '../../utils/walletConnector';
import { SavedLocalSignerData } from '../../utils/localWalletProvider';
import { validateWalletAddress } from '../../utils/walletValidator';
import { copyDataToClipboard, readDataFromClipboard } from '../../utils/clipboard';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Copy,
  KeyRound,
  LogOut,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal as TermIcon,
  Trash2,
  Wallet
} from 'lucide-react';

interface ConnectTabProps {
  discoveredProviders: DiscoveredWalletProvider[];
  discovering: boolean;
  onRefreshDiscovery: () => void;
  connectedWallet: ConnectedWalletState | null;
  connectingProviderId: string | null;
  walletError: string | null;
  onConnectProvider: (provider: DiscoveredWalletProvider) => void;
  onConnectMetaMaskSdk?: (forceRequest?: boolean) => Promise<void> | void;
  onConnectWatchOnly: (address: string, labelOverride?: string) => void;
  onDisconnect: () => void;
  onRefreshBalance: () => void;
  onSwitchEvmChain: (chainId: string) => void;
  onSelectAccount?: (account: string) => void;
  onRequestMetaMaskAccounts?: () => Promise<void>;
  localSignerData: SavedLocalSignerData | null;
  onCreateInAppWallet?: (label?: string) => Promise<void>;
  onImportInAppWallet?: (input: string, label?: string) => Promise<void>;
  onClearSavedLocalSigner?: () => void;
  onSignChallenge: (message: string) => Promise<void>;
  signing: boolean;
  onLogWalletToTerminal: () => void;
  onUseInWorkflows: (address: string) => void;
  onOpenTransferTab: () => void;
  savedTargets: SavedWalletTarget[];
  setSavedTargets: React.Dispatch<React.SetStateAction<SavedWalletTarget[]>>;
  qrPanel: React.ReactNode;
}

export default function ConnectTab({
  discoveredProviders,
  discovering,
  onRefreshDiscovery,
  connectedWallet,
  connectingProviderId,
  walletError,
  onConnectProvider,
  onConnectMetaMaskSdk,
  onConnectWatchOnly,
  onDisconnect,
  onRefreshBalance,
  onSwitchEvmChain,
  onSelectAccount,
  onRequestMetaMaskAccounts,
  localSignerData,
  onCreateInAppWallet,
  onImportInAppWallet,
  onClearSavedLocalSigner,
  onSignChallenge,
  signing,
  onLogWalletToTerminal,
  onUseInWorkflows,
  onOpenTransferTab,
  savedTargets,
  setSavedTargets,
  qrPanel
}: ConnectTabProps) {
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedSig, setCopiedSig] = useState(false);
  const [showSignTools, setShowSignTools] = useState(false);
  const [signMessage, setSignMessage] = useState('Verify ownership of my wallet in iSH Web Terminal.');

  // Disconnected panel state
  const [showImportInApp, setShowImportInApp] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [busyInApp, setBusyInApp] = useState(false);
  const [watchInput, setWatchInput] = useState('');

  const evmProviders = discoveredProviders.filter((p) => p.ecosystem === 'evm');
  const metaMaskProvider = evmProviders.find((p) => isMetaMaskProvider(p));
  const otherProviders = discoveredProviders.filter((p) => p.id !== metaMaskProvider?.id);
  const isConnectingSdk = connectingProviderId === 'metamask:connect-sdk';
  const activeChainId = normalizeChainIdHex(connectedWallet?.chainId);

  const showNotice = (text: string, isError = false) => {
    setNotice({ text, isError });
  };

  const handleCopyAddress = async () => {
    if (!connectedWallet) return;
    await copyDataToClipboard(connectedWallet.address, 'Wallet address');
    setCopiedAddr(true);
    window.setTimeout(() => setCopiedAddr(false), 1800);
  };

  const handleWatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeWalletAddressInput(watchInput);
    if (!clean) return;
    const check = validateWalletAddress(clean);
    if (!check.valid) {
      showNotice(check.reason || 'Enter a valid EVM (0x...), Bitcoin, or Solana address.', true);
      return;
    }
    const label = check.network === 'ethereum' ? 'Watch Wallet' : `${check.networkLabel} Watch`;
    const saved = saveWalletTarget({
      label,
      address: clean,
      isMetaMask: check.network === 'ethereum'
    });
    setSavedTargets(saved.targets);
    setWatchInput('');
    setNotice(null);
    onConnectWatchOnly(clean, label);
  };

  const handleCreateInApp = async () => {
    if (!onCreateInAppWallet) return;
    setBusyInApp(true);
    setNotice(null);
    try {
      await onCreateInAppWallet('In-App Wallet');
    } catch (err) {
      showNotice(formatWalletError(err, 'Failed to create wallet.'), true);
    } finally {
      setBusyInApp(false);
    }
  };

  const handleImportInApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onImportInAppWallet || !importInput.trim()) return;
    setBusyInApp(true);
    setNotice(null);
    try {
      await onImportInAppWallet(importInput.trim(), 'Imported Wallet');
      setImportInput('');
      setShowImportInApp(false);
    } catch (err) {
      showNotice(formatWalletError(err, 'Invalid private key or recovery phrase.'), true);
    } finally {
      setBusyInApp(false);
    }
  };

  const fundedOtherChains =
    connectedWallet?.ecosystem === 'evm' && connectedWallet.chainBalances
      ? connectedWallet.chainBalances.filter((b) => {
          try {
            return normalizeChainIdHex(b.chainId) !== activeChainId && BigInt(b.balanceWeiStr) > 0n;
          } catch {
            return false;
          }
        })
      : [];

  return (
    <div className="space-y-5">
      {(walletError || notice) && (
        <div
          id="connect-wallet-error-banner"
          className={`rounded-lg px-3 py-2 text-xs border flex items-start gap-2 ${
            walletError || notice?.isError
              ? 'bg-rose-950/50 border-rose-800/60 text-rose-200'
              : 'bg-emerald-950/50 border-emerald-800/60 text-emerald-200'
          }`}
        >
          {(walletError || notice?.isError) && (
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-rose-400" />
          )}
          <span className="flex-1 break-words">{walletError || notice?.text}</span>
        </div>
      )}

      {connectedWallet ? (
        /* CONNECTED STATE — One clean summary card */
        <div className="space-y-4">
          <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-neutral-100 truncate">
                  {connectedWallet.providerName}
                </div>
                <div className="text-[11px] text-neutral-400">
                  {connectedWallet.isWatchOnly ? 'Watch-Only (read only)' : 'Connected · Live signing enabled'}
                  {' · '}
                  {connectedWallet.chainLabel}
                </div>
              </div>
              <button
                type="button"
                id="wallet-disconnect-btn"
                onClick={onDisconnect}
                className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-rose-950/60 text-neutral-300 hover:text-rose-200 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogOut size={12} />
                <span>Disconnect</span>
              </button>
            </div>

            {/* Balance + Primary Actions */}
            <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
              <div>
                <div className="text-[11px] text-neutral-400">Balance</div>
                <div
                  id="connected-wallet-balance"
                  className="text-2xl font-bold font-mono tabular-nums text-neutral-100 mt-0.5"
                >
                  {connectedWallet.balanceLoading
                    ? 'Loading…'
                    : connectedWallet.balanceFormatted !== null
                    ? `${connectedWallet.balanceFormatted} ${connectedWallet.nativeSymbol}`
                    : 'Unavailable'}
                </div>
                {connectedWallet.balanceError && (
                  <div className="text-[11px] text-amber-300 mt-0.5">{connectedWallet.balanceError}</div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  id="wallet-refresh-balance-btn"
                  onClick={onRefreshBalance}
                  disabled={connectedWallet.balanceLoading}
                  className="px-3 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 text-neutral-200 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw size={12} className={connectedWallet.balanceLoading ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  id="wallet-open-transfer-btn"
                  onClick={onOpenTransferTab}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Send size={13} />
                  <span>Transfer Funds</span>
                </button>
              </div>
            </div>

            {/* Address Row */}
            <div className="flex items-center justify-between gap-2 pt-3 border-t border-neutral-800/80">
              <div
                id="connected-wallet-address"
                className="font-mono text-xs text-neutral-200 truncate"
                title={connectedWallet.address}
              >
                {connectedWallet.address}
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
                    showNotice(`Saved ${shortenWalletAddress(connectedWallet.address)}`);
                  }}
                  className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                  title="Save to address book"
                >
                  <BookmarkPlus size={13} />
                </button>
                <button
                  type="button"
                  id="wallet-copy-address-btn"
                  onClick={() => void handleCopyAddress()}
                  className="px-2.5 py-1 rounded-md bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  {copiedAddr ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  <span>{copiedAddr ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Network Switcher (EVM only) */}
            {connectedWallet.ecosystem === 'evm' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-800/80">
                <label htmlFor="wallet-network-select" className="text-xs text-neutral-400">
                  Network
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    id="wallet-network-select"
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
                  {connectedWallet.isWatchOnly && onConnectMetaMaskSdk && (
                    <button
                      type="button"
                      id="metamask-connect-sdk-btn"
                      onClick={() => void onConnectMetaMaskSdk(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-emerald-300 border border-emerald-700/50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <QrCode size={12} />
                      <span>Upgrade to Live MetaMask</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Other funded networks hint */}
            {fundedOtherChains.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 text-[11px]">
                <span className="text-neutral-400">Funds also on:</span>
                {fundedOtherChains.map((b) => {
                  const meta = getEvmChainMeta(b.chainId);
                  return (
                    <button
                      key={b.chainId}
                      type="button"
                      onClick={() => onSwitchEvmChain(b.chainId)}
                      className="px-2 py-0.5 rounded-md bg-neutral-900 hover:bg-neutral-800 text-emerald-300 border border-neutral-800 font-mono cursor-pointer"
                    >
                      {meta.name}: {b.balanceFormatted} {meta.symbol}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Account picker when multiple accounts exist */}
            {connectedWallet.accounts && connectedWallet.accounts.length > 1 && onSelectAccount && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-neutral-800/80">
                <span className="text-[11px] text-neutral-400 mr-1">Account:</span>
                {connectedWallet.accounts.map((acct, idx) => {
                  const active = acct.toLowerCase() === connectedWallet.address.toLowerCase();
                  return (
                    <button
                      key={acct}
                      type="button"
                      onClick={() => onSelectAccount(acct)}
                      className={`px-2 py-1 rounded-md text-[11px] font-mono border cursor-pointer ${
                        active
                          ? 'bg-emerald-950/60 text-emerald-200 border-emerald-600/60'
                          : 'bg-neutral-900 text-neutral-400 hover:text-white border-neutral-800'
                      }`}
                    >
                      #{idx + 1} {shortenWalletAddress(acct, 4, 4)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {qrPanel}

          {/* Collapsible Extra Tools */}
          <div className="border-t border-neutral-800/80 pt-3">
            <button
              type="button"
              onClick={() => setShowSignTools((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs font-medium text-neutral-400 hover:text-neutral-200 cursor-pointer py-1"
            >
              <span>Signing &amp; Terminal Tools</span>
              {showSignTools ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showSignTools && (
              <div className="pt-3 space-y-3">
                {!connectedWallet.isWatchOnly && (
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="wallet-sign-message-input"
                        type="text"
                        value={signMessage}
                        onChange={(e) => setSignMessage(e.target.value)}
                        placeholder="Message to sign"
                        className="flex-1 bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-1.5 text-xs text-neutral-100 outline-none"
                      />
                      <button
                        type="button"
                        id="wallet-sign-message-btn"
                        disabled={signing || !signMessage.trim()}
                        onClick={() => void onSignChallenge(signMessage)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck size={13} />
                        <span>{signing ? 'Signing…' : 'Sign Message'}</span>
                      </button>
                    </div>
                    {connectedWallet.lastSignature && (
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-400 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-1.5">
                        <span className="truncate">{connectedWallet.lastSignature.signature}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await copyDataToClipboard(
                              connectedWallet.lastSignature!.signature,
                              'Signature'
                            );
                            setCopiedSig(true);
                            window.setTimeout(() => setCopiedSig(false), 1800);
                          }}
                          className="text-neutral-300 hover:text-white shrink-0 cursor-pointer"
                        >
                          {copiedSig ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="wallet-log-terminal-btn"
                    onClick={onLogWalletToTerminal}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <TermIcon size={12} />
                    <span>Log to Terminal</span>
                  </button>
                  <button
                    type="button"
                    id="wallet-use-in-workflows-btn"
                    onClick={() => onUseInWorkflows(connectedWallet.address)}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-medium cursor-pointer"
                  >
                    Use in Workflows
                  </button>
                  {onRequestMetaMaskAccounts &&
                    !connectedWallet.isWatchOnly &&
                    connectedWallet.providerId !== 'local:in-app-signer' &&
                    connectedWallet.providerId !== 'metamask:connect-sdk' && (
                      <button
                        type="button"
                        id="wallet-select-accounts-btn"
                        onClick={() => void onRequestMetaMaskAccounts()}
                        className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-medium cursor-pointer"
                      >
                        Switch Account
                      </button>
                    )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* DISCONNECTED STATE — Clean 3-option picker */
        <div className="space-y-5">
          {/* Option 1: MetaMask */}
          <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-neutral-100">MetaMask</h3>
                <p className="text-xs text-neutral-400">
                  Connect your browser extension or pair MetaMask Mobile by QR code.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {metaMaskProvider && (
                  <button
                    type="button"
                    id="metamask-quick-connect-btn"
                    disabled={Boolean(connectingProviderId)}
                    onClick={() => onConnectProvider(metaMaskProvider)}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Wallet size={13} />
                    <span>
                      {connectingProviderId === metaMaskProvider.id ? 'Connecting…' : 'Connect Extension'}
                    </span>
                  </button>
                )}
                {onConnectMetaMaskSdk && (
                  <button
                    type="button"
                    id="metamask-connect-sdk-btn"
                    disabled={Boolean(connectingProviderId)}
                    onClick={() => void onConnectMetaMaskSdk(false)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      metaMaskProvider
                        ? 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    <QrCode size={13} />
                    <span>{isConnectingSdk ? 'Pairing…' : 'Pair via QR Code'}</span>
                  </button>
                )}
              </div>
            </div>
            {qrPanel}
          </div>

          {/* Option 2: In-App Local Wallet */}
          <div className="space-y-2.5 px-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-neutral-200">In-App Wallet</h3>
                <p className="text-[11px] text-neutral-500">
                  Create or import a local EVM wallet saved in this browser.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {localSignerData && onImportInAppWallet && (
                  <button
                    type="button"
                    id="inapp-connect-saved-btn"
                    disabled={busyInApp}
                    onClick={() => void onImportInAppWallet(localSignerData.privateKey, localSignerData.label)}
                    className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-emerald-300 border border-neutral-700 text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    Open Saved ({shortenWalletAddress(localSignerData.address, 4, 4)})
                  </button>
                )}
                {onCreateInAppWallet && (
                  <button
                    type="button"
                    id="inapp-create-wallet-btn"
                    disabled={busyInApp}
                    onClick={() => void handleCreateInApp()}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    {busyInApp ? 'Creating…' : 'Create New'}
                  </button>
                )}
                {onImportInAppWallet && (
                  <button
                    type="button"
                    id="inapp-toggle-import-btn"
                    onClick={() => setShowImportInApp((prev) => !prev)}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound size={12} />
                    <span>{showImportInApp ? 'Cancel' : 'Import Key'}</span>
                  </button>
                )}
                {localSignerData && onClearSavedLocalSigner && (
                  <button
                    type="button"
                    onClick={onClearSavedLocalSigner}
                    className="p-1.5 text-neutral-500 hover:text-rose-300 cursor-pointer"
                    title="Remove saved in-app wallet"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>

            {showImportInApp && (
              <form onSubmit={(e) => void handleImportInApp(e)} className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="password"
                  value={importInput}
                  onChange={(e) => setImportInput(e.target.value)}
                  placeholder="Private key (0x...) or 12/24-word recovery phrase"
                  spellCheck={false}
                  className="flex-1 bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                />
                <button
                  type="submit"
                  disabled={busyInApp || !importInput.trim()}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {busyInApp ? 'Importing…' : 'Import'}
                </button>
              </form>
            )}
          </div>

          {/* Option 3: Watch-Only Address */}
          <form onSubmit={handleWatchSubmit} className="space-y-2 pt-4 border-t border-neutral-800/80 px-1">
            <label htmlFor="wallet-watch-address-input" className="text-xs font-semibold text-neutral-200 block">
              Watch-Only Address
            </label>
            <div className="flex gap-2">
              <div className="flex-1 flex">
                <input
                  id="wallet-watch-address-input"
                  type="text"
                  value={watchInput}
                  onChange={(e) => setWatchInput(e.target.value)}
                  placeholder="Paste any 0x..., Bitcoin, or Solana address"
                  spellCheck={false}
                  className="flex-1 min-w-0 bg-neutral-950 border border-neutral-800 focus:border-emerald-500 rounded-l-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                />
                <button
                  type="button"
                  id="wallet-watch-paste-btn"
                  onClick={async () => {
                    const res = await readDataFromClipboard();
                    if (res.text?.trim()) setWatchInput(res.text.trim());
                  }}
                  className="px-2.5 py-2 rounded-r-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-l-0 border-neutral-800 text-xs cursor-pointer"
                  title="Paste address"
                >
                  <Clipboard size={13} />
                </button>
              </div>
              <button
                type="submit"
                id="wallet-watch-connect-btn"
                disabled={!watchInput.trim()}
                className="px-3.5 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Track
              </button>
            </div>
          </form>

          {/* Other detected extensions & saved addresses */}
          {(otherProviders.length > 0 || savedTargets.length > 0) && (
            <div className="space-y-3 pt-4 border-t border-neutral-800/80 px-1">
              {otherProviders.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-neutral-400">
                      Other Detected Extensions
                    </span>
                    <button
                      type="button"
                      id="wallet-rescan-providers-btn"
                      onClick={onRefreshDiscovery}
                      disabled={discovering}
                      className="text-[11px] text-neutral-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw size={11} className={discovering ? 'animate-spin' : ''} />
                      <span>Rescan</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {otherProviders.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        disabled={Boolean(connectingProviderId)}
                        onClick={() => onConnectProvider(p)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-xs font-medium cursor-pointer"
                      >
                        {connectingProviderId === p.id ? 'Connecting…' : p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {savedTargets.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-neutral-400">Saved Addresses</div>
                  <div className="divide-y divide-neutral-800/60">
                    {savedTargets.map((t) => (
                      <div key={t.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onConnectWatchOnly(t.address, t.label)}
                          className="min-w-0 text-left hover:text-white text-neutral-300 cursor-pointer flex items-center gap-2"
                        >
                          <span className="font-medium truncate">{t.label}</span>
                          <span className="font-mono text-[11px] text-neutral-500">
                            {shortenWalletAddress(t.address, 5, 4)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSavedTargets(removeSavedWalletTarget(t.id))}
                          className="p-1 text-neutral-500 hover:text-rose-300 cursor-pointer shrink-0"
                          title="Remove saved address"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {otherProviders.length === 0 && (
            <div className="flex items-center justify-between pt-2 text-[11px] text-neutral-500 px-1">
              <span>Installed a browser wallet? Rescan to detect it.</span>
              <button
                type="button"
                id="wallet-rescan-providers-btn"
                onClick={onRefreshDiscovery}
                disabled={discovering}
                className="text-neutral-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={11} className={discovering ? 'animate-spin' : ''} />
                <span>Rescan</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
