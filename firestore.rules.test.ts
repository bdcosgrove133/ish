/**
 * Dirty Dozen Security Test Specification Runner
 * Verifies rule invariants against the 12 adversarial payloads documented in security_spec.md.
 */

export interface AdversarialPayloadCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; emailVerified: boolean } | null;
  targetOwnerId: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Favorite Create',
    collectionPath: 'users/alice/favorites/fav_1',
    operation: 'create',
    auth: null,
    targetOwnerId: 'alice',
    payload: { id: 'fav_1', ownerId: 'alice', name: 'Test', command: 'ls', category: 'custom' },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 2,
    name: 'Unverified Email Bypass',
    collectionPath: 'users/alice',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: false },
    targetOwnerId: 'alice',
    payload: { ownerId: 'alice', themeId: 'classic', fontSize: 15, cwd: '/home/root', installedPackages: ['curl'] },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 3,
    name: 'Cross-User Identity Spoofing',
    collectionPath: 'users/alice/favorites/fav_2',
    operation: 'create',
    auth: { uid: 'bob', emailVerified: true },
    targetOwnerId: 'alice',
    payload: { id: 'fav_2', ownerId: 'bob', name: 'Spoof', command: 'id', category: 'custom' },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection (isAdmin)',
    collectionPath: 'users/alice',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    targetOwnerId: 'alice',
    payload: { ownerId: 'alice', themeId: 'classic', fontSize: 15, cwd: '/home/root', installedPackages: ['curl'], isAdmin: true },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 5,
    name: 'Path ID Poisoning',
    collectionPath: 'users/alice/favorites/bad$id..hack',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    targetOwnerId: 'alice',
    payload: { id: 'bad$id..hack', ownerId: 'alice', name: 'Bad', command: 'ls', category: 'custom' },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 6,
    name: 'Oversized Workspace File Content (>32768 chars)',
    collectionPath: 'users/alice/workspace_files/file_big',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    targetOwnerId: 'alice',
    payload: { id: 'file_big', ownerId: 'alice', path: '/home/root/big.txt', name: 'big.txt', content: 'A'.repeat(40000) },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 7,
    name: 'Unbounded Installed Packages Array',
    collectionPath: 'users/alice',
    operation: 'update',
    auth: { uid: 'alice', emailVerified: true },
    targetOwnerId: 'alice',
    payload: { installedPackages: Array.from({ length: 120 }, (_, i) => `pkg-${i}`) },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 8,
    name: 'Type Confusion on Seed Record',
    collectionPath: 'users/alice/seeds/seed_1',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    targetOwnerId: 'alice',
    payload: { id: 'seed_1', ownerId: 'alice', label: 'Bad', network: 'ethereum', wordCount: '12', encrypted: 'true' },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    collectionPath: 'users/alice/watchlist/watch_1',
    operation: 'create',
    auth: { uid: 'alice', emailVerified: true },
    targetOwnerId: 'alice',
    payload: { id: 'watch_1', ownerId: 'alice', address: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', network: 'ethereum', label: 'Vitalik', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Immutable OwnerId Overwrite on Update',
    collectionPath: 'users/alice/watchlist/watch_1',
    operation: 'update',
    auth: { uid: 'alice', emailVerified: true },
    targetOwnerId: 'alice',
    payload: { ownerId: 'eve', label: 'Hijacked' },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'PII Private Profile Cross-User Read',
    collectionPath: 'users/alice/private/profile',
    operation: 'get',
    auth: { uid: 'bob', emailVerified: true },
    targetOwnerId: 'alice',
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 12,
    name: 'Cross-User Seed Vault List Scrape',
    collectionPath: 'users/alice/seeds',
    operation: 'list',
    auth: { uid: 'bob', emailVerified: true },
    targetOwnerId: 'alice',
    expectedResult: 'PERMISSION_DENIED'
  }
];
