import React, { useState, useRef, useEffect } from 'react';
import { VFileSystem } from '../types';
import {
  ImportConflictPolicy,
  estimateVfsStorageBytes,
  resolveAbsolutePath
} from '../utils/fs';
import {
  StagedImportFile,
  ImportedFileSummary,
  MAX_VFS_RECOMMENDED_BYTES,
  formatByteSize,
  readBrowserFileList,
  readDataTransferFiles,
  importBatchIntoFs,
  inferFilenameFromText,
  fetchUrlAsStagedFile,
  normalizeUrlForRawFetch
} from '../utils/fileImport';
import { readDataFromClipboard, copyDataToClipboard } from '../utils/clipboard';
import {
  Upload,
  FolderUp,
  Clipboard,
  Globe,
  X,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Trash2,
  Terminal as TermIcon,
  Edit3,
  Copy,
  Check,
  Loader2,
  FolderOpen
} from 'lucide-react';

export interface FileImportModalProps {
  isOpen: boolean;
  initialTab?: 'files' | 'paste' | 'url';
  onClose: () => void;
  cwd: string;
  fs: VFileSystem;
  setFs: React.Dispatch<React.SetStateAction<VFileSystem>>;
  onOpenFileInEditor: (filename: string, content: string, fullPath?: string) => void;
  onExecuteCommand: (cmd: string) => void;
  onImportComplete?: (result: {
    destDir: string;
    imported: ImportedFileSummary[];
    skipped: string[];
  }) => void;
}

export default function FileImportModal({
  isOpen,
  initialTab = 'files',
  onClose,
  cwd,
  fs,
  setFs,
  onOpenFileInEditor,
  onExecuteCommand,
  onImportComplete
}: FileImportModalProps) {
  const [activeMode, setActiveMode] = useState<'files' | 'paste' | 'url'>(initialTab);
  const [destDir, setDestDir] = useState<string>(cwd || '/home/root');
  const [conflictPolicy, setConflictPolicy] = useState<ImportConflictPolicy>('overwrite');
  const [autoImportImmediate, setAutoImportImmediate] = useState(true);
  const [dragActive, setDragActive] = useState(false);

  // Staged queue & results
  const [stagedQueue, setStagedQueue] = useState<StagedImportFile[]>([]);
  const [recentImported, setRecentImported] = useState<ImportedFileSummary[]>([]);
  const [skippedList, setSkippedList] = useState<string[]>([]);
  const [importErrors, setImportErrors] = useState<{ name: string; error: string }[]>([]);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  // Paste / Text creation state
  const [pasteFilename, setPasteFilename] = useState('imported.txt');
  const [filenameManuallyEdited, setFilenameManuallyEdited] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  // URL import state
  const [urlInput, setUrlInput] = useState('');
  const [urlFetching, setUrlFetching] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const pasteAreaRef = useRef<HTMLTextAreaElement>(null);
  const latestFsRef = useRef<VFileSystem>(fs);
  latestFsRef.current = fs;

  useEffect(() => {
    if (isOpen) {
      setDestDir(cwd || '/home/root');
      setActiveMode(initialTab);
      setImportErrors([]);
    }
  }, [isOpen, cwd, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const normalizedDestDir = resolveAbsolutePath('/', destDir || cwd || '/home/root');
  const usedBytes = estimateVfsStorageBytes(fs);
  const usedPct = Math.min(100, Math.round((usedBytes / MAX_VFS_RECOMMENDED_BYTES) * 100));

  const quickDirs = Array.from(
    new Set([cwd || '/home/root', '/home/root', '/tmp', '/root', '/etc'])
  );

  const folderInputExtraProps = {
    webkitdirectory: '',
    directory: ''
  } as React.InputHTMLAttributes<HTMLInputElement>;

  const commitStagedFiles = (items: StagedImportFile[], targetDir = normalizedDestDir) => {
    if (items.length === 0) return;

    const result = importBatchIntoFs(latestFsRef.current, targetDir, items, conflictPolicy);
    latestFsRef.current = result.nextFs;
    setFs(result.nextFs);

    if (result.imported.length > 0) {
      setRecentImported((prev) => [...result.imported, ...prev].slice(0, 20));
      onImportComplete?.({
        destDir: targetDir,
        imported: result.imported,
        skipped: result.skipped
      });
    }
    setSkippedList(result.skipped);
    setImportErrors(result.errors);
  };

  const handleIncomingStaged = (
    staged: StagedImportFile[],
    readErrors: { name: string; error: string }[]
  ) => {
    setImportErrors(readErrors);
    if (staged.length === 0) return;

    if (autoImportImmediate) {
      commitStagedFiles(staged);
    } else {
      setStagedQueue((prev) => [...prev, ...staged]);
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const { staged, errors } = await readBrowserFileList(e.target.files);
    e.target.value = '';
    handleIncomingStaged(staged, errors);
  };

  const handleDropZone = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const { staged, errors } = await readDataTransferFiles(e.dataTransfer);
    handleIncomingStaged(staged, errors);
  };

  const handlePasteTextChange = (val: string) => {
    setPasteText(val);
    if (!filenameManuallyEdited) {
      setPasteFilename(inferFilenameFromText(val));
    }
  };

  const handleReadSystemClipboard = async () => {
    const res = await readDataFromClipboard();
    if (res.text) {
      handlePasteTextChange(res.text);
      setPasteNotice(
        res.source === 'system'
          ? `Loaded ${res.text.length} chars from clipboard`
          : `Loaded ${res.text.length} chars from transfer buffer`
      );
      setTimeout(() => setPasteNotice(null), 2200);
    } else {
      pasteAreaRef.current?.focus();
      setPasteNotice('Tap inside box & press Ctrl+V / long-press Paste');
      setTimeout(() => setPasteNotice(null), 2600);
    }
  };

  const handleImportPastedContent = (importNow: boolean) => {
    const cleanName = pasteFilename.trim() || 'imported.txt';
    const item: StagedImportFile = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      name: cleanName.split('/').pop() || cleanName,
      relativePath: cleanName,
      content: pasteText,
      size: pasteText.length,
      isBinary: false,
      source: 'paste'
    };

    setImportErrors([]);
    if (importNow) {
      commitStagedFiles([item]);
      setPasteText('');
      setPasteFilename('imported.txt');
      setFilenameManuallyEdited(false);
    } else {
      setStagedQueue((prev) => [...prev, item]);
      setPasteText('');
      setPasteFilename('imported.txt');
      setFilenameManuallyEdited(false);
    }
  };

  const handleFetchFromUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw || urlFetching) return;

    setUrlFetching(true);
    setImportErrors([]);
    try {
      const stagedItem = await fetchUrlAsStagedFile(raw);
      if (autoImportImmediate) {
        commitStagedFiles([stagedItem]);
      } else {
        setStagedQueue((prev) => [...prev, stagedItem]);
      }
      setUrlInput('');
    } catch (err) {
      setImportErrors([
        {
          name: raw,
          error: err instanceof Error ? err.message : 'Failed to fetch URL'
        }
      ]);
    } finally {
      setUrlFetching(false);
    }
  };

  const handleCopyPath = async (absPath: string) => {
    await copyDataToClipboard(absPath, `VFS Path: ${absPath}`);
    setCopiedPath(absPath);
    setTimeout(() => setCopiedPath((prev) => (prev === absPath ? null : prev)), 1500);
  };

  const previewNormalizedUrl = urlInput.trim() ? normalizeUrlForRawFetch(urlInput) : null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        id="file-import-hub-modal"
        onClick={(e) => e.stopPropagation()}
        className="bg-neutral-900 border border-neutral-700 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-neutral-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-neutral-950 border-b border-neutral-800 shrink-0 gap-3">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-600/20 border border-indigo-500/40 text-indigo-400 shrink-0">
              <Upload size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-neutral-100 truncate">
                Quick File Import Hub
              </h2>
              <p className="text-[11px] text-neutral-400 truncate">
                Drop files or folders, batch upload, paste snippets, or fetch raw URLs into Alpine VFS
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer shrink-0"
            aria-label="Close File Import Hub"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Destination Folder & Options Bar */}
          <div className="bg-neutral-950/90 border border-neutral-800 rounded-xl p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center space-x-1.5">
                <FolderOpen size={13} className="text-yellow-400" />
                <span>Target Directory</span>
              </label>
              <div className="flex items-center space-x-2 text-[11px] font-mono text-neutral-400">
                <span>VFS Space:</span>
                <span
                  className={`font-bold tabular-nums ${
                    usedPct > 85 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {formatByteSize(usedBytes)} / 4.5 MB ({usedPct}%)
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="import-dest-dir-input"
                type="text"
                value={destDir}
                onChange={(e) => setDestDir(e.target.value)}
                placeholder="/home/root"
                className="flex-1 bg-neutral-900 border border-neutral-700 focus:border-indigo-500 rounded-lg px-3 py-1.5 text-xs font-mono text-neutral-100 outline-none"
                spellCheck={false}
              />
              <div className="flex items-center flex-wrap gap-1">
                {quickDirs.map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setDestDir(dir)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono border cursor-pointer transition-colors ${
                      normalizedDestDir === dir
                        ? 'bg-indigo-600 text-white border-indigo-400 font-bold'
                        : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-neutral-700'
                    }`}
                  >
                    {dir === cwd ? `cwd (${dir})` : dir}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-800/80 text-[11px]">
              <div className="flex items-center space-x-1.5">
                <span className="text-neutral-400 font-medium">If file exists:</span>
                {(['overwrite', 'rename', 'skip'] as ImportConflictPolicy[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setConflictPolicy(mode)}
                    className={`px-2 py-0.5 rounded border capitalize cursor-pointer transition-colors ${
                      conflictPolicy === mode
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-600/80 font-semibold'
                        : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200 border-neutral-800'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <label className="flex items-center space-x-2 cursor-pointer select-none text-neutral-300">
                <input
                  type="checkbox"
                  checked={autoImportImmediate}
                  onChange={(e) => setAutoImportImmediate(e.target.checked)}
                  className="accent-indigo-500 rounded cursor-pointer"
                />
                <span>Import immediately on select/drop</span>
              </label>
            </div>
          </div>

          {/* Method Switcher Tabs */}
          <div className="grid grid-cols-3 gap-1.5 bg-neutral-950 p-1 rounded-xl border border-neutral-800 select-none">
            <button
              type="button"
              id="import-tab-files"
              onClick={() => setActiveMode('files')}
              className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer transition-all ${
                activeMode === 'files'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Upload size={14} />
              <span>Files &amp; Folders</span>
            </button>
            <button
              type="button"
              id="import-tab-paste"
              onClick={() => setActiveMode('paste')}
              className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer transition-all ${
                activeMode === 'paste'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Clipboard size={14} />
              <span>Paste / Snippet</span>
            </button>
            <button
              type="button"
              id="import-tab-url"
              onClick={() => setActiveMode('url')}
              className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer transition-all ${
                activeMode === 'url'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-800/70'
              }`}
            >
              <Globe size={14} />
              <span>From URL</span>
            </button>
          </div>

          {/* Active Import Input Area */}
          {activeMode === 'files' && (
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragActive(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragActive(false);
              }}
              onDrop={handleDropZone}
              className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all flex flex-col items-center justify-center space-y-3 ${
                dragActive
                  ? 'border-indigo-400 bg-indigo-950/30 text-indigo-200 scale-[1.01]'
                  : 'border-neutral-700 hover:border-neutral-600 bg-neutral-950/60 text-neutral-300'
              }`}
              id="modal-file-dropzone"
            >
              <div className="p-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-indigo-400">
                <Upload size={26} className={dragActive ? 'animate-bounce' : ''} />
              </div>

              <div className="space-y-1">
                <p className="text-sm font-bold text-neutral-100">
                  {dragActive
                    ? 'Release to import into ' + normalizedDestDir
                    : 'Drag & drop one or many files, or an entire folder'}
                </p>
                <p className="text-xs text-neutral-400">
                  Subfolders are created automatically in{' '}
                  <span className="font-mono text-indigo-300">{normalizedDestDir}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  id="import-select-files-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center space-x-1.5 shadow cursor-pointer"
                >
                  <Upload size={14} />
                  <span>Choose Files</span>
                </button>
                <button
                  type="button"
                  id="import-select-folder-btn"
                  onClick={() => folderInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <FolderUp size={14} className="text-yellow-400" />
                  <span>Choose Folder</span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
                {...folderInputExtraProps}
              />
            </div>
          )}

          {activeMode === 'paste' && (
            <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[180px] flex items-center bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5">
                  <span className="text-[11px] font-mono text-neutral-400 mr-1.5 shrink-0">
                    {normalizedDestDir === '/' ? '/' : `${normalizedDestDir}/`}
                  </span>
                  <input
                    id="import-paste-filename-input"
                    type="text"
                    value={pasteFilename}
                    onChange={(e) => {
                      setPasteFilename(e.target.value);
                      setFilenameManuallyEdited(true);
                    }}
                    placeholder="script.py"
                    className="flex-1 bg-transparent text-xs font-mono font-bold text-indigo-300 outline-none min-w-0"
                    spellCheck={false}
                  />
                </div>

                <button
                  type="button"
                  id="import-read-clipboard-btn"
                  onClick={handleReadSystemClipboard}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Clipboard size={13} />
                  <span>Paste Clipboard</span>
                </button>

                {pasteNotice && (
                  <span className="text-[11px] text-emerald-300 bg-emerald-950/80 border border-emerald-700/60 px-2 py-0.5 rounded">
                    {pasteNotice}
                  </span>
                )}
              </div>

              <textarea
                ref={pasteAreaRef}
                id="import-paste-textarea"
                value={pasteText}
                onChange={(e) => handlePasteTextChange(e.target.value)}
                placeholder="Paste script, JSON, wordlist, config, SSH key, or raw text here (filename auto-detects from content)..."
                className="w-full h-40 bg-neutral-900 border border-neutral-700 focus:border-indigo-500 rounded-xl p-3 font-mono text-xs text-neutral-100 placeholder-neutral-500 outline-none resize-y"
                spellCheck={false}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                  {pasteText.length} chars ({pasteText ? pasteText.split('\n').length : 0} lines)
                </span>
                <div className="flex items-center space-x-2">
                  {!autoImportImmediate && (
                    <button
                      type="button"
                      disabled={!pasteText.trim()}
                      onClick={() => handleImportPastedContent(false)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-100 text-xs font-semibold border border-neutral-600 cursor-pointer"
                    >
                      Add to Queue
                    </button>
                  )}
                  <button
                    type="button"
                    id="import-paste-save-btn"
                    disabled={!pasteText.trim()}
                    onClick={() => handleImportPastedContent(true)}
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Upload size={13} />
                    <span>Import File Now</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeMode === 'url' && (
            <form
              onSubmit={handleFetchFromUrl}
              className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-4 space-y-3"
            >
              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-200 block">
                  Fetch remote text file, raw Gist, or GitHub file link
                </label>
                <p className="text-[11px] text-neutral-400">
                  Standard <span className="font-mono text-neutral-300">github.com/.../blob/...</span> links are automatically rewritten to <span className="font-mono text-indigo-300">raw.githubusercontent.com</span>.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="import-url-input"
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://raw.githubusercontent.com/user/repo/main/script.sh"
                  className="flex-1 bg-neutral-900 border border-neutral-700 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs font-mono text-neutral-100 placeholder-neutral-500 outline-none"
                  spellCheck={false}
                />
                <button
                  type="submit"
                  id="import-url-fetch-btn"
                  disabled={!urlInput.trim() || urlFetching}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer shrink-0"
                >
                  {urlFetching ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Fetching...</span>
                    </>
                  ) : (
                    <>
                      <Globe size={14} />
                      <span>{autoImportImmediate ? 'Fetch & Import' : 'Fetch to Queue'}</span>
                    </>
                  )}
                </button>
              </div>

              {previewNormalizedUrl && previewNormalizedUrl.fetchUrl !== urlInput.trim() && (
                <div className="text-[11px] font-mono text-indigo-300 bg-indigo-950/40 border border-indigo-800/50 rounded-lg px-2.5 py-1.5 truncate">
                  Resolved raw URL: {previewNormalizedUrl.fetchUrl}
                </div>
              )}
            </form>
          )}

          {/* Staged Queue (when manual review mode is active or URL/file staged) */}
          {stagedQueue.length > 0 && (
            <div className="bg-neutral-950 border border-indigo-500/40 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-300">
                  Staged Queue ({stagedQueue.length} ready for {normalizedDestDir})
                </span>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setStagedQueue([])}
                    className="text-[11px] text-neutral-400 hover:text-rose-300 cursor-pointer"
                  >
                    Clear Queue
                  </button>
                  <button
                    type="button"
                    id="import-commit-queue-btn"
                    onClick={() => {
                      const batch = [...stagedQueue];
                      setStagedQueue([]);
                      commitStagedFiles(batch);
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Import All ({stagedQueue.length})
                  </button>
                </div>
              </div>

              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {stagedQueue.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs"
                  >
                    <div className="flex items-center space-x-2 min-w-0">
                      <FileText size={13} className="text-indigo-400 shrink-0" />
                      <input
                        type="text"
                        value={item.relativePath}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStagedQueue((prev) =>
                            prev.map((q) => (q.id === item.id ? { ...q, relativePath: val } : q))
                          );
                        }}
                        className="bg-neutral-950 border border-neutral-700 rounded px-2 py-0.5 font-mono text-xs text-neutral-100 outline-none focus:border-indigo-500 min-w-[140px]"
                      />
                      <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                        {formatByteSize(item.size)}
                      </span>
                      {item.isBinary && (
                        <span className="text-[10px] font-mono bg-amber-950 text-amber-300 border border-amber-700/60 px-1.5 py-0.2 rounded shrink-0">
                          BIN→B64
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setStagedQueue((prev) => prev.filter((q) => q.id !== item.id))}
                      className="p-1 rounded text-neutral-500 hover:text-rose-400 hover:bg-neutral-800 cursor-pointer shrink-0"
                      title="Remove from queue"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Errors */}
          {importErrors.length > 0 && (
            <div className="bg-rose-950/40 border border-rose-700/60 rounded-xl p-3 space-y-1.5 text-xs text-rose-200">
              <div className="flex items-center space-x-1.5 font-bold text-rose-300">
                <AlertTriangle size={14} />
                <span>Import Notice ({importErrors.length})</span>
              </div>
              {importErrors.map((err, idx) => (
                <div key={idx} className="text-[11px] font-mono text-rose-200/90">
                  • {err.name}: {err.error}
                </div>
              ))}
            </div>
          )}

          {/* Skipped notice */}
          {skippedList.length > 0 && (
            <div className="bg-amber-950/40 border border-amber-700/50 rounded-xl p-2.5 text-[11px] text-amber-200 font-mono">
              Skipped existing files ({skippedList.length}): {skippedList.join(', ')}
            </div>
          )}

          {/* Imported Summary with Instant Actions */}
          {recentImported.length > 0 && (
            <div className="bg-emerald-950/20 border border-emerald-700/50 rounded-xl p-3 space-y-2" id="recent-imports-panel">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-1.5 text-xs font-bold text-emerald-300">
                  <CheckCircle2 size={15} />
                  <span>Imported Ready in VFS ({recentImported.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onExecuteCommand(`ls -la ${normalizedDestDir}`);
                    onClose();
                  }}
                  className="text-[11px] font-mono bg-emerald-900/70 hover:bg-emerald-800 text-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-600/60 cursor-pointer"
                >
                  $ ls -la {normalizedDestDir}
                </button>
              </div>

              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {recentImported.map((item, idx) => {
                  const node = fs[item.path];
                  return (
                    <div
                      key={`${item.path}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-neutral-950 border border-neutral-800 text-xs"
                    >
                      <div className="flex items-center space-x-2 min-w-0 flex-1">
                        <FileText size={13} className="text-emerald-400 shrink-0" />
                        <span className="font-mono text-neutral-100 truncate" title={item.path}>
                          {item.path}
                        </span>
                        <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                          {formatByteSize(item.size)}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 shrink-0">
                          {item.action}
                        </span>
                        {item.isBinary && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-800 shrink-0">
                            B64
                          </span>
                        )}
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyPath(item.path)}
                          className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
                          title="Copy VFS path"
                        >
                          {copiedPath === item.path ? (
                            <Check size={11} className="text-emerald-400" />
                          ) : (
                            <Copy size={11} />
                          )}
                          <span>{copiedPath === item.path ? 'Copied' : 'Path'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onExecuteCommand(`cat '${item.path}'`);
                            onClose();
                          }}
                          className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-indigo-300 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
                          title="Display contents in Terminal"
                        >
                          <TermIcon size={11} />
                          <span>cat</span>
                        </button>
                        {node && node.type === 'file' && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenFileInEditor(node.name, node.content || '', node.path);
                              onClose();
                            }}
                            className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
                            title="Open in visual editor"
                          >
                            <Edit3 size={11} />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-neutral-950 border-t border-neutral-800 text-xs shrink-0">
          <span className="text-[11px] text-neutral-400 hidden sm:inline">
            Tip: You can also drop files or folders anywhere over the main app window at any time.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
