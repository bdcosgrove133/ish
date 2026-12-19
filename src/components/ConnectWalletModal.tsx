import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { VFileSystem } from '../types';
import {
  ConnectedWalletState,
  DiscoveredWalletProvider,
  Erc20TokenBalanceInfo,
  EvmSweepEstimate,
  SavedWalletTarget,
  loadSavedWalletTargets
} from '../utils/walletConnector';
import { SavedLocalSignerData, loadSavedLocalSigner } from '../utils/localWalletProvider';
import { SavedSeedEntry, loadSavedSeedEntries } from '../utils/seedVault';
import { copyDataToClipboard } from '../utils/clipboard';
import ConnectTab from './wallet/ConnectTab';
import TransferTab from './wallet/TransferTab';
import SeedVaultTab from './wallet/SeedVaultTab';
import { Check, Copy, KeyRound, RefreshCw, Send, Smartphone, Wallet, X } from 'lucide-react';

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
  mmSdkQrUri?: string | null;
  walletError: string | null;
  onConnectProvider: (provider: DiscoveredWalletProvider) => void;
  onConnectMetaMaskSdk?: (forceRequest?: boolean) => Promise<void> | void;
  onCancelMetaMaskSdk?: () => void;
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
  onCreateInAppWallet?: (label?: string) => Promise<void>;
  onImportInAppWallet?: (input: string, label?: string) => Promise<void>;
  onBroadcastNativeWithKey?: (params: {
    privateKey: string;
    to: string;
    amountStr?: string;
    useMaxSweep?: boolean;
  }) => Promise<{
    txHash: string;
    explorerTxUrl: string;
    amountFormatted: string;
    symbol: string;
  }>;
  onBroadcastTokenWithKey?: (params: {
    privateKey: string;
    to: string;
    tokenAddress: string;
    amountRaw: bigint;
    symbol: string;
    amountFormatted: string;
  }) => Promise<{ txHash: string; explorerTxUrl: string }>;
  onClearSavedLocalSigner?: () => void;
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
  mmSdkQrUri,
  walletError,
  onConnectProvider,
  onConnectMetaMaskSdk,
  onCancelMetaMaskSdk,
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
  onCreateInAppWallet,
  onImportInAppWallet,
  onClearSavedLocalSigner,
  onSignChallenge,
  signing,
  onLogWalletToTerminal,
  onUseInWorkflows,
  fs,
  setFs,
  onOpenVfsFile
}: ConnectWalletModalProps) {
  const [modalTab, setModalTab] = useState<'connect' | 'transfer' | 'seeds'>(initialTab);
  const [savedTargets, setSavedTargets] = useState<SavedWalletTarget[]>(() => loadSavedWalletTargets());
  const [seedEntries, setSeedEntries] = useState<SavedSeedEntry[]>(() => loadSavedSeedEntries());
  const [seedScanNonce, setSeedScanNonce] = useState(0);
  const [localSignerData, setLocalSignerData] = useState<SavedLocalSignerData | null>(() =>
    loadSavedLocalSigner()
  );
  const [copiedUri, setCopiedUri] = useState(false);

  const isConnectingSdk = connectingProviderId === 'metamask:connect-sdk';

  useEffect(() => {
    const onSignerUpdate = (e: Event) => {
      const detail = (e as CustomEvent<SavedLocalSignerData | null>).detail;
      setLocalSignerData(detail ?? null);
    };
    window.addEventListener('ish:local-signer-updated', onSignerUpdate);
    return () => window.removeEventListener('ish:local-signer-updated', onSignerUpdate);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setModalTab(initialTab);
    setSavedTargets(loadSavedWalletTargets());
    setSeedEntries(loadSavedSeedEntries());
    setLocalSignerData(loadSavedLocalSigner());
    setSeedScanNonce((n) => n + 1);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const qrPanel = isConnectingSdk ? (
    mmSdkQrUri ? (
      <div
        id="metamask-qr-pairing-box"
        className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 flex flex-col sm:flex-row items-center gap-4"
      >
        <div className="p-2 rounded-lg bg-white shrink-0">
          <QRCodeSVG value={mmSdkQrUri} size={140} bgColor="#ffffff" fgColor="#09090b" includeMargin={false} />
        </div>
        <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
          <div className="text-xs font-semibold text-neutral-100">Scan with MetaMask Mobile</div>
          <p className="text-[11px] text-neutral-400">
            Open MetaMask on your phone, scan this QR code, and approve the connection.
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
            <a
              href={mmSdkQrUri}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1.5"
            >
              <Smartphone size={12} />
              <span>Open App</span>
            </a>
            <button
              type="button"
              onClick={async () => {
                await copyDataToClipboard(mmSdkQrUri, 'MetaMask pairing link');
                setCopiedUri(true);
                window.setTimeout(() => setCopiedUri(false), 1800);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedUri ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
              <span>{copiedUri ? 'Copied' : 'Copy Link'}</span>
            </button>
            {onCancelMetaMaskSdk && (
              <button
                type="button"
                onClick={onCancelMetaMaskSdk}
                className="px-2.5 py-1.5 rounded-lg text-neutral-400 hover:text-rose-200 text-[11px] font-medium cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    ) : (
      <div
        id="metamask-qr-pairing-box"
        className="rounded-lg bg-neutral-950 border border-neutral-800 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-neutral-300"
      >
        <div className="flex items-center gap-2">
          <RefreshCw size={13} className="animate-spin text-emerald-400 shrink-0" />
          <span>Starting MetaMask pairing session…</span>
        </div>
        {onCancelMetaMaskSdk && (
          <button
            type="button"
            onClick={onCancelMetaMaskSdk}
            className="text-xs text-neutral-400 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>
    )
  ) : null;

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
        className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-xl w-full max-h-[88vh] max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Clean Header */}
        <div className="shrink-0 relative z-20 px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between gap-3 bg-neutral-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 id="connect-wallet-modal-title" className="text-sm font-bold text-neutral-100 truncate">
              Wallet
            </h2>
            <span className="text-xs text-neutral-500 truncate">
              {modalTab === 'seeds'
                ? 'Seed Vault'
                : modalTab === 'transfer'
                ? 'Transfer Funds'
                : connectedWallet
                ? connectedWallet.chainLabel
                : 'Connect'}
            </span>
          </div>
          <button
            type="button"
            id="connect-wallet-close-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0 touch-manipulation"
            aria-label="Close wallet dialog"
          >
            <X size={16} />
          </button>
        </div>

        {/* Clean Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Wallet sections"
          className="shrink-0 relative z-20 px-5 py-2.5 border-b border-neutral-800/80 flex items-center gap-1.5 overflow-x-auto bg-neutral-900"
        >
          {[
            { id: 'connect' as const, domId: 'wallet-modal-tab-connect', label: 'Wallet', Icon: Wallet },
            { id: 'transfer' as const, domId: 'wallet-modal-tab-transfer', label: 'Transfer', Icon: Send },
            {
              id: 'seeds' as const,
              domId: 'wallet-modal-tab-seeds',
              label: seedEntries.length > 0 ? `Seed Vault (${seedEntries.length})` : 'Seed Vault',
              Icon: KeyRound
            }
          ].map(({ id, domId, label, Icon }) => {
            const isActive = modalTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                id={domId}
                onClick={() => setModalTab(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation transition-colors ${
                  isActive
                    ? 'bg-neutral-100 text-neutral-950'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800/70'
                }`}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 p-5 overflow-y-auto overscroll-contain">
          {modalTab === 'connect' ? (
            <ConnectTab
              discoveredProviders={discoveredProviders}
              discovering={discovering}
              onRefreshDiscovery={onRefreshDiscovery}
              connectedWallet={connectedWallet}
              connectingProviderId={connectingProviderId}
              walletError={walletError}
              onConnectProvider={onConnectProvider}
              onConnectMetaMaskSdk={onConnectMetaMaskSdk}
              onConnectWatchOnly={onConnectWatchOnly}
              onDisconnect={onDisconnect}
              onRefreshBalance={onRefreshBalance}
              onSwitchEvmChain={onSwitchEvmChain}
              onSelectAccount={onSelectAccount}
              onRequestMetaMaskAccounts={onRequestMetaMaskAccounts}
              localSignerData={localSignerData}
              onCreateInAppWallet={onCreateInAppWallet}
              onImportInAppWallet={onImportInAppWallet}
              onClearSavedLocalSigner={onClearSavedLocalSigner}
              onSignChallenge={onSignChallenge}
              signing={signing}
              onLogWalletToTerminal={onLogWalletToTerminal}
              onUseInWorkflows={onUseInWorkflows}
              onOpenTransferTab={() => setModalTab('transfer')}
              savedTargets={savedTargets}
              setSavedTargets={setSavedTargets}
              qrPanel={qrPanel}
            />
          ) : modalTab === 'transfer' ? (
            <TransferTab
              isOpen={isOpen}
              initialDestAddress={initialDestAddress}
              connectedWallet={connectedWallet}
              connectingProviderId={connectingProviderId}
              onConnectMetaMaskSdk={onConnectMetaMaskSdk}
              onConnectWatchOnly={onConnectWatchOnly}
              onImportInAppWallet={onImportInAppWallet}
              onSwitchEvmChain={onSwitchEvmChain}
              onRefreshBalance={onRefreshBalance}
              onOpenConnectTab={() => setModalTab('connect')}
              onEstimateSweep={onEstimateSweep}
              onSendNativeTransfer={onSendNativeTransfer}
              onFetchTokenInfo={onFetchTokenInfo}
              onScanChainTokens={onScanChainTokens}
              onSendTokenTransfer={onSendTokenTransfer}
              savedTargets={savedTargets}
              setSavedTargets={setSavedTargets}
              qrPanel={qrPanel}
            />
          ) : (
            <SeedVaultTab
              seedEntries={seedEntries}
              setSeedEntries={setSeedEntries}
              seedScanNonce={seedScanNonce}
              onRescan={() => setSeedScanNonce((n) => n + 1)}
              fs={fs}
              setFs={setFs}
              onOpenVfsFile={onOpenVfsFile}
            />
          )}
        </div>
      </div>
    </div>
  );
}
