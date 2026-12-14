import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type FieldValue
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType, type User } from '../firebase';
import { FavoriteCommand, FAVORITE_COMMANDS_STORAGE_KEY } from './favoriteCommands';
import { SavedSeedEntry, SEED_VAULT_STORAGE_KEY } from './seedVault';
import { VFileSystem } from '../types';

export const ALLOWED_THEMES = new Set([
  'classic',
  'retro-crt',
  'matrix',
  'dracula',
  'solarized-dark',
  'monokai'
]);

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

// Blueprint volumetric constraints (kept strictly synchronized with firebase-blueprint.json & firestore.rules)
const LIMITS = {
  id: 128,
  cwd: 256,
  packages: 100,
  email: 254,
  displayName: 120,
  photoURL: 512,
  favName: 120,
  favCommand: 4000,
  seedLabel: 120,
  seedNetwork: 64,
  seedPhrase: 600,
  seedCiphertext: 2048,
  seedParam: 128,
  seedPath: 256,
  seedNotes: 1000,
  watchAddress: 128,
  watchNetwork: 64,
  watchChainId: 32,
  watchLabel: 120,
  filePath: 256,
  fileName: 128,
  fileContent: 32768
} as const;

export function sanitizeDocId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, LIMITS.id);
  if (cleaned.length > 0 && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

export interface WatchlistAddress {
  id: string;
  address: string;
  network: string;
  chainId?: string;
  label: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudWorkspaceSnapshot {
  preferences: {
    themeId: string;
    fontSize: number;
    cwd: string;
    installedPackages: string[];
  } | null;
  favorites: FavoriteCommand[];
  seeds: SavedSeedEntry[];
  watchlist: WatchlistAddress[];
  files: Array<{
    id: string;
    path: string;
    name: string;
    content: string;
    updatedAt: string;
  }>;
}

export async function ensureUserWorkspaceAndProfile(
  user: User,
  defaults: {
    themeId: string;
    fontSize: number;
    cwd: string;
    installedPackages: string[];
  }
): Promise<void> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/profile`;

  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const safeTheme = ALLOWED_THEMES.has(defaults.themeId) ? defaults.themeId : 'classic';
  const safeFont = Math.min(24, Math.max(10, Math.round(defaults.fontSize || 15)));
  const safeCwd = clampString(
    defaults.cwd.startsWith('/') ? defaults.cwd : '/home/root',
    LIMITS.cwd,
    '/home/root'
  );
  const safePkgs = Array.from(
    new Set(
      (defaults.installedPackages || [])
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .map((p) => p.slice(0, 64))
    )
  ).slice(0, LIMITS.packages);

  const safeEmail = clampString(user.email || '', LIMITS.email);
  const safeName = clampString(
    user.displayName || user.email?.split('@')[0] || 'iSH User',
    LIMITS.displayName,
    'iSH User'
  );
  const safePhoto =
    typeof user.photoURL === 'string' && user.photoURL.trim().length > 0
      ? clampString(user.photoURL.trim(), LIMITS.photoURL)
      : undefined;

  if (!userSnap.exists()) {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), {
        ownerId: uid,
        themeId: safeTheme,
        fontSize: safeFont,
        cwd: safeCwd,
        installedPackages: safePkgs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      const profilePayload: Record<string, unknown> = {
        ownerId: uid,
        email: safeEmail,
        displayName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      if (safePhoto) {
        profilePayload.photoURL = safePhoto;
      }
      batch.set(doc(db, 'users', uid, 'private', 'profile'), profilePayload);
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
    return;
  }

  // Ensure private profile doc exists / is refreshed cleanly
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (!profileSnap.exists()) {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        email: safeEmail,
        displayName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      if (safePhoto) payload.photoURL = safePhoto;
      await setDoc(doc(db, 'users', uid, 'private', 'profile'), payload);
    } else {
      const prev = profileSnap.data();
      if (prev.email !== safeEmail || prev.displayName !== safeName || (safePhoto && prev.photoURL !== safePhoto)) {
        const patch: Record<string, unknown> = {
          email: safeEmail,
          displayName: safeName,
          updatedAt: serverTimestamp()
        };
        if (safePhoto) patch.photoURL = safePhoto;
        await updateDoc(doc(db, 'users', uid, 'private', 'profile'), patch);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function saveCloudWorkspacePrefs(
  uid: string,
  prefs: {
    themeId: string;
    fontSize: number;
    cwd: string;
    installedPackages: string[];
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      themeId: ALLOWED_THEMES.has(prefs.themeId) ? prefs.themeId : 'classic',
      fontSize: Math.min(24, Math.max(10, Math.round(prefs.fontSize || 15))),
      cwd: clampString(prefs.cwd.startsWith('/') ? prefs.cwd : '/home/root', LIMITS.cwd, '/home/root'),
      installedPackages: Array.from(
        new Set(prefs.installedPackages.filter((p) => typeof p === 'string' && p.length > 0))
      ).slice(0, LIMITS.packages),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function loadCloudWorkspaceSnapshot(uid: string): Promise<CloudWorkspaceSnapshot> {
  let preferences: CloudWorkspaceSnapshot['preferences'] = null;
  try {
    const userDoc = await getDoc(doc(db, 'users', uid));
    if (userDoc.exists()) {
      const data = userDoc.data();
      preferences = {
        themeId: typeof data.themeId === 'string' ? data.themeId : 'classic',
        fontSize: typeof data.fontSize === 'number' ? data.fontSize : 15,
        cwd: typeof data.cwd === 'string' ? data.cwd : '/home/root',
        installedPackages: Array.isArray(data.installedPackages)
          ? data.installedPackages.filter((p): p is string => typeof p === 'string')
          : ['curl']
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  let favorites: FavoriteCommand[] = [];
  const favPath = `users/${uid}/favorites`;
  try {
    const favSnap = await getDocs(
      query(collection(db, favPath), where('ownerId', '==', uid), limit(100))
    );
    favorites = favSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || 'Saved Command'),
        command: String(data.command || ''),
        category: (data.category as FavoriteCommand['category']) || 'custom',
        createdAt:
          typeof data.createdAt?.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString()
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, favPath);
  }

  let seeds: SavedSeedEntry[] = [];
  const seedPath = `users/${uid}/seeds`;
  try {
    const seedSnap = await getDocs(
      query(collection(db, seedPath), where('ownerId', '==', uid), limit(100))
    );
    seeds = seedSnap.docs.map((d) => {
      const data = d.data();
      const createdIso =
        typeof data.createdAt?.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      const updatedIso =
        typeof data.updatedAt?.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : createdIso;
      return {
        id: String(data.id || d.id),
        label: String(data.label || 'Seed Backup'),
        network: String(data.network || 'Multi-Chain'),
        wordCount: typeof data.wordCount === 'number' ? data.wordCount : 12,
        encrypted: Boolean(data.encrypted),
        ...(typeof data.phrase === 'string' ? { phrase: data.phrase } : {}),
        ...(typeof data.ciphertext === 'string' ? { ciphertext: data.ciphertext } : {}),
        ...(typeof data.iv === 'string' ? { iv: data.iv } : {}),
        ...(typeof data.salt === 'string' ? { salt: data.salt } : {}),
        ...(typeof data.sourcePath === 'string' ? { sourcePath: data.sourcePath } : {}),
        ...(typeof data.notes === 'string' ? { notes: data.notes } : {}),
        createdAt: createdIso,
        updatedAt: updatedIso
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, seedPath);
  }

  let watchlist: WatchlistAddress[] = [];
  const watchPath = `users/${uid}/watchlist`;
  try {
    const watchSnap = await getDocs(
      query(collection(db, watchPath), where('ownerId', '==', uid), limit(100))
    );
    watchlist = watchSnap.docs.map((d) => {
      const data = d.data();
      const createdIso =
        typeof data.createdAt?.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      const updatedIso =
        typeof data.updatedAt?.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : createdIso;
      return {
        id: String(data.id || d.id),
        address: String(data.address || ''),
        network: String(data.network || 'Ethereum'),
        ...(typeof data.chainId === 'string' ? { chainId: data.chainId } : {}),
        label: String(data.label || 'Bookmarked Wallet'),
        createdAt: createdIso,
        updatedAt: updatedIso
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, watchPath);
  }

  let files: CloudWorkspaceSnapshot['files'] = [];
  const filesPath = `users/${uid}/workspace_files`;
  try {
    const filesSnap = await getDocs(
      query(collection(db, filesPath), where('ownerId', '==', uid), limit(100))
    );
    files = filesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        path: String(data.path || '/home/root/file.txt'),
        name: String(data.name || 'file.txt'),
        content: String(data.content || ''),
        updatedAt:
          typeof data.updatedAt?.toDate === 'function'
            ? data.updatedAt.toDate().toISOString()
            : new Date().toISOString()
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, filesPath);
  }

  return { preferences, favorites, seeds, watchlist, files };
}

export async function syncFavoriteToCloud(uid: string, fav: FavoriteCommand): Promise<void> {
  const safeId = sanitizeDocId(fav.id, 'fav');
  const docPath = `users/${uid}/favorites/${safeId}`;
  const validCat = ['custom', 'hacking', 'cryptography', 'cryptocurrency'].includes(fav.category)
    ? fav.category
    : 'custom';
  try {
    const ref = doc(db, 'users', uid, 'favorites', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: clampString(fav.name || 'Command', LIMITS.favName, 'Command'),
        command: clampString(fav.command || 'echo', LIMITS.favCommand, 'echo'),
        category: validCat,
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        name: clampString(fav.name || 'Command', LIMITS.favName, 'Command'),
        command: clampString(fav.command || 'echo', LIMITS.favCommand, 'echo'),
        category: validCat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteFavoriteFromCloud(uid: string, favId: string): Promise<void> {
  const safeId = sanitizeDocId(favId, 'fav');
  const docPath = `users/${uid}/favorites/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'favorites', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function syncSeedToCloud(uid: string, seed: SavedSeedEntry): Promise<void> {
  const safeId = sanitizeDocId(seed.id, 'seed');
  const docPath = `users/${uid}/seeds/${safeId}`;
  try {
    const ref = doc(db, 'users', uid, 'seeds', safeId);
    const snap = await getDoc(ref);
    const wordCount = Math.min(48, Math.max(1, Math.round(seed.wordCount || 12)));
    const label = clampString(seed.label || 'Wallet Backup', LIMITS.seedLabel, 'Wallet Backup');
    const network = clampString(seed.network || 'Multi-Chain', LIMITS.seedNetwork, 'Multi-Chain');

    if (snap.exists()) {
      const patch: Record<string, string | number | boolean | FieldValue> = {
        label,
        network,
        wordCount,
        encrypted: Boolean(seed.encrypted),
        updatedAt: serverTimestamp()
      };
      patch.phrase =
        !seed.encrypted && seed.phrase ? clampString(seed.phrase, LIMITS.seedPhrase) : deleteField();
      patch.ciphertext = seed.ciphertext
        ? clampString(seed.ciphertext, LIMITS.seedCiphertext)
        : deleteField();
      patch.iv = seed.iv ? clampString(seed.iv, LIMITS.seedParam) : deleteField();
      patch.salt = seed.salt ? clampString(seed.salt, LIMITS.seedParam) : deleteField();
      patch.sourcePath = seed.sourcePath
        ? clampString(seed.sourcePath, LIMITS.seedPath)
        : deleteField();
      patch.notes = seed.notes ? clampString(seed.notes, LIMITS.seedNotes) : deleteField();
      await updateDoc(ref, patch);
    } else {
      const payload: Record<string, unknown> = {
        id: safeId,
        ownerId: uid,
        label,
        network,
        wordCount,
        encrypted: Boolean(seed.encrypted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      if (!seed.encrypted && seed.phrase) {
        payload.phrase = clampString(seed.phrase, LIMITS.seedPhrase);
      }
      if (seed.ciphertext) payload.ciphertext = clampString(seed.ciphertext, LIMITS.seedCiphertext);
      if (seed.iv) payload.iv = clampString(seed.iv, LIMITS.seedParam);
      if (seed.salt) payload.salt = clampString(seed.salt, LIMITS.seedParam);
      if (seed.sourcePath) payload.sourcePath = clampString(seed.sourcePath, LIMITS.seedPath);
      if (seed.notes) payload.notes = clampString(seed.notes, LIMITS.seedNotes);
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteSeedFromCloud(uid: string, seedId: string): Promise<void> {
  const safeId = sanitizeDocId(seedId, 'seed');
  const docPath = `users/${uid}/seeds/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'seeds', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function saveWatchlistBookmark(
  uid: string,
  input: { address: string; network: string; chainId?: string; label: string }
): Promise<WatchlistAddress> {
  const addr = clampString(input.address.trim(), LIMITS.watchAddress);
  const safeId = sanitizeDocId(`w_${addr.toLowerCase()}`, 'watch');
  const docPath = `users/${uid}/watchlist/${safeId}`;
  const label = clampString(input.label.trim() || addr, LIMITS.watchLabel, addr);
  const network = clampString(input.network.trim() || 'Ethereum', LIMITS.watchNetwork, 'Ethereum');
  const chainId = input.chainId ? clampString(input.chainId.trim(), LIMITS.watchChainId) : undefined;
  try {
    const ref = doc(db, 'users', uid, 'watchlist', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const patch: Record<string, string | FieldValue> = {
        label,
        network,
        updatedAt: serverTimestamp()
      };
      patch.chainId = chainId ? chainId : deleteField();
      await updateDoc(ref, patch);
    } else {
      const payload: Record<string, unknown> = {
        id: safeId,
        ownerId: uid,
        address: addr,
        network,
        label,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      if (chainId) payload.chainId = chainId;
      await setDoc(ref, payload);
    }
    const nowIso = new Date().toISOString();
    return {
      id: safeId,
      address: addr,
      network,
      chainId,
      label,
      createdAt: nowIso,
      updatedAt: nowIso
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteWatchlistBookmark(uid: string, watchId: string): Promise<void> {
  const safeId = sanitizeDocId(watchId, 'watch');
  const docPath = `users/${uid}/watchlist/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'watchlist', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function syncWorkspaceFileToCloud(
  uid: string,
  filePath: string,
  name: string,
  content: string
): Promise<void> {
  const normalizedPath = filePath.startsWith('/') ? filePath : `/${filePath}`;
  if (content.length > LIMITS.fileContent) return;
  const safeId = sanitizeDocId(`file_${normalizedPath}`, 'file');
  const docPath = `users/${uid}/workspace_files/${safeId}`;
  try {
    const ref = doc(db, 'users', uid, 'workspace_files', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        path: clampString(normalizedPath, LIMITS.filePath),
        name: clampString(name || 'file.txt', LIMITS.fileName, 'file.txt'),
        content: clampString(content, LIMITS.fileContent),
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        path: clampString(normalizedPath, LIMITS.filePath),
        name: clampString(name || 'file.txt', LIMITS.fileName, 'file.txt'),
        content: clampString(content, LIMITS.fileContent),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function pushLocalWorkspaceToCloud(
  uid: string,
  params: {
    themeId: string;
    fontSize: number;
    cwd: string;
    installedPackages: string[];
    favorites: FavoriteCommand[];
    seeds: SavedSeedEntry[];
    fs: VFileSystem;
  }
): Promise<{ syncedCount: number }> {
  await saveCloudWorkspacePrefs(uid, {
    themeId: params.themeId,
    fontSize: params.fontSize,
    cwd: params.cwd,
    installedPackages: params.installedPackages
  });

  let syncedCount = 1;
  for (const fav of params.favorites.slice(0, 30)) {
    await syncFavoriteToCloud(uid, fav);
    syncedCount += 1;
  }
  for (const seed of params.seeds.slice(0, 25)) {
    await syncSeedToCloud(uid, seed);
    syncedCount += 1;
  }

  // Sync user dotfiles and /home/root user files (capped <= 25 files, <= 32KB each)
  const userFiles = Object.values(params.fs)
    .filter(
      (node) =>
        node.type === 'file' &&
        (node.path.startsWith('/home/root/') || node.path === '/root/.bashrc') &&
        typeof node.content === 'string' &&
        node.content.length <= LIMITS.fileContent
    )
    .slice(0, 25);

  for (const fileNode of userFiles) {
    await syncWorkspaceFileToCloud(uid, fileNode.path, fileNode.name, fileNode.content || '');
    syncedCount += 1;
  }

  return { syncedCount };
}

export function applyMergedCloudFavorites(cloudFavorites: FavoriteCommand[]): FavoriteCommand[] {
  let local: FavoriteCommand[] = [];
  try {
    const raw = localStorage.getItem(FAVORITE_COMMANDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) local = parsed;
    }
  } catch {}
  const map = new Map<string, FavoriteCommand>();
  local.forEach((f) => map.set(f.id, f));
  cloudFavorites.forEach((f) => map.set(f.id, f));
  const merged = Array.from(map.values());
  try {
    localStorage.setItem(FAVORITE_COMMANDS_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('ish:favorites-updated', { detail: merged }));
  } catch {}
  return merged;
}

export function applyMergedCloudSeeds(cloudSeeds: SavedSeedEntry[]): SavedSeedEntry[] {
  let local: SavedSeedEntry[] = [];
  try {
    const raw = localStorage.getItem(SEED_VAULT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) local = parsed;
    }
  } catch {}
  const map = new Map<string, SavedSeedEntry>();
  local.forEach((s) => map.set(s.id, s));
  cloudSeeds.forEach((s) => map.set(s.id, s));
  const merged = Array.from(map.values());
  try {
    localStorage.setItem(SEED_VAULT_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('ish:seed-vault-updated', { detail: merged }));
  } catch {}
  return merged;
}
