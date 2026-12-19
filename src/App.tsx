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
import FirebaseAccountModal from './components/FirebaseAccountModal';
import Dashboard from './components/Dashboard';
import FooterSystemMonitor from './components/FooterSystemMonitor';
import {
  auth,
  consumeGoogleRedirectResult,
  onAuthStateChanged,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutFirebase,
  type User
} from './firebase';
import {
  WatchlistAddress,
  applyMergedCloudFavorites,
  applyMergedCloudSeeds,
  deleteFavoriteFromCloud,
  deleteSeedFromCloud,
  deleteWatchlistBookmark,
  ensureUserWorkspaceAndProfile,
  loadCloudWorkspaceSnapshot,
  pushLocalWorkspaceToCloud,
  saveCloudWorkspacePrefs,
  saveWatchlistBookmark,
  syncFavoriteToCloud,
  syncSeedToCloud,
  syncWorkspaceFileToCloud
} from './utils/firebaseSync';
import { loadFavoriteCommands, type FavoriteCommand } from './utils/favoriteCommands';
import { loadSavedSeedEntries, type SavedSeedEntry } from './utils/seedVault';
import { writeNodeInMemory, ensureDirRecursive } from './utils/fs';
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
  findAuthorizedInAppSignerQuietly,
  findAuthorizedWindowEthereumQuietly,
  formatWalletError,
  getEvmChainMeta,
  isEmbeddedIframe,
  isMetaMaskProvider,
  loadPersistedWalletConnection,
  normalizeChainIdHex,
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
import {
  createRandomLocalSigner,
  importLocalSigner,
  clearSavedLocalSigner,
  sendNativeTransferWithPrivateKey,
  sendTokenTransferWithPrivateKey
} from './utils/localWalletProvider';
import {
  clearMetaMaskSdkDisplayUriCallback,
  connectMetaMaskWithSdk,
  disconnectMetaMaskSdkSession,
  restoreMetaMaskSdkSessionQuietly
} from './utils/metamaskSdkProvider';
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
  Send,
  Cloud,
  Package,
  Settings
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
  const [fontSize, setFontSize] = useState(17);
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
  const [rightPaneWidth, setRightPaneWidth] = useState<number>(340);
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

  // Modal dialog states & active root OS environment
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isRootMenuOpen, setIsRootMenuOpen] = useState(false);
  const [isConfirmFormatOpen, setIsConfirmFormatOpen] = useState(false);
  const [activeRootId, setActiveRootId] = useState<'alpine319' | 'alpine314' | 'debian12'>('alpine319');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isConfirmFormatOpen) {
        setIsConfirmFormatOpen(false);
      } else if (isRootMenuOpen) {
        setIsRootMenuOpen(false);
      } else if (isHelpOpen) {
        setIsHelpOpen(false);
      } else if (isAboutOpen) {
        setIsAboutOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isConfirmFormatOpen, isRootMenuOpen, isHelpOpen, isAboutOpen]);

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
  const [mmSdkQrUri, setMmSdkQrUri] = useState<string | null>(null);
  const mmSdkAttemptIdRef = useRef(0);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [signingWallet, setSigningWallet] = useState(false);
  const [headerWalletCopied, setHeaderWalletCopied] = useState(false);
  const headerWalletCopyTimerRef = useRef<number | null>(null);
  const activeRawProviderRef = useRef<unknown>(null);
  const [providerBindNonce, setProviderBindNonce] = useState(0);

  useEffect(() => {
    return () => {
      if (headerWalletCopyTimerRef.current !== null) {
        window.clearTimeout(headerWalletCopyTimerRef.current);
      }
    };
  }, []);

  const setActiveRawProvider = React.useCallback((raw: unknown) => {
    activeRawProviderRef.current = raw;
    setProviderBindNonce((n) => n + 1);
  }, []);

  // Firebase Auth & Cloud Workspace Sync states
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudWatchlist, setCloudWatchlist] = useState<WatchlistAddress[]>([]);
  const [cloudCounts, setCloudCounts] = useState({
    favorites: 0,
    seeds: 0,
    files: 0,
    watchlist: 0
  });
  const cloudHydratedUidRef = useRef<string | null>(null);
  const syncedFavMapRef = useRef<Map<string, string>>(new Map());
  const syncedSeedMapRef = useRef<Map<string, string>>(new Map());
  const suppressingLocalSyncEventsRef = useRef(false);
  const latestPrefsRef = useRef({ themeId: theme.id, fontSize, cwd, installedPackages });
  latestPrefsRef.current = { themeId: theme.id, fontSize, cwd, installedPackages };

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
    setWalletError(null);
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

  // Firebase Auth Readiness Gate + Redirect Result Completion
  useEffect(() => {
    void consumeGoogleRedirectResult().catch((err) => {
      const code = (err as { code?: string })?.code || '';
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      if (code === 'auth/unauthorized-domain' || /unauthorized-domain/i.test(rawMsg)) {
        setCloudError(
          `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'current origin'}) is not yet authorized for Firebase Sign-In.`
        );
      } else if (rawMsg) {
        setCloudError(rawMsg);
      }
    });

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        cloudHydratedUidRef.current = null;
        syncedFavMapRef.current.clear();
        syncedSeedMapRef.current.clear();
        setCloudWatchlist([]);
        setCloudCounts({ favorites: 0, seeds: 0, files: 0, watchlist: 0 });
        setLastSyncedAt(null);
      }
    });
    return unsubscribe;
  }, []);

  const pullWorkspaceFromCloud = React.useCallback(async (user: User) => {
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const livePrefs = latestPrefsRef.current;
      await ensureUserWorkspaceAndProfile(user, livePrefs);
      const snap = await loadCloudWorkspaceSnapshot(user.uid);

      if (snap.preferences) {
        const matchedTheme = TERMINAL_THEMES.find((t) => t.id === snap.preferences?.themeId);
        if (matchedTheme) setTheme(matchedTheme);
        if (snap.preferences.fontSize >= 10 && snap.preferences.fontSize <= 28) {
          setFontSize(snap.preferences.fontSize);
        }
        if (snap.preferences.installedPackages.length > 0) {
          const cloudPkgs = snap.preferences.installedPackages;
          const mergedPkgs = Array.from(new Set([...livePrefs.installedPackages, ...cloudPkgs]));
          setInstalledPackages(mergedPkgs);
          try {
            localStorage.setItem('ish_web_packages', JSON.stringify(mergedPkgs));
          } catch {}
          if (mergedPkgs.length > cloudPkgs.length) {
            void saveCloudWorkspacePrefs(user.uid, {
              themeId: matchedTheme?.id || snap.preferences.themeId,
              fontSize: snap.preferences.fontSize,
              cwd: snap.preferences.cwd || livePrefs.cwd,
              installedPackages: mergedPkgs
            }).catch(() => {});
          }
        }
        if (snap.preferences.cwd && latestFsRef.current[snap.preferences.cwd]?.type === 'dir') {
          setCwd(snap.preferences.cwd);
        }
      }

      suppressingLocalSyncEventsRef.current = true;
      try {
        const mergedFavs = applyMergedCloudFavorites(snap.favorites);
        syncedFavMapRef.current = new Map(
          snap.favorites.map((f) => [f.id, `${f.name}|${f.command}|${f.category}`])
        );
        const mergedSeeds = applyMergedCloudSeeds(snap.seeds);
        syncedSeedMapRef.current = new Map(
          snap.seeds.map((s) => [s.id, `${s.label}|${s.updatedAt}|${s.encrypted}`])
        );

        if (snap.files.length > 0) {
          let nextFs = { ...latestFsRef.current };
          for (const f of snap.files) {
            const parent = f.path.split('/').slice(0, -1).join('/') || '/';
            const dirRes = ensureDirRecursive(nextFs, parent, false);
            if (!dirRes.error) {
              nextFs = dirRes.fs;
              const existing = nextFs[f.path];
              nextFs = writeNodeInMemory(nextFs, f.path, {
                name: f.name,
                type: 'file',
                content: f.content,
                parentPath: parent,
                path: f.path,
                size: f.content.length,
                createdAt: existing?.createdAt || f.updatedAt,
                modifiedAt: f.updatedAt
              });
            }
          }
          latestFsRef.current = nextFs;
          setFs(nextFs);
          savePersistedFS(nextFs);
        }

        setCloudWatchlist(snap.watchlist);
        setCloudCounts({
          favorites: Math.max(snap.favorites.length, mergedFavs.length),
          seeds: Math.max(snap.seeds.length, mergedSeeds.length),
          files: snap.files.length,
          watchlist: snap.watchlist.length
        });
      } finally {
        suppressingLocalSyncEventsRef.current = false;
      }

      cloudHydratedUidRef.current = user.uid;
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Failed to sync workspace from cloud.');
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  // Hydrate cloud workspace once auth readiness & user identity are confirmed
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (cloudHydratedUidRef.current === firebaseUser.uid) return;
    void pullWorkspaceFromCloud(firebaseUser);
  }, [authReady, firebaseUser, pullWorkspaceFromCloud]);

  // Debounced preference sync (>= 1.5s) only after initial hydration
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (cloudHydratedUidRef.current !== firebaseUser.uid) return;
    const uid = firebaseUser.uid;
    const timer = window.setTimeout(() => {
      void saveCloudWorkspacePrefs(uid, {
        themeId: theme.id,
        fontSize,
        cwd,
        installedPackages
      })
        .then(() => setLastSyncedAt(new Date().toLocaleTimeString()))
        .catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Preference sync failed.')
        );
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [authReady, firebaseUser, theme.id, fontSize, cwd, installedPackages]);

  // Sync favorite command & seed vault mutations cleanly without redundant writes
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;

    const handleFavEvent = (ev: Event) => {
      if (suppressingLocalSyncEventsRef.current || cloudHydratedUidRef.current !== uid) return;
      const items = ((ev as CustomEvent<FavoriteCommand[]>).detail || []) as FavoriteCommand[];
      const nextIds = new Set(items.map((i) => i.id));
      for (const prevId of Array.from(syncedFavMapRef.current.keys())) {
        if (!nextIds.has(prevId)) {
          syncedFavMapRef.current.delete(prevId);
          void deleteFavoriteFromCloud(uid, prevId).catch(() => {});
        }
      }
      for (const item of items.slice(0, 30)) {
        const sig = `${item.name}|${item.command}|${item.category}`;
        if (syncedFavMapRef.current.get(item.id) !== sig) {
          syncedFavMapRef.current.set(item.id, sig);
          void syncFavoriteToCloud(uid, item).catch(() => {});
        }
      }
      setCloudCounts((prev) => ({ ...prev, favorites: items.length }));
    };

    const handleSeedEvent = (ev: Event) => {
      if (suppressingLocalSyncEventsRef.current || cloudHydratedUidRef.current !== uid) return;
      const items = ((ev as CustomEvent<SavedSeedEntry[]>).detail || []) as SavedSeedEntry[];
      const nextIds = new Set(items.map((i) => i.id));
      for (const prevId of Array.from(syncedSeedMapRef.current.keys())) {
        if (!nextIds.has(prevId)) {
          syncedSeedMapRef.current.delete(prevId);
          void deleteSeedFromCloud(uid, prevId).catch(() => {});
        }
      }
      for (const item of items.slice(0, 25)) {
        const sig = `${item.label}|${item.updatedAt}|${item.encrypted}`;
        if (syncedSeedMapRef.current.get(item.id) !== sig) {
          syncedSeedMapRef.current.set(item.id, sig);
          void syncSeedToCloud(uid, item).catch(() => {});
        }
      }
      setCloudCounts((prev) => ({ ...prev, seeds: items.length }));
    };

    window.addEventListener('ish:favorites-updated', handleFavEvent);
    window.addEventListener('ish:seed-vault-updated', handleSeedEvent);
    return () => {
      window.removeEventListener('ish:favorites-updated', handleFavEvent);
      window.removeEventListener('ish:seed-vault-updated', handleSeedEvent);
    };
  }, [authReady, firebaseUser]);

  const formatGoogleAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    if (code === 'auth/popup-blocked' || /popup-blocked/i.test(rawMsg)) {
      return isEmbeddedIframe()
        ? 'Embedded preview blocked the Google popup. Open the app in a standalone tab or copy the URL below to sign in.'
        : 'Browser blocked the Google popup. Click "Sign in via Redirect" below to sign in without popups.';
    }
    if (code === 'auth/popup-closed-by-user' || /popup-closed-by-user/i.test(rawMsg)) {
      return 'Google Sign-In popup closed before completing. Try again or use Redirect / New Tab below.';
    }
    if (code === 'auth/cancelled-popup-request' || /cancelled-popup-request/i.test(rawMsg)) {
      return 'Sign-in was interrupted by another popup request. Please click Sign in once.';
    }
    if (code === 'auth/unauthorized-domain' || /unauthorized-domain/i.test(rawMsg)) {
      return `Domain "${typeof window !== 'undefined' ? window.location.hostname : ''}" is not authorized for OAuth popups. Try opening the main app URL in a new tab.`;
    }
    if (
      code === 'auth/operation-not-supported-in-this-environment' ||
      /operation-not-supported/i.test(rawMsg)
    ) {
      return 'This embedded browser environment blocks popup authentication. Open the app in a standalone browser tab to sign in.';
    }
    return rawMsg || 'Google sign-in canceled or failed.';
  };

  const handleGoogleRedirectSignIn = async () => {
    if (signingInGoogle) return;
    setCloudError(null);
    setSigningInGoogle(true);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setCloudError(formatGoogleAuthError(err));
      setSigningInGoogle(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (signingInGoogle) return;
    setCloudError(null);
    setSigningInGoogle(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      const popupBlocked =
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        /popup-blocked|operation-not-supported/i.test(rawMsg);

      // In standalone browser tabs (e.g. mobile Safari), seamlessly fall back to redirect auth
      if (popupBlocked && !isEmbeddedIframe()) {
        try {
          await signInWithGoogleRedirect();
          return;
        } catch (redirectErr) {
          setCloudError(formatGoogleAuthError(redirectErr));
          return;
        }
      }

      setCloudError(formatGoogleAuthError(err));
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleFirebaseSignOut = async () => {
    setCloudError(null);
    await signOutFirebase();
  };

  const handlePushWorkspaceNow = async () => {
    if (!firebaseUser) return;
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const favorites = loadFavoriteCommands();
      const seeds = loadSavedSeedEntries();
      await pushLocalWorkspaceToCloud(firebaseUser.uid, {
        themeId: theme.id,
        fontSize,
        cwd,
        installedPackages,
        favorites,
        seeds,
        fs: latestFsRef.current
      });
      await pullWorkspaceFromCloud(firebaseUser);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Failed to push workspace to cloud.');
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleAddWatchlistBookmark = async (input: {
    address: string;
    label: string;
    network: string;
  }) => {
    if (!firebaseUser) return;
    const saved = await saveWatchlistBookmark(firebaseUser.uid, input);
    setCloudWatchlist((prev) => {
      const next = [saved, ...prev.filter((w) => w.id !== saved.id)];
      setCloudCounts((countsPrev) => ({ ...countsPrev, watchlist: next.length }));
      return next;
    });
    setLastSyncedAt(new Date().toLocaleTimeString());
  };

  const handleRemoveWatchlistBookmark = async (watchId: string) => {
    if (!firebaseUser) return;
    await deleteWatchlistBookmark(firebaseUser.uid, watchId);
    setCloudWatchlist((prev) => prev.filter((w) => w.id !== watchId));
    setCloudCounts((prev) => ({ ...prev, watchlist: Math.max(0, prev.watchlist - 1) }));
  };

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
        setWalletError(null);
        setWalletTransferDestPrefill(destAddress);
        setWalletModalTab(tab);
        setIsWalletModalOpen(true);
      } catch {
        setWalletError(null);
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

      const isSameHydrationTarget = (prev: ConnectedWalletState | null): prev is ConnectedWalletState =>
        Boolean(
          prev &&
            prev.address.toLowerCase() === target.address.toLowerCase() &&
            prev.isWatchOnly === target.isWatchOnly &&
            (target.ecosystem !== 'evm' ||
              normalizeChainIdHex(prev.chainId) === normalizeChainIdHex(target.chainId))
        );

      if (target.ecosystem !== 'evm') {
        try {
          const res = await fetchLiveNativeBalance(
            target.ecosystem,
            target.address,
            undefined,
            target.chainId
          );
          return updateConnectedWalletState((prev) => {
            if (!isSameHydrationTarget(prev)) return prev;
            return {
              ...prev,
              balanceFormatted: res.formatted ?? prev.balanceFormatted,
              balanceLoading: false,
              balanceError: res.error
            };
          });
        } catch (err) {
          return updateConnectedWalletState((prev) => {
            if (!isSameHydrationTarget(prev)) return prev;
            return {
              ...prev,
              balanceLoading: false,
              balanceError: formatWalletError(err, 'Unable to fetch wallet balance.')
            };
          });
        }
      }

      let res: Awaited<ReturnType<typeof fetchLiveNativeBalance>>;
      try {
        res = await fetchLiveNativeBalance('evm', target.address, evmProv, target.chainId);
      } catch (err) {
        res = {
          formatted: null,
          error: formatWalletError(err, 'Unable to fetch EVM balance.')
        };
      }

      const immediateState = updateConnectedWalletState((prev) => {
        if (!isSameHydrationTarget(prev)) return prev;
        return {
          ...prev,
          balanceFormatted: res.formatted ?? prev.balanceFormatted,
          balanceLoading: false,
          balanceError: res.error
        };
      });

      const targetChainCanonical = normalizeChainIdHex(target.chainId);
      void Promise.all([
        scanEvmChainBalances(target.address, evmProv, target.chainId),
        target.accounts && target.accounts.length > 1
          ? scanAuthorizedEvmAccountsBalances(target.accounts, target.chainId || '0x1', evmProv)
          : Promise.resolve(undefined)
      ])
        .then(([chainBalances, accountBalances]) => {
          updateConnectedWalletState((prev) => {
            if (!isSameHydrationTarget(prev)) return prev;
            let chosenChainId = normalizeChainIdHex(prev.chainId);
            let chosenChainLabel = prev.chainLabel;
            let chosenSymbol = prev.nativeSymbol;
            let chosenFormatted = prev.balanceFormatted;

            // If Watch-Only address defaults to Ethereum Mainnet (0x1) with 0 balance
            // and the user has not switched networks manually yet, auto-select the highest-balance EVM network.
            if (
              autoSwitchFundedWatchChain &&
              prev.isWatchOnly &&
              chosenChainId === targetChainCanonical &&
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

            return {
              ...prev,
              chainId: chosenChainId,
              chainLabel: chosenChainLabel,
              nativeSymbol: chosenSymbol,
              balanceFormatted: chosenFormatted,
              balanceLoading: false,
              chainBalances: chainBalances.length > 0 ? chainBalances : prev.chainBalances,
              accountBalances: accountBalances ?? prev.accountBalances
            };
          });
        })
        .catch(() => {});

      return immediateState;
    },
    [updateConnectedWalletState]
  );

  // Restore saved Watch-Only wallet or silently re-attach already authorized MetaMask session on mount,
  // and listen for late extension injection / window focus to upgrade Read-Only fallback to live signer.
  useEffect(() => {
    let cancelled = false;
    let recheckInFlight = false;
    const inIframe = isEmbeddedIframe();
    const saved = loadPersistedWalletConnection();

    const tryAutoAttach = async (isLateRecheck: boolean) => {
      if (cancelled || recheckInFlight) return;
      const current = connectedWalletRef.current;
      if (current && !current.isWatchOnly) return;

      recheckInFlight = true;
      try {
        const targetAddr = isLateRecheck
          ? current?.address
          : saved?.address;
        const requireExact = isLateRecheck
          ? Boolean(current && current.isWatchOnly && !current.preferredLive)
          : Boolean(saved && saved.isWatchOnly && !saved.preferredLive);

        const silentMatch = await findAuthorizedEvmProviderQuietly(targetAddr, requireExact);
        if (cancelled || !silentMatch) return;
        setActiveRawProvider(silentMatch.rawProvider);
        updateConnectedWalletState(silentMatch.wallet);
        void hydrateWalletBalance(silentMatch.wallet, silentMatch.rawProvider);
        void refreshWalletDiscovery();
      } catch {
        // Ignore silent reattach errors
      } finally {
        recheckInFlight = false;
      }
    };

    void (async () => {
      // Restore saved MetaMask Connect SDK session quietly if active
      if (saved?.providerId === 'metamask:connect-sdk') {
        const sdkMatch = await restoreMetaMaskSdkSessionQuietly(saved.chainId || '0x1');
        if (sdkMatch && !cancelled) {
          setActiveRawProvider(sdkMatch.rawProvider);
          updateConnectedWalletState(sdkMatch.wallet);
          void hydrateWalletBalance(sdkMatch.wallet, sdkMatch.rawProvider);
          return;
        }
      }

      // Restore saved In-App Web3 Signer immediately (works identically in iframes & standalone tabs)
      if (saved?.providerId === 'local:in-app-signer') {
        const localMatch = findAuthorizedInAppSignerQuietly(
          saved.address,
          false,
          saved.chainId || '0x1'
        );
        if (localMatch && !cancelled) {
          setActiveRawProvider(localMatch.rawProvider);
          updateConnectedWalletState(localMatch.wallet);
          void hydrateWalletBalance(localMatch.wallet, localMatch.rawProvider);
          return;
        }
      }

      const wantLive = !saved || (saved.ecosystem === 'evm' && (!saved.isWatchOnly || saved.preferredLive));
      if (wantLive || (saved && saved.ecosystem === 'evm')) {
        const exactMatchOnly = Boolean(saved && saved.isWatchOnly && !saved.preferredLive);
        // Inside iframes, check window.ethereum directly without dispatching eip6963:requestProvider
        const silentMatch = inIframe
          ? await findAuthorizedWindowEthereumQuietly(saved?.address, exactMatchOnly, saved?.chainId || '0x1')
          : await findAuthorizedEvmProviderQuietly(saved?.address, exactMatchOnly, saved?.chainId || '0x1');
        if (cancelled) return;
        if (silentMatch) {
          setActiveRawProvider(silentMatch.rawProvider);
          updateConnectedWalletState(silentMatch.wallet);
          void hydrateWalletBalance(silentMatch.wallet, silentMatch.rawProvider);
          return;
        }
      }

      if (saved && !cancelled) {
        const wasPreferredLive = !saved.isWatchOnly || Boolean(saved.preferredLive);
        const meta = saved.ecosystem === 'evm' ? getEvmChainMeta(saved.chainId) : null;
        const baseProviderName = saved.providerName.replace(/\s*\(Watch\)$/i, '').trim() || 'MetaMask';
        const restored: ConnectedWalletState = {
          ecosystem: saved.ecosystem,
          providerId: saved.providerId,
          providerName: wasPreferredLive ? `${baseProviderName} (Watch)` : saved.providerName,
          address: saved.address,
          accounts: [saved.address],
          chainId: meta ? meta.chainId : saved.chainId,
          chainLabel: meta ? meta.name : saved.chainLabel,
          nativeSymbol: meta ? meta.symbol : saved.nativeSymbol,
          balanceFormatted: null,
          balanceLoading: true,
          connectedAt: saved.connectedAt,
          isWatchOnly: true,
          preferredLive: wasPreferredLive
        };
        setActiveRawProvider(null);
        updateConnectedWalletState(restored);
        void hydrateWalletBalance(
          restored,
          undefined,
          Boolean(saved.isWatchOnly && (!saved.chainId || normalizeChainIdHex(saved.chainId) === '0x1'))
        );
      }
    })().catch(() => {});

    if (inIframe) {
      return () => {
        cancelled = true;
      };
    }

    const timerEarly = window.setTimeout(() => void tryAutoAttach(true), 650);
    const timerLate = window.setTimeout(() => void tryAutoAttach(true), 1800);
    const onLateProviderOrFocus = () => {
      const current = connectedWalletRef.current;
      if (!current || current.isWatchOnly) {
        void tryAutoAttach(true);
      }
    };
    window.addEventListener('eip6963:announceProvider', onLateProviderOrFocus);
    window.addEventListener('focus', onLateProviderOrFocus);

    return () => {
      cancelled = true;
      window.clearTimeout(timerEarly);
      window.clearTimeout(timerLate);
      window.removeEventListener('eip6963:announceProvider', onLateProviderOrFocus);
      window.removeEventListener('focus', onLateProviderOrFocus);
    };
  }, [hydrateWalletBalance, refreshWalletDiscovery, setActiveRawProvider, updateConnectedWalletState]);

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
          setActiveRawProvider(null);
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
            balanceError: undefined,
            lastSignature: undefined
          };
        });
        if (next) {
          void hydrateWalletBalance(next, activeRawProviderRef.current);
        }
      };

      const onChainChanged = (chainArg: unknown) => {
        const rawChain =
          typeof chainArg === 'string'
            ? chainArg
            : typeof chainArg === 'number'
            ? String(chainArg)
            : '0x1';
        const meta = getEvmChainMeta(rawChain);
        const next = updateConnectedWalletState((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            chainId: meta.chainId,
            chainLabel: meta.name,
            nativeSymbol: meta.symbol,
            balanceLoading: true,
            balanceError: undefined
          };
        });
        if (next) {
          void hydrateWalletBalance(next, activeRawProviderRef.current);
        }
      };

      const onDisconnect = () => {
        setActiveRawProvider(null);
        updateConnectedWalletState(null);
      };

      try {
        rawProv.on('accountsChanged', onAccountsChanged);
        rawProv.on('chainChanged', onChainChanged);
        rawProv.on('disconnect', onDisconnect);
      } catch {}

      return () => {
        try {
          const detach = rawProv.removeListener || rawProv.off;
          detach?.call(rawProv, 'accountsChanged', onAccountsChanged);
          detach?.call(rawProv, 'chainChanged', onChainChanged);
          detach?.call(rawProv, 'disconnect', onDisconnect);
        } catch {}
      };
    }

    if (connectedWallet.ecosystem === 'solana') {
      const onSolDisconnect = () => {
        setActiveRawProvider(null);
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
    providerBindNonce,
    hydrateWalletBalance,
    setActiveRawProvider,
    updateConnectedWalletState
  ]);

  const handleCancelMetaMaskSdk = React.useCallback(() => {
    mmSdkAttemptIdRef.current += 1;
    clearMetaMaskSdkDisplayUriCallback();
    setMmSdkQrUri(null);
    setConnectingProviderId((prev) => (prev === 'metamask:connect-sdk' ? null : prev));
    void disconnectMetaMaskSdkSession();
  }, []);

  const handleConnectMetaMaskSdk = React.useCallback(
    async (forceRequest = false) => {
      const attemptId = ++mmSdkAttemptIdRef.current;
      setWalletError(null);
      setMmSdkQrUri(null);
      setConnectingProviderId('metamask:connect-sdk');
      try {
        const preferredChainId = connectedWalletRef.current?.chainId || '0x1';
        const { wallet, rawProvider } = await connectMetaMaskWithSdk({
          chainId: preferredChainId,
          forceRequest,
          onDisplayUri: (uri) => {
            if (mmSdkAttemptIdRef.current === attemptId) {
              setMmSdkQrUri(uri);
            }
          }
        });
        if (mmSdkAttemptIdRef.current !== attemptId) {
          return;
        }
        setMmSdkQrUri(null);
        setActiveRawProvider(rawProvider);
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
        if (mmSdkAttemptIdRef.current === attemptId) {
          setMmSdkQrUri(null);
          setWalletError(formatWalletError(err, 'MetaMask pairing canceled or rejected.'));
        }
      } finally {
        if (mmSdkAttemptIdRef.current === attemptId) {
          setConnectingProviderId((prev) => (prev === 'metamask:connect-sdk' ? null : prev));
        }
      }
    },
    [hydrateWalletBalance, setActiveRawProvider, updateConnectedWalletState]
  );

  const handleConnectWalletProvider = async (provider: DiscoveredWalletProvider) => {
    setWalletError(null);
    setConnectingProviderId(provider.id);
    try {
      const { wallet, rawProvider } = await connectWalletProvider(provider);
      setActiveRawProvider(rawProvider);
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
      setWalletError(formatWalletError(err, 'Wallet authorization rejected.'));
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

    if (created.wallet.ecosystem === 'evm') {
      try {
        const liveMatch = isEmbeddedIframe()
          ? await findAuthorizedWindowEthereumQuietly(created.wallet.address, true)
          : await findAuthorizedEvmProviderQuietly(created.wallet.address, true);
        if (liveMatch) {
          setActiveRawProvider(liveMatch.rawProvider);
          updateConnectedWalletState(liveMatch.wallet);
          const hydratedLive = await hydrateWalletBalance(liveMatch.wallet, liveMatch.rawProvider);
          const finalLive = hydratedLive || liveMatch.wallet;
          emitTerminalValidationFeedback(
            `wallet connect --provider "${finalLive.providerName}"`,
            `[CONNECTED] ${finalLive.providerName} (${finalLive.chainLabel})\n            Address: ${finalLive.address}`,
            false
          );
          return;
        }
      } catch {
        // Fall back to watch-only if silent check throws
      }
    }

    setActiveRawProvider(null);
    updateConnectedWalletState(created.wallet);
    try {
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
    } catch (err) {
      updateConnectedWalletState((prev) =>
        prev ? { ...prev, balanceLoading: false, balanceError: formatWalletError(err, 'RPC fetch failed.') } : null
      );
    }
  };

  const handleSelectConnectedAccount = async (account: string) => {
    const active = connectedWalletRef.current;
    if (!active || !account || account === active.address) return;
    setWalletError(null);
    const updated: ConnectedWalletState = {
      ...active,
      address: account,
      balanceLoading: true,
      balanceError: undefined,
      lastSignature: undefined
    };
    updateConnectedWalletState(updated);
    try {
      await hydrateWalletBalance(updated, activeRawProviderRef.current);
    } catch (err) {
      updateConnectedWalletState((prev) =>
        prev ? { ...prev, balanceLoading: false, balanceError: formatWalletError(err, 'Failed to refresh account balance.') } : null
      );
    }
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
      const latest = connectedWalletRef.current || active;
      const nextPrimary = accounts[0];
      const updated: ConnectedWalletState = {
        ...latest,
        address: nextPrimary,
        accounts,
        balanceLoading: true,
        balanceError: undefined,
        lastSignature: undefined
      };
      updateConnectedWalletState(updated);
      await hydrateWalletBalance(updated, activeRawProviderRef.current);
    } catch (err) {
      setWalletError(formatWalletError(err, 'Account selection canceled.'));
      updateConnectedWalletState((prev) => (prev ? { ...prev, balanceLoading: false } : null));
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
    try {
      await hydrateWalletBalance(active, activeRawProviderRef.current);
    } catch (err) {
      updateConnectedWalletState((prev) =>
        prev
          ? {
              ...prev,
              balanceLoading: false,
              balanceError: formatWalletError(err, 'Balance refresh failed.')
            }
          : null
      );
    }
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
    void handleRefreshConnectedBalance();
    return res;
  };

  const handleCreateInAppSigner = async (label = 'In-App Web3 Signer') => {
    setWalletError(null);
    try {
      const { data, provider } = await createRandomLocalSigner(label);
      setActiveRawProvider(provider);
      const meta = getEvmChainMeta(provider.chainId);
      const newWallet: ConnectedWalletState = {
        ecosystem: 'evm',
        providerId: 'local:in-app-signer',
        providerName: `${data.label} (In-App Live Signer)`,
        address: data.address,
        accounts: [data.address],
        chainId: meta.chainId,
        chainLabel: meta.name,
        nativeSymbol: meta.symbol,
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: false
      };
      updateConnectedWalletState(newWallet);
      emitTerminalValidationFeedback(
        `wallet create --in-app --address "${data.address}"`,
        `[IN-APP LIVE SIGNER READY] Address: ${data.address}\nChain: ${meta.name}\nStatus: Live EIP-1193 signer active! Transfer & signing unlocked.`,
        false
      );
      void refreshWalletDiscovery();
      await hydrateWalletBalance(newWallet, provider);
    } catch (err) {
      setWalletError(formatWalletError(err, 'Failed to create in-app live wallet.'));
    }
  };

  const handleImportInAppSigner = async (input: string, label = 'Imported Signer') => {
    setWalletError(null);
    try {
      const { data, provider } = importLocalSigner(input, label);
      setActiveRawProvider(provider);
      const meta = getEvmChainMeta(provider.chainId);
      const newWallet: ConnectedWalletState = {
        ecosystem: 'evm',
        providerId: 'local:in-app-signer',
        providerName: `${data.label} (In-App Live Signer)`,
        address: data.address,
        accounts: [data.address],
        chainId: meta.chainId,
        chainLabel: meta.name,
        nativeSymbol: meta.symbol,
        balanceFormatted: null,
        balanceLoading: true,
        connectedAt: new Date().toISOString(),
        isWatchOnly: false
      };
      updateConnectedWalletState(newWallet);
      emitTerminalValidationFeedback(
        `wallet import --in-app --address "${data.address}"`,
        `[IN-APP LIVE SIGNER IMPORTED] Address: ${data.address}\nChain: ${meta.name}\nStatus: Live signing & transfers unlocked!`,
        false
      );
      void refreshWalletDiscovery();
      await hydrateWalletBalance(newWallet, provider);
    } catch (err) {
      setWalletError(formatWalletError(err, 'Failed to import wallet signer.'));
      throw err;
    }
  };

  const handleBroadcastNativeWithKey = async (params: {
    privateKey: string;
    to: string;
    amountStr?: string;
    useMaxSweep?: boolean;
  }) => {
    const active = connectedWalletRef.current;
    const chainId = active?.chainId || '0x1';
    const res = await sendNativeTransferWithPrivateKey({
      privateKeyOrMnemonic: params.privateKey,
      to: params.to,
      chainId,
      amountStr: params.amountStr,
      useMaxSweep: params.useMaxSweep
    });
    emitTerminalValidationFeedback(
      `wallet transfer --to "${params.to.trim()}" --amount "${res.amountFormatted} ${res.symbol}"`,
      [
        `[TX BROADCAST WITH SIGNER KEY]`,
        `          From   : ${res.from}`,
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

  const handleBroadcastTokenWithKey = async (params: {
    privateKey: string;
    to: string;
    tokenAddress: string;
    amountRaw: bigint;
    symbol: string;
    amountFormatted: string;
  }) => {
    const active = connectedWalletRef.current;
    const chainId = active?.chainId || '0x1';
    const res = await sendTokenTransferWithPrivateKey({
      privateKeyOrMnemonic: params.privateKey,
      to: params.to,
      tokenAddress: params.tokenAddress,
      amountRaw: params.amountRaw,
      chainId
    });
    emitTerminalValidationFeedback(
      `wallet sweep-token --token "${params.symbol}" --to "${params.to.trim()}"`,
      [
        `[TOKEN TX BROADCAST WITH KEY]`,
        `                Token  : ${params.amountFormatted} ${params.symbol} (${params.tokenAddress})`,
        `                From   : ${res.from}`,
        `                To     : ${params.to.trim()}`,
        `                TxHash : ${res.txHash}`,
        `                Explorer: ${res.explorerTxUrl}`
      ].join('\n'),
      false
    );
    void handleRefreshConnectedBalance();
    return res;
  };

  const handleClearSavedLocalSigner = () => {
    clearSavedLocalSigner();
    void refreshWalletDiscovery();
    const active = connectedWalletRef.current;
    if (active?.providerId === 'local:in-app-signer') {
      handleDisconnectWallet();
    }
  };

  const handleDisconnectWallet = React.useCallback(() => {
    const active = connectedWalletRef.current;
    const rawProv = activeRawProviderRef.current as { disconnect?: () => Promise<void> } | null;
    if (active?.providerId === 'metamask:connect-sdk') {
      void disconnectMetaMaskSdkSession();
    } else if (active?.ecosystem === 'solana' && !active.isWatchOnly && typeof rawProv?.disconnect === 'function') {
      void Promise.resolve().then(() => rawProv.disconnect?.()).catch(() => {});
    }
    mmSdkAttemptIdRef.current += 1;
    clearMetaMaskSdkDisplayUriCallback();
    setMmSdkQrUri(null);
    setActiveRawProvider(null);
    setWalletError(null);
    updateConnectedWalletState(null);
  }, [setActiveRawProvider, updateConnectedWalletState]);

  const handleSwitchEvmNetwork = async (chainId: string) => {
    const active = connectedWalletRef.current;
    if (!active) return;
    setWalletError(null);
    try {
      if (!active.isWatchOnly && activeRawProviderRef.current) {
        await switchEvmWalletChain(activeRawProviderRef.current, chainId);
      }
      const latest = connectedWalletRef.current || active;
      const meta = getEvmChainMeta(chainId);
      const nextWallet: ConnectedWalletState = {
        ...latest,
        chainId: meta.chainId,
        chainLabel: meta.name,
        nativeSymbol: meta.symbol,
        balanceLoading: true,
        balanceError: undefined
      };
      updateConnectedWalletState(nextWallet);
      await hydrateWalletBalance(nextWallet, activeRawProviderRef.current);
    } catch (err) {
      setWalletError(formatWalletError(err, 'Failed to switch network.'));
      updateConnectedWalletState((prev) => (prev ? { ...prev, balanceLoading: false } : null));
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
      setWalletError(formatWalletError(err, 'Message signing declined.'));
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

  const handleCopyHeaderWalletAddress = async () => {
    const active = connectedWalletRef.current;
    if (!active?.address) return;
    await copyDataToClipboard(active.address, 'Wallet address');
    setHeaderWalletCopied(true);
    if (headerWalletCopyTimerRef.current !== null) {
      window.clearTimeout(headerWalletCopyTimerRef.current);
    }
    headerWalletCopyTimerRef.current = window.setTimeout(() => {
      setHeaderWalletCopied(false);
      headerWalletCopyTimerRef.current = null;
    }, 1800);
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
      void handleConnectMetaMaskSdk(false);
      return null;
    }
    setConnectingProviderId(preferred.id);
    try {
      const { wallet, rawProvider } = await connectWalletProvider(preferred);
      setActiveRawProvider(rawProvider);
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

    if (created.wallet.ecosystem === 'evm') {
      try {
        const liveMatch = isEmbeddedIframe()
          ? await findAuthorizedWindowEthereumQuietly(created.wallet.address, true)
          : await findAuthorizedEvmProviderQuietly(created.wallet.address, true);
        if (liveMatch) {
          setActiveRawProvider(liveMatch.rawProvider);
          updateConnectedWalletState(liveMatch.wallet);
          const hydratedLive = await hydrateWalletBalance(liveMatch.wallet, liveMatch.rawProvider);
          return hydratedLive || liveMatch.wallet;
        }
      } catch {
        // Fall back to watch-only
      }
    }

    setActiveRawProvider(null);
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
    const latest = connectedWalletRef.current || active;
    const meta = getEvmChainMeta(chainId);
    const evmProv =
      !latest.isWatchOnly && activeRawProviderRef.current
        ? (activeRawProviderRef.current as Eip1193Provider | undefined)
        : undefined;
    const balRes = await fetchLiveNativeBalance('evm', latest.address, evmProv, meta.chainId);
    const nextWallet: ConnectedWalletState = {
      ...latest,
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
    const latest = connectedWalletRef.current || active;
    const updated: ConnectedWalletState = {
      ...latest,
      address: accounts[0],
      accounts,
      balanceLoading: true,
      balanceError: undefined,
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

    if (authReady && firebaseUser) {
      void syncWorkspaceFileToCloud(firebaseUser.uid, path, fileName, editorContent).catch(() => {});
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
      <header className="flex items-center justify-between px-3 sm:px-5 py-2 border-b border-neutral-900 bg-neutral-950/85 backdrop-blur select-none gap-2 shrink-0">
        <div className="flex items-center space-x-2.5 shrink-0 min-w-0">
          <div className="bg-indigo-600 p-1.5 sm:p-2 rounded-xl text-white shadow-md shadow-indigo-500/20 flex items-center justify-center shrink-0">
            <TermIcon size={17} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5">
              <span className="font-bold text-sm tracking-tight text-neutral-100 truncate">iSH Web Terminal</span>
              <span className="text-[10px] font-mono bg-indigo-950 text-indigo-300 font-semibold px-1.5 py-0.5 rounded border border-indigo-900/40 shrink-0">
                {activeRootId === 'debian12' ? 'Debian 12' : activeRootId === 'alpine314' ? 'Alpine v3.14' : 'Alpine v3.19'}
              </span>
            </div>
            <p className="text-[10px] text-neutral-400 hidden md:block">Alpine Linux x86 Workspace &amp; Security Shell</p>
          </div>
        </div>

        {/* Streamlined Primary Action Controls */}
        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          {/* Cloud Account & Sync Button */}
          <button
            id="header-cloud-account-btn"
            type="button"
            onClick={() => setIsAccountModalOpen(true)}
            className={`h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg font-semibold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              firebaseUser
                ? 'bg-sky-950/80 hover:bg-sky-900 text-sky-200 border border-sky-500/70'
                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 hover:border-sky-500/70'
            }`}
            title={
              firebaseUser
                ? `Signed in as ${firebaseUser.email || firebaseUser.displayName}`
                : 'Sign in with Google for Cloud Sync & Watchlist'
            }
          >
            <Cloud size={14} className={firebaseUser ? 'text-sky-400 shrink-0' : 'text-neutral-400 shrink-0'} />
            <span className="truncate max-w-[90px] hidden sm:inline">
              {firebaseUser
                ? firebaseUser.displayName?.split(' ')[0] || 'Synced'
                : 'Sign In'}
            </span>
          </button>

          {/* Security & Crypto Workflows Shortcut */}
          <button
            id="header-workflows-btn"
            type="button"
            onClick={() => openToolsTab('workflows')}
            className={`h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg font-semibold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'workflows' && layoutMode !== 'terminal'
                ? 'bg-amber-600 text-white border border-amber-400'
                : 'bg-neutral-900 hover:bg-neutral-800 text-amber-300 hover:text-white border border-amber-600/60 hover:border-amber-400'
            }`}
            title="Open Security, Cryptography & Blockchain Workflows"
          >
            <Zap size={14} className={activeTab === 'workflows' && layoutMode !== 'terminal' ? 'text-white shrink-0' : 'text-amber-400 shrink-0'} />
            <span>Workflows</span>
          </button>

          {/* Connect Wallet Button + 1-Click Address Copy */}
          {connectedWallet ? (
            <div className="h-8 sm:h-9 rounded-lg font-semibold text-xs flex items-center bg-emerald-950/80 text-emerald-200 border border-emerald-500/70 overflow-hidden whitespace-nowrap shrink-0">
              <button
                id="header-connect-wallet-btn"
                type="button"
                onClick={() => openWalletModal('connect')}
                className="h-full pl-2.5 sm:pl-3 pr-1.5 py-1 hover:bg-emerald-900/70 flex items-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title={`Connected: ${connectedWallet.address} (${connectedWallet.chainLabel})`}
              >
                <Wallet size={14} className="text-emerald-400 shrink-0" />
                <span className="font-mono tabular-nums">
                  {shortenWalletAddress(connectedWallet.address, 4, 4)}
                </span>
              </button>
              <button
                id="header-copy-wallet-address-btn"
                type="button"
                onClick={() => void handleCopyHeaderWalletAddress()}
                className="h-full px-1.5 hover:bg-emerald-900 text-emerald-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title={
                  headerWalletCopied
                    ? 'Copied wallet address!'
                    : `Copy address (${connectedWallet.address})`
                }
                aria-label={
                  headerWalletCopied ? 'Copied wallet address' : 'Copy connected wallet address'
                }
              >
                {headerWalletCopied ? (
                  <Check size={13} className="text-emerald-400" />
                ) : (
                  <Copy size={13} />
                )}
              </button>
              {connectedWallet.balanceFormatted !== null && (
                <button
                  type="button"
                  onClick={() => openWalletModal('connect')}
                  className="h-full pl-1 pr-2.5 sm:pr-3 py-1 border-l border-emerald-500/35 hover:bg-emerald-900/70 font-mono tabular-nums text-emerald-200 transition-colors cursor-pointer whitespace-nowrap"
                  title={`Connected: ${connectedWallet.address} (${connectedWallet.chainLabel})`}
                >
                  {connectedWallet.balanceFormatted} {connectedWallet.nativeSymbol}
                </button>
              )}
            </div>
          ) : (
            <button
              id="header-connect-wallet-btn"
              type="button"
              onClick={() => openWalletModal('connect')}
              className="h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg font-semibold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 bg-neutral-900 hover:bg-neutral-800 text-emerald-300 border border-emerald-700/60 hover:border-emerald-500"
              title="Connect EVM, Solana, or Bitcoin wallet"
            >
              <Wallet size={14} className="text-emerald-400 shrink-0" />
              <span className="font-mono tabular-nums">Connect Wallet</span>
            </button>
          )}

          {/* Direct 1-Click Transfer Funds Button */}
          <button
            id="header-transfer-funds-btn"
            type="button"
            onClick={() => openWalletModal('transfer')}
            className="h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg font-semibold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-400/70"
            title="Transfer funds via guided MetaMask workflow"
          >
            <Send size={13} className="shrink-0" />
            <span className="hidden xs:inline">Transfer Funds</span>
          </button>

          {/* Quick File Import Hub Button */}
          <button
            id="header-import-btn"
            onClick={() => openImportModal('files')}
            className="h-8 sm:h-9 px-2.5 sm:px-3 py-1 rounded-lg text-indigo-200 bg-indigo-950/70 hover:bg-indigo-600 hover:text-white border border-indigo-600/70 hover:border-indigo-400 font-semibold text-xs flex items-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Import files, folders, pasted text, or raw URLs into Alpine VFS"
          >
            <Upload size={14} className="text-indigo-300 shrink-0" />
            <span className="hidden md:inline">Import</span>
          </button>

          {/* Quick Settings Tab Shortcut */}
          <button
            id="header-settings-btn"
            type="button"
            onClick={() => openToolsTab('settings')}
            className={`h-8 sm:h-9 p-1.5 sm:px-2.5 rounded-lg border transition-colors text-xs flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'settings' && layoutMode !== 'terminal'
                ? 'bg-indigo-600 text-white border-indigo-400'
                : 'text-neutral-300 hover:text-white hover:bg-neutral-900 border-neutral-800'
            }`}
            title="Terminal Themes, Audio & Workspace Reset"
          >
            <Settings size={14} />
            <span className="hidden xl:inline">Settings</span>
          </button>

          {/* Guide / Help Modal */}
          <button 
            id="header-guide-btn"
            onClick={() => setIsHelpOpen(true)}
            className="h-8 sm:h-9 p-1.5 sm:px-2.5 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-900 border border-neutral-800 transition-colors text-xs flex items-center space-x-1 cursor-pointer whitespace-nowrap shrink-0"
            title="User Guide & Shortcuts"
          >
            <HelpCircle size={14} />
            <span className="hidden lg:inline">Guide</span>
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
                    : 'flex-[16] min-h-[320px] lg:flex-1 lg:min-w-[360px] lg:h-full'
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
            onSendTokenTransfer={handleSendTokenTransfer}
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
            onDoubleClick={() => setRightPaneWidth(340)}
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
                    : 'flex-[6] min-h-[120px] w-full lg:shrink-0 lg:h-full'
                }`
          }
          id="right-control-pane"
        >
            {/* Unified Single-Row Navigation Strip + Expand Screen Toggle */}
            <div className="flex items-center gap-1.5 bg-neutral-900 p-1 rounded-xl border border-neutral-800 mb-2 select-none shadow-sm shrink-0">
              <div className="flex flex-wrap items-center gap-1 flex-1 min-w-0">
                {(
                  [
                    {
                      id: 'workflows',
                      label: 'Workflows',
                      icon: Zap,
                      activeClass: 'bg-amber-600 text-white border-amber-400/60',
                      iconClass: 'text-amber-400'
                    },
                    {
                      id: 'bundles',
                      label: 'Bundles',
                      icon: ShieldAlert,
                      activeClass: 'bg-rose-600 text-white border-rose-400/60',
                      iconClass: 'text-rose-400'
                    },
                    {
                      id: 'explorer',
                      label: editorFile ? 'Files •' : 'Files',
                      icon: Folder,
                      activeClass: 'bg-indigo-600 text-white border-indigo-400/60',
                      iconClass: 'text-yellow-400'
                    },
                    {
                      id: 'metrics',
                      label: 'Packages',
                      icon: Package,
                      activeClass: 'bg-indigo-600 text-white border-indigo-400/60',
                      iconClass: 'text-indigo-400'
                    },
                    {
                      id: 'roots',
                      label: 'System',
                      icon: Layers,
                      activeClass: 'bg-emerald-600 text-white border-emerald-400/60',
                      iconClass: 'text-emerald-400'
                    },
                    {
                      id: 'settings',
                      label: 'Settings',
                      icon: Settings,
                      activeClass: 'bg-neutral-700 text-white border-neutral-500/60',
                      iconClass: 'text-neutral-300'
                    }
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`tab-btn-${tab.id}`}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex-1 min-w-[82px] py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border ${
                        isActive
                          ? `${tab.activeClass} shadow-sm`
                          : 'bg-neutral-950/60 text-neutral-300 hover:text-white hover:bg-neutral-800 border-neutral-800'
                      }`}
                    >
                      <Icon size={13} className={isActive ? 'text-white shrink-0' : `${tab.iconClass} shrink-0`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Expand / Split Toggle for Right Tools Panel */}
              <button
                type="button"
                id="right-pane-maximize-btn"
                onClick={() => setLayoutMode(prev => prev === 'tools' ? 'split' : 'tools')}
                className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  layoutMode === 'tools'
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-neutral-950 text-neutral-300 hover:text-white hover:bg-neutral-800 border-neutral-800'
                }`}
                title={layoutMode === 'tools' ? 'Restore Split View' : 'Expand Tools & Files Full Screen'}
              >
                {layoutMode === 'tools' ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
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
                  activeRootId={activeRootId}
                  onRootChange={setActiveRootId}
                  onRequestFormatVfs={() => setIsConfirmFormatOpen(true)}
                  onOpenAbout={() => setIsAboutOpen(true)}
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
      <footer className="border-t border-neutral-800 bg-neutral-950 px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-200 select-none shrink-0" id="app-bottom-bar">
        {/* Left: Environment, CWD & Live CPU/Memory Telemetry */}
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <button 
            onClick={() => setIsRootMenuOpen(true)}
            className="flex items-center space-x-1.5 text-neutral-200 hover:text-emerald-300 bg-neutral-900/80 hover:bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-emerald-600/60 transition-colors cursor-pointer"
            title="Open Root Menu & Environment Switcher"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="font-bold text-emerald-400 text-xs">
              {activeRootId === 'debian12' ? 'ish-debian' : 'ish-alpine'}
            </span>
            <span className="text-neutral-400 font-medium text-[11px]">
              {activeRootId === 'debian12' ? 'v12' : activeRootId === 'alpine314' ? 'v3.14' : 'v3.19'}
            </span>
          </button>

          <button 
            onClick={() => setIsRootMenuOpen(true)}
            className="flex items-center space-x-1 text-neutral-200 hover:text-blue-300 bg-neutral-900/80 hover:bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-blue-600/60 transition-colors cursor-pointer"
            title="Change active directory or manage rootfs"
          >
            <span className="text-neutral-400 font-sans text-[11px]">cwd:</span>
            <span className="text-blue-400 font-bold text-xs truncate max-w-[110px] sm:max-w-none">{cwd}</span>
          </button>

          <span className="hidden md:inline text-neutral-300 font-semibold bg-neutral-900 border border-neutral-800 px-2 py-1 rounded-lg text-[11px] tabular-nums">
            {installedPackages.length} pkgs
          </span>

          <FooterSystemMonitor
            metrics={systemMetrics}
            onRunCommand={handleExecuteCommand}
            onOpenMetrics={() => openToolsTab('metrics')}
          />
        </div>

        {/* Center: Keyboard Shortcuts Legend (Wide Desktop) */}
        <div className="hidden 2xl:flex items-center space-x-2.5 text-[11px] text-neutral-400 font-medium">
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-900 text-neutral-200 font-mono font-semibold px-1.5 py-0.5 rounded border border-neutral-700">↑/↓</kbd>
            <span>History</span>
          </span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-900 text-neutral-200 font-mono font-semibold px-1.5 py-0.5 rounded border border-neutral-700">Tab</kbd>
            <span>Complete</span>
          </span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-900 text-neutral-200 font-mono font-semibold px-1.5 py-0.5 rounded border border-neutral-700">Ctrl+R</kbd>
            <span>Search</span>
          </span>
        </div>

        {/* Right: Quick Action Triggers */}
        <div className="flex items-center space-x-1.5">
          <button
            id="bottom-bar-expand-terminal-btn"
            onClick={() => setLayoutMode(prev => prev === 'terminal' ? 'split' : 'terminal')}
            className={`hidden sm:flex h-8 px-2.5 rounded-lg border font-semibold text-xs transition-colors cursor-pointer items-center space-x-1.5 ${
              layoutMode === 'terminal'
                ? 'bg-indigo-600 text-white border-indigo-400'
                : 'bg-neutral-900 hover:bg-neutral-800 text-indigo-300 hover:text-white border-neutral-800'
            }`}
            title={layoutMode === 'terminal' ? 'Restore Split View' : 'Maximize Terminal Screen'}
          >
            {layoutMode === 'terminal' ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            <span>{layoutMode === 'terminal' ? 'Split Screen' : 'Big Screen'}</span>
          </button>

          <button
            id="bottom-bar-workflows-btn"
            onClick={() => openToolsTab('workflows')}
            className={`h-8 px-2.5 rounded-lg border font-semibold text-xs transition-colors cursor-pointer flex items-center space-x-1.5 ${
              activeTab === 'workflows' && layoutMode !== 'terminal'
                ? 'bg-amber-600 text-white border-amber-400'
                : 'bg-neutral-900 hover:bg-neutral-800 text-amber-300 border-neutral-800'
            }`}
            title="Open Security & Crypto Workflows"
          >
            <Zap size={13} className="text-amber-400" />
            <span>Workflows</span>
          </button>

          <button
            id="bottom-bar-root-menu-btn"
            onClick={() => setIsRootMenuOpen(true)}
            className="h-8 px-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-emerald-300 hover:text-white border border-neutral-800 font-semibold text-xs transition-colors cursor-pointer flex items-center space-x-1.5"
            title="Open Root Environment & Privileges Menu"
          >
            <Shield size={13} className="text-emerald-400" />
            <span className="hidden sm:inline">Root</span>
          </button>

          <button
            id="btn-clear-terminal-buffer"
            onClick={handleClearTerminalBuffer}
            className={`h-8 px-2.5 rounded-lg border font-semibold text-xs transition-colors cursor-pointer flex items-center space-x-1.5 ${
              justCleared 
                ? 'bg-emerald-950 text-emerald-300 border-emerald-500' 
                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border-neutral-800'
            }`}
            title="Clear terminal screen"
          >
            <Trash2 size={13} className={justCleared ? 'text-emerald-400' : 'text-rose-400'} />
            <span className="hidden xs:inline">{justCleared ? 'Cleared!' : 'Clear'}</span>
          </button>

          <button
            onClick={() => handleExecuteCommand('help')}
            className="h-8 px-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 hover:text-white border border-neutral-800 font-mono font-semibold text-xs transition-colors cursor-pointer flex items-center"
            title="Run 'help' in terminal"
          >
            $ help
          </button>
        </div>
      </footer>

      {/* Root Menu & Environment Switcher Modal */}
      <AnimatePresence>
        {isRootMenuOpen && (
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setIsRootMenuOpen(false)}
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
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
                    <p className="text-[11px] text-neutral-400 font-mono mt-0.5">
                      {activeRootId === 'debian12'
                        ? 'Debian 12 Bookworm | Shell: /bin/sh (dash/ash)'
                        : activeRootId === 'alpine314'
                        ? 'Alpine Linux v3.14 | Shell: /bin/sh (busybox ash)'
                        : 'Alpine Linux v3.19 | Shell: /bin/sh (busybox ash)'}
                    </p>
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
                    { id: 'alpine319' as const, name: 'Alpine Linux 3.19.1', desc: 'Default minimal base with busybox & apk' },
                    { id: 'alpine314' as const, name: 'Alpine Linux 3.14.8', desc: 'Legacy compatible Alpine userland' },
                    { id: 'debian12' as const, name: 'Debian 12 Bookworm', desc: 'Emulated Debian minimal userland' }
                  ].map(env => (
                    <div 
                      key={env.id}
                      className={`flex items-center justify-between p-2.5 rounded-xl bg-neutral-950 border text-xs ${
                        activeRootId === env.id ? 'border-emerald-500/70' : 'border-neutral-800 hover:border-neutral-700'
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-neutral-200 flex items-center gap-2">
                          <span>{env.name}</span>
                          {activeRootId === env.id && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/60 font-mono">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-neutral-400">{env.desc}</div>
                      </div>
                      <button
                        onClick={() => {
                          setActiveRootId(env.id);
                          const nowIso = new Date().toISOString();
                          const releaseText =
                            env.id === 'debian12'
                              ? 'Debian GNU/Linux 12 (bookworm)\n'
                              : env.id === 'alpine314'
                              ? '3.14.8\n'
                              : '3.19.1\n';
                          const hostText = env.id === 'debian12' ? 'ish-debian\n' : 'ish-alpine\n';
                          setFs((prev) => {
                            const updatedFs = {
                              ...prev,
                              '/etc/alpine-release': {
                                ...(prev['/etc/alpine-release'] || {
                                  name: 'alpine-release',
                                  type: 'file' as const,
                                  parentPath: '/etc',
                                  path: '/etc/alpine-release',
                                  createdAt: nowIso
                                }),
                                content: releaseText,
                                size: releaseText.length,
                                modifiedAt: nowIso
                              },
                              '/etc/hostname': {
                                ...(prev['/etc/hostname'] || {
                                  name: 'hostname',
                                  type: 'file' as const,
                                  parentPath: '/etc',
                                  path: '/etc/hostname',
                                  createdAt: nowIso
                                }),
                                content: hostText,
                                size: hostText.length,
                                modifiedAt: nowIso
                              }
                            };
                            latestFsRef.current = updatedFs;
                            savePersistedFS(updatedFs);
                            return updatedFs;
                          });
                          handleExecuteCommand(
                            env.id === 'debian12'
                              ? 'echo "Switched active rootfs to Debian 12 Bookworm (files preserved)" && uname -a'
                              : `echo "Switched active rootfs to ${env.name} (files preserved)" && cat /etc/alpine-release`
                          );
                          setIsRootMenuOpen(false);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors shrink-0 ml-2 cursor-pointer ${
                          activeRootId === env.id
                            ? 'bg-emerald-900/70 hover:bg-emerald-800 text-emerald-100 border border-emerald-600/60'
                            : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        }`}
                      >
                        {activeRootId === env.id ? 'Reboot OS' : 'Boot Root'}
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
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setIsConfirmFormatOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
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
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setIsHelpOpen(false)}
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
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

              <div className="pt-3 border-t border-neutral-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setIsHelpOpen(false);
                    setIsAboutOpen(true);
                  }}
                  className="text-xs text-neutral-400 hover:text-neutral-200 flex items-center space-x-1.5 cursor-pointer"
                >
                  <Info size={14} />
                  <span>About iSH Project</span>
                </button>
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
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setIsAboutOpen(false)}
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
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
        mmSdkQrUri={mmSdkQrUri}
        walletError={walletError}
        onConnectProvider={handleConnectWalletProvider}
        onConnectMetaMaskSdk={handleConnectMetaMaskSdk}
        onCancelMetaMaskSdk={handleCancelMetaMaskSdk}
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
        onCreateInAppWallet={handleCreateInAppSigner}
        onImportInAppWallet={handleImportInAppSigner}
        onBroadcastNativeWithKey={handleBroadcastNativeWithKey}
        onBroadcastTokenWithKey={handleBroadcastTokenWithKey}
        onClearSavedLocalSigner={handleClearSavedLocalSigner}
        onSignChallenge={handleSignWalletMessage}
        signing={signingWallet}
        onLogWalletToTerminal={handleLogWalletToTerminal}
        onUseInWorkflows={handleUseConnectedWalletInWorkflows}
        onExecuteCommand={handleExecuteCommand}
        fs={fs}
        setFs={setFs}
        onOpenVfsFile={handleOpenFileInEditor}
      />

      {/* Firebase Google Account & Cloud Sync Modal */}
      <FirebaseAccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        user={firebaseUser}
        authReady={authReady}
        signingIn={signingInGoogle}
        syncing={cloudSyncing}
        lastSyncedAt={lastSyncedAt}
        cloudError={cloudError}
        counts={cloudCounts}
        watchlist={cloudWatchlist}
        activeWalletAddress={connectedWallet?.address}
        onSignInGoogle={handleGoogleSignIn}
        onSignInGoogleRedirect={handleGoogleRedirectSignIn}
        onSignOut={handleFirebaseSignOut}
        onSyncNow={handlePushWorkspaceNow}
        onPullCloud={() => (firebaseUser ? pullWorkspaceFromCloud(firebaseUser) : Promise.resolve())}
        onAddWatchlist={handleAddWatchlistBookmark}
        onRemoveWatchlist={handleRemoveWatchlistBookmark}
        onRunCommand={handleExecuteCommand}
      />
    </div>
  );
}
