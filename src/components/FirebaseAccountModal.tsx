import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Cloud,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
  Bookmark,
  Trash2,
  X,
  Plus,
  Search,
  Wallet,
  ExternalLink,
  Copy,
  Check
} from 'lucide-react';
import type { User } from '../firebase';
import type { WatchlistAddress } from '../utils/firebaseSync';
import { validateWalletAddress } from '../utils/walletValidator';
import { isEmbeddedIframe, normalizeWalletAddressInput } from '../utils/walletConnector';
import { copyDataToClipboard } from '../utils/clipboard';

interface FirebaseAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  signingIn?: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  cloudError: string | null;
  counts: {
    favorites: number;
    seeds: number;
    files: number;
    watchlist: number;
  };
  watchlist: WatchlistAddress[];
  activeWalletAddress?: string;
  onSignInGoogle: () => Promise<void>;
  onSignInGoogleRedirect?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onPullCloud: () => Promise<void>;
  onAddWatchlist: (input: { address: string; label: string; network: string }) => Promise<void>;
  onRemoveWatchlist: (watchId: string) => Promise<void>;
  onRunCommand: (cmd: string) => void;
}

export default function FirebaseAccountModal({
  isOpen,
  onClose,
  user,
  authReady,
  signingIn = false,
  syncing,
  lastSyncedAt,
  cloudError,
  counts,
  watchlist,
  activeWalletAddress,
  onSignInGoogle,
  onSignInGoogleRedirect,
  onSignOut,
  onSyncNow,
  onPullCloud,
  onAddWatchlist,
  onRemoveWatchlist,
  onRunCommand
}: FirebaseAccountModalProps) {
  const [newAddress, setNewAddress] = useState(activeWalletAddress || '');
  const [newLabel, setNewLabel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingWatch, setSavingWatch] = useState(false);
  const [copiedSignUrl, setCopiedSignUrl] = useState(false);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (justOpened) {
      setFormError(null);
      if (activeWalletAddress && !newAddress.trim()) {
        setNewAddress(activeWalletAddress);
      }
    }
  }, [isOpen, activeWalletAddress, newAddress]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSaveBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = normalizeWalletAddressInput(newAddress);
    const validation = validateWalletAddress(trimmed);
    if (!validation.valid) {
      setFormError(validation.reason || 'Enter a valid EVM (0x...), Bitcoin, or Solana address.');
      return;
    }
    setSavingWatch(true);
    try {
      await onAddWatchlist({
        address: validation.address,
        network: validation.networkLabel,
        label: newLabel.trim() || `${validation.networkLabel} Wallet`
      });
      setNewAddress('');
      setNewLabel('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to bookmark address.');
    } finally {
      setSavingWatch(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.96, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-neutral-900 border border-neutral-700 rounded-2xl p-5 sm:p-6 max-w-xl w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl"
          id="firebase-account-modal"
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-xl bg-indigo-950/80 border border-indigo-700/60 text-indigo-300">
                <Cloud size={18} />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-neutral-100">
                  Cloud Sync & Account
                </h2>
                <p className="text-[11px] text-neutral-400">
                  Sync workspace preferences, favorites, seed vault & wallet watchlist across devices
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-neutral-800 cursor-pointer"
              aria-label="Close account modal"
            >
              <X size={18} />
            </button>
          </div>

          {cloudError && (
            <div className="bg-rose-950/70 border border-rose-700/60 rounded-xl p-3 text-xs text-rose-200 break-words">
              {cloudError}
            </div>
          )}

          {!authReady ? (
            <div className="py-8 flex items-center justify-center space-x-2 text-xs text-neutral-400">
              <RefreshCw size={15} className="animate-spin text-indigo-400" />
              <span>Checking account session...</span>
            </div>
          ) : !user ? (
            <div className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-5 text-center space-y-4">
              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-neutral-100">Sign in to enable Cloud Sync</h3>
                <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
                  Back up your saved terminal commands, dotfiles (`~/.ish_snippets`, `~/.zshrc`), encrypted seed vault, and bookmarked crypto addresses privately to your account.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  id="firebase-google-signin-btn"
                  onClick={onSignInGoogle}
                  disabled={signingIn}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold flex items-center space-x-2 shadow-lg shadow-indigo-950/50 cursor-pointer transition-colors"
                >
                  {signingIn ? <RefreshCw size={15} className="animate-spin" /> : <LogIn size={15} />}
                  <span>{signingIn ? 'Waiting for Google popup…' : 'Sign in with Google'}</span>
                </button>
                {onSignInGoogleRedirect && (!isEmbeddedIframe() || Boolean(cloudError)) && (
                  <button
                    type="button"
                    id="firebase-google-redirect-btn"
                    onClick={onSignInGoogleRedirect}
                    disabled={signingIn}
                    className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-60 text-neutral-100 border border-neutral-700 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer transition-colors"
                  >
                    <LogIn size={14} />
                    <span>Sign in via Redirect</span>
                  </button>
                )}
                {(isEmbeddedIframe() || Boolean(cloudError)) && typeof window !== 'undefined' && (
                  <>
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center space-x-1.5"
                    >
                      <ExternalLink size={14} />
                      <span>Open in New Tab</span>
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        await copyDataToClipboard(window.location.href, 'Sign-in URL');
                        setCopiedSignUrl(true);
                        setTimeout(() => setCopiedSignUrl(false), 1800);
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold inline-flex items-center space-x-1.5 cursor-pointer"
                    >
                      {copiedSignUrl ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                      <span>{copiedSignUrl ? 'Link Copied' : 'Copy Link'}</span>
                    </button>
                  </>
                )}
              </div>
              <p className="text-[11px] text-neutral-500 max-w-md mx-auto">
                {isEmbeddedIframe()
                  ? 'Embedded previews often block Google Sign-In popups. Open the app in a new tab (or copy the link into your browser) if sign-in stays blocked.'
                  : 'If your browser blocks popups, Sign in via Redirect opens Google Sign-In in this same tab without a popup window.'}
              </p>
            </div>
          ) : (
            <>
              {/* Active User Profile Card */}
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User avatar'}
                      className="w-10 h-10 rounded-full border border-indigo-500/60 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-indigo-900/70 border border-indigo-600/60 flex items-center justify-center text-sm font-bold text-indigo-200 shrink-0">
                      {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-neutral-100 truncate">
                      {user.displayName || 'Signed-in User'}
                    </div>
                    <div className="text-[11px] text-neutral-400 truncate font-mono">
                      {user.email}
                    </div>
                    {lastSyncedAt && (
                      <div className="text-[10px] text-emerald-400 mt-0.5">
                        Synced at {lastSyncedAt}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  id="firebase-signout-btn"
                  onClick={onSignOut}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-rose-950/80 text-neutral-200 hover:text-rose-200 border border-neutral-700 hover:border-rose-700/60 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer transition-colors"
                >
                  <LogOut size={13} />
                  <span>Sign Out</span>
                </button>
              </div>

              {/* Cloud Sync Summary & Actions */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: 'Favorites', value: counts.favorites },
                  { label: 'Seed Vault', value: counts.seeds },
                  { label: 'Synced Files', value: counts.files },
                  { label: 'Watchlist', value: counts.watchlist }
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-neutral-950/60 border border-neutral-800 rounded-xl p-2.5 text-center"
                  >
                    <div className="text-base font-bold font-mono text-indigo-300 tabular-nums">
                      {stat.value}
                    </div>
                    <div className="text-[10px] text-neutral-400 font-medium">{stat.label}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  id="firebase-sync-push-btn"
                  disabled={syncing}
                  onClick={onSyncNow}
                  className="flex-1 min-w-[160px] py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer transition-colors"
                >
                  <Upload size={14} className={syncing ? 'animate-pulse' : ''} />
                  <span>{syncing ? 'Syncing Workspace...' : 'Save Local Workspace to Cloud'}</span>
                </button>
                <button
                  type="button"
                  id="firebase-sync-pull-btn"
                  disabled={syncing}
                  onClick={onPullCloud}
                  className="py-2 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-60 text-neutral-100 border border-neutral-700 text-xs font-semibold flex items-center justify-center space-x-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
                  <span>Refresh from Cloud</span>
                </button>
              </div>

              {/* Synced Cryptocurrency Address Watchlist */}
              <div className="border-t border-neutral-800 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-bold text-neutral-200">
                    <Bookmark size={14} className="text-amber-400" />
                    <span>Cloud Wallet Research Watchlist</span>
                  </div>
                  {activeWalletAddress && activeWalletAddress !== newAddress && (
                    <button
                      type="button"
                      onClick={() => setNewAddress(activeWalletAddress)}
                      className="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer"
                    >
                      Use Active Wallet
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveBookmark} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={newAddress}
                    onChange={(e) => {
                      setNewAddress(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="0x..., bc1..., or Solana address"
                    className="sm:col-span-6 bg-neutral-950 border border-neutral-700 focus:border-indigo-500 rounded-lg px-2.5 py-2 text-xs font-mono text-neutral-100 outline-none"
                  />
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Label (e.g. Treasury)"
                    className="sm:col-span-4 bg-neutral-950 border border-neutral-700 focus:border-indigo-500 rounded-lg px-2.5 py-2 text-xs text-neutral-100 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingWatch || !newAddress.trim()}
                    className="sm:col-span-2 py-2 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center space-x-1 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Save</span>
                  </button>
                </form>

                {formError && (
                  <p className="text-[11px] text-rose-400">{formError}</p>
                )}

                {watchlist.length === 0 ? (
                  <div className="text-center py-4 text-xs text-neutral-500 bg-neutral-950/50 border border-neutral-800/70 rounded-xl">
                    No bookmarked addresses yet. Save any EVM, Bitcoin, or Solana address above.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                    {watchlist.map((item) => (
                      <div
                        key={item.id}
                        className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center space-x-1.5">
                            <span className="text-xs font-bold text-neutral-100 truncate">
                              {item.label}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 border border-neutral-700 shrink-0">
                              {item.network}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-neutral-400 truncate mt-0.5">
                            {item.address}
                          </div>
                        </div>
                        <div className="flex items-center space-x-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onRunCommand(`crypto address ${item.address}`);
                              onClose();
                            }}
                            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-indigo-600 text-neutral-200 hover:text-white border border-neutral-700 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
                            title="Run deep on-chain inspection in Terminal"
                          >
                            <Search size={12} />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onRunCommand(`wallet watch ${item.address} "${item.label}"`);
                              onClose();
                            }}
                            className="p-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-700 text-emerald-200 hover:text-white border border-emerald-700/60 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
                            title="Link as active $WALLET in Terminal"
                          >
                            <Wallet size={12} />
                            <span>Link</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveWatchlist(item.id)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-300 hover:bg-rose-950/60 cursor-pointer"
                            title="Remove from watchlist"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
