import React, { useMemo, useState } from 'react';
import { VFileSystem } from '../../types';
import {
  SavedSeedEntry,
  SeedScanHit,
  decryptSeedEntry,
  deleteSeedEntryFromVault,
  downloadSeedBackupFile,
  maskSeedPhrase,
  normalizeSeedPhrase,
  saveSeedEntryToVault,
  saveSeedEntryToVfsFile,
  scanWorkspaceForSeedPhrases,
  searchSeedVaultEntries
} from '../../utils/seedVault';
import { copyDataToClipboard } from '../../utils/clipboard';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  X
} from 'lucide-react';

interface SeedVaultTabProps {
  seedEntries: SavedSeedEntry[];
  setSeedEntries: React.Dispatch<React.SetStateAction<SavedSeedEntry[]>>;
  seedScanNonce: number;
  onRescan: () => void;
  fs: VFileSystem;
  setFs: React.Dispatch<React.SetStateAction<VFileSystem>>;
  onOpenVfsFile?: (filename: string, content: string, fullPath?: string) => void;
}

export default function SeedVaultTab({
  seedEntries,
  setSeedEntries,
  seedScanNonce,
  onRescan,
  fs,
  setFs,
  onOpenVfsFile
}: SeedVaultTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [labelInput, setLabelInput] = useState('');
  const [networkInput, setNetworkInput] = useState('Ethereum / EVM');
  const [phraseInput, setPhraseInput] = useState('');
  const [passphraseInput, setPassphraseInput] = useState('');
  const [sourcePathInput, setSourcePathInput] = useState('');
  const [alsoSaveToVfs, setAlsoSaveToVfs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [revealedPhrases, setRevealedPhrases] = useState<Record<string, string>>({});
  const [unlockTargetId, setUnlockTargetId] = useState<string | null>(null);
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const showNotice = (text: string, isError = false) => {
    setNotice({ text, isError });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const filteredSaved = useMemo(
    () => searchSeedVaultEntries(seedEntries, searchQuery),
    [seedEntries, searchQuery]
  );

  const workspaceHits = useMemo(() => {
    void seedScanNonce;
    return scanWorkspaceForSeedPhrases(fs, searchQuery);
  }, [fs, searchQuery, seedScanNonce]);

  const draftStats = useMemo(() => normalizeSeedPhrase(phraseInput), [phraseInput]);

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phraseInput.trim()) return;
    setSaving(true);
    try {
      const { entries, entry } = await saveSeedEntryToVault({
        label: labelInput,
        network: networkInput,
        phrase: phraseInput,
        passphrase: passphraseInput,
        sourcePath: sourcePathInput || undefined
      });
      setSeedEntries(entries);

      let extra = '';
      if (alsoSaveToVfs) {
        const vfsRes = saveSeedEntryToVfsFile(fs, entry);
        if (vfsRes.error) {
          extra = ` (VFS warning: ${vfsRes.error})`;
        } else {
          setFs(vfsRes.fs);
          extra = ` and backed up to ${vfsRes.filePath}`;
        }
      }

      setLabelInput('');
      setPhraseInput('');
      setPassphraseInput('');
      setSourcePathInput('');
      setShowAddForm(false);
      showNotice(`Saved "${entry.label}"${entry.encrypted ? ' (AES-256-GCM)' : ''}${extra}`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to save seed phrase.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleCaptureHit = (hit: SeedScanHit) => {
    setLabelInput(
      hit.sourcePath ? `${hit.sourcePath.split('/').pop() || 'Wallet'} Seed` : 'Terminal Seed Backup'
    );
    setNetworkInput(
      /eth|erc|evm/i.test(hit.sourceLabel)
        ? 'Ethereum / EVM'
        : /sol/i.test(hit.sourceLabel)
        ? 'Solana'
        : 'Bitcoin'
    );
    setPhraseInput(hit.matchedPhrase || hit.previewLine);
    setSourcePathInput(hit.sourcePath || hit.sourceLabel);
    setShowAddForm(true);
  };

  const handleToggleReveal = (entry: SavedSeedEntry) => {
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

  const handleUnlock = async (entry: SavedSeedEntry) => {
    try {
      const plain = await decryptSeedEntry(entry, unlockPassphrase);
      setRevealedPhrases((prev) => ({ ...prev, [entry.id]: plain }));
      setUnlockTargetId(null);
      setUnlockPassphrase('');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Incorrect passphrase.', true);
    }
  };

  const handleCopy = async (entry: SavedSeedEntry) => {
    const plain = entry.encrypted ? revealedPhrases[entry.id] : entry.phrase;
    if (!plain) {
      setUnlockTargetId(entry.id);
      setUnlockPassphrase('');
      showNotice('Unlock this encrypted entry before copying.', true);
      return;
    }
    await copyDataToClipboard(plain, `Seed: ${entry.label}`);
    setCopiedId(entry.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1800);
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div
          id="seed-vault-notice"
          className={`rounded-lg px-3 py-2 text-xs flex items-center justify-between gap-2 border ${
            notice.isError
              ? 'bg-rose-950/50 border-rose-800/60 text-rose-200'
              : 'bg-emerald-950/50 border-emerald-800/60 text-emerald-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Search & Primary Actions */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            id="seed-vault-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved phrases or workspace files…"
            className="w-full bg-neutral-950 border border-neutral-800 focus:border-amber-500 rounded-lg pl-8 pr-3 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            id="seed-vault-rescan-btn"
            onClick={onRescan}
            className="px-3 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw size={12} />
            <span>Rescan</span>
          </button>
          <button
            type="button"
            id="seed-vault-toggle-add-btn"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus size={13} />
            <span>{showAddForm ? 'Cancel' : 'Add Phrase'}</span>
          </button>
        </div>
      </div>

      {/* Add Seed Phrase Form */}
      {showAddForm && (
        <form
          id="seed-vault-add-form"
          onSubmit={(e) => void handleSaveSubmit(e)}
          className="rounded-lg bg-neutral-950 border border-neutral-800 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              id="seed-vault-label-input"
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder="Label (e.g. Main MetaMask)"
              className="bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg px-3 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
            />
            <select
              id="seed-vault-network-select"
              value={networkInput}
              onChange={(e) => setNetworkInput(e.target.value)}
              className="bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg px-3 py-2 text-xs text-neutral-100 outline-none"
            >
              <option value="Ethereum / EVM">Ethereum / EVM</option>
              <option value="Bitcoin">Bitcoin</option>
              <option value="Solana">Solana</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <textarea
            id="seed-vault-phrase-input"
            value={phraseInput}
            onChange={(e) => setPhraseInput(e.target.value)}
            placeholder="Paste 12 or 24 recovery words separated by spaces…"
            rows={2}
            spellCheck={false}
            className="w-full bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400">
            <span className="font-mono tabular-nums">
              {draftStats.wordCount} word{draftStats.wordCount === 1 ? '' : 's'}
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-neutral-300">
              <input
                id="seed-vault-save-vfs-checkbox"
                type="checkbox"
                checked={alsoSaveToVfs}
                onChange={(e) => setAlsoSaveToVfs(e.target.checked)}
                className="accent-amber-500"
              />
              <span>Also save backup file to workspace</span>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="seed-vault-passphrase-input"
              type="password"
              value={passphraseInput}
              onChange={(e) => setPassphraseInput(e.target.value)}
              placeholder="Optional encryption passphrase (AES-256-GCM)"
              className="flex-1 bg-neutral-900 border border-neutral-800 focus:border-amber-500 rounded-lg px-3 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
            />
            <button
              type="submit"
              disabled={saving || !phraseInput.trim()}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save to Vault'}
            </button>
          </div>
        </form>
      )}

      {/* Saved Vault Entries */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-neutral-300">
          Saved locally ({filteredSaved.length})
        </div>

        {filteredSaved.length === 0 ? (
          <div className="py-6 text-center text-xs text-neutral-500 border-t border-b border-neutral-800/80">
            No saved phrases yet. Click Add Phrase to store one locally with optional encryption.
          </div>
        ) : (
          <div className="divide-y divide-neutral-800/80 border-t border-b border-neutral-800/80">
            {filteredSaved.map((entry) => {
              const revealed = revealedPhrases[entry.id];
              const isUnlocking = unlockTargetId === entry.id;
              return (
                <div key={entry.id} className="py-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-neutral-100">
                        <KeyRound size={12} className="text-amber-400 shrink-0" />
                        <span className="truncate">{entry.label}</span>
                        <span className="text-[11px] font-normal text-neutral-500">
                          · {entry.network}
                          {entry.encrypted ? ' · Encrypted' : ''}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-neutral-300 mt-1 break-words">
                        {revealed
                          ? revealed
                          : entry.encrypted
                          ? '•••• •••• •••• •••• (locked)'
                          : maskSeedPhrase(entry.phrase || '')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleReveal(entry)}
                        className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                        title={revealed ? 'Hide phrase' : entry.encrypted ? 'Unlock phrase' : 'Show phrase'}
                      >
                        {revealed ? <EyeOff size={13} /> : entry.encrypted ? <Lock size={13} /> : <Eye size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(entry)}
                        className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                        title="Copy phrase"
                      >
                        {copiedId === entry.id ? (
                          <Check size={13} className="text-emerald-400" />
                        ) : (
                          <Copy size={13} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = saveSeedEntryToVfsFile(fs, entry);
                          if (res.error) showNotice(res.error, true);
                          else {
                            setFs(res.fs);
                            showNotice(`Saved backup to ${res.filePath}`);
                          }
                        }}
                        className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                        title="Save backup to workspace"
                      >
                        <FolderPlus size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadSeedBackupFile(entry)}
                        className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                        title="Download JSON backup"
                      >
                        <Download size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSeedEntries(deleteSeedEntryFromVault(entry.id));
                          showNotice(`Deleted "${entry.label}"`);
                        }}
                        className="p-1.5 rounded-md text-neutral-400 hover:text-rose-300 hover:bg-rose-950/50 cursor-pointer"
                        title="Delete entry"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {isUnlocking && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="password"
                        value={unlockPassphrase}
                        onChange={(e) => setUnlockPassphrase(e.target.value)}
                        placeholder="Enter passphrase to unlock"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleUnlock(entry);
                        }}
                        className="flex-1 bg-neutral-950 border border-neutral-800 focus:border-amber-500 rounded-md px-2.5 py-1.5 text-xs text-neutral-100 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleUnlock(entry)}
                        className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Unlock size={12} />
                        <span>Unlock</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setUnlockTargetId(null)}
                        className="px-2 py-1.5 text-xs text-neutral-400 hover:text-white cursor-pointer"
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

      {/* Workspace Scan Hits */}
      {workspaceHits.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="text-xs font-semibold text-neutral-300">
            Found in workspace files ({workspaceHits.length})
          </div>
          <div className="divide-y divide-neutral-800/80 border-t border-b border-neutral-800/80">
            {workspaceHits.map((hit) => (
              <div key={hit.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-neutral-200 font-medium truncate">
                    <FileText size={12} className="text-neutral-500 shrink-0" />
                    <span className="truncate">{hit.sourceLabel}</span>
                  </div>
                  <div className="font-mono text-[11px] text-neutral-400 truncate mt-0.5">
                    {hit.previewLine}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hit.sourcePath && onOpenVfsFile && (
                    <button
                      type="button"
                      onClick={() => onOpenVfsFile(hit.sourcePath!.split('/').pop() || 'file', hit.previewLine, hit.sourcePath)}
                      className="px-2.5 py-1 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-medium cursor-pointer"
                    >
                      Open
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCaptureHit(hit)}
                    className="px-2.5 py-1 rounded-md bg-amber-600/20 hover:bg-amber-600/30 text-amber-200 border border-amber-700/50 text-[11px] font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
