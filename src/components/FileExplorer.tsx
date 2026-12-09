import React, { useState, useRef, useMemo, useEffect } from 'react';
import { VFileSystem, VNode } from '../types';
import { createDirNode, createFileNode, deleteNode } from '../utils/fs';
import { copyDataToClipboard } from '../utils/clipboard';
import {
  readBrowserFileList,
  readDataTransferFiles,
  importBatchIntoFs
} from '../utils/fileImport';
import {
  decodeBinaryEnvelopeToBytes,
  detectPreviewFileKind,
  parseVfsBinaryEnvelope
} from '../utils/filePreview';
import FilePreview from './FilePreview';
import {
  collectUserSnippets,
  getConfiguredSnippetFiles,
  toggleCustomSnippetFile,
  ensureUserSnippetsFile,
  upsertSnippetInFile,
  removeSnippetFromFile,
  DEFAULT_SNIPPETS_PATH,
  SnippetKind,
  UserSnippet
} from '../utils/snippets';
import {
  Folder,
  File,
  Plus,
  Trash2,
  FolderPlus,
  FilePlus,
  Upload,
  FolderUp,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Download,
  AlertCircle,
  Search,
  X,
  Copy,
  Check,
  Filter,
  FileText,
  Clipboard,
  Globe,
  Bookmark,
  Play,
  Edit3,
  RotateCcw,
  Terminal as TerminalIcon,
  AlertTriangle,
  Eye,
  Image as ImageIcon,
  KeyRound
} from 'lucide-react';

interface FileExplorerProps {
  cwd: string;
  setCwd: (cwd: string) => void;
  fs: VFileSystem;
  setFs: React.Dispatch<React.SetStateAction<VFileSystem>>;
  onOpenFile: (filename: string, content: string, fullPath?: string) => void;
  onOpenImportModal?: (tab?: 'files' | 'paste' | 'url') => void;
  onExecuteCommand?: (cmd: string) => void;
  onPrefillCommand?: (cmd: string) => void;
  onCloseEditor?: () => void;
  onOpenSeedVault?: () => void;
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let matchIndex = lowerText.indexOf(lowerQ, cursor);
  let key = 0;

  while (matchIndex !== -1) {
    if (matchIndex > cursor) {
      parts.push(text.slice(cursor, matchIndex));
    }
    parts.push(
      <mark
        key={key++}
        className="bg-amber-400/30 text-amber-100 font-bold rounded px-0.5 ring-1 ring-amber-400/50"
      >
        {text.slice(matchIndex, matchIndex + q.length)}
      </mark>
    );
    cursor = matchIndex + q.length;
    matchIndex = lowerText.indexOf(lowerQ, cursor);
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return parts.length > 0 ? parts : text;
}

export default function FileExplorer({
  cwd,
  setCwd,
  fs,
  setFs,
  onOpenFile,
  onOpenImportModal,
  onExecuteCommand,
  onPrefillCommand,
  onCloseEditor,
  onOpenSeedVault
}: FileExplorerProps) {
  const [newItemName, setNewItemName] = useState('');
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({
    '/': true,
    '/home': true,
    '/home/root': true,
    '/etc': false,
    '/var': false
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInContents, setSearchInContents] = useState(false);
  const [filterTreeOnly, setFilterTreeOnly] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [manualSearchOverrides, setManualSearchOverrides] = useState<Record<string, boolean>>({});
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [fsNotice, setFsNotice] = useState<string | null>(null);
  const [previewPath, setPreviewPath] = useState<string | null>(null);

  // User Snippets panel states
  const [configuredSnippetFiles, setConfiguredSnippetFiles] = useState<string[]>(() =>
    getConfiguredSnippetFiles()
  );
  const [snippetsExpanded, setSnippetsExpanded] = useState(true);
  const [isAddingSnippet, setIsAddingSnippet] = useState(false);
  const [newSnippetName, setNewSnippetName] = useState('');
  const [newSnippetCommand, setNewSnippetCommand] = useState('');
  const [newSnippetKind, setNewSnippetKind] = useState<SnippetKind>('alias');
  const [snippetTargetFile, setSnippetTargetFile] = useState<string>(DEFAULT_SNIPPETS_PATH);
  const [macroArgsDraft, setMacroArgsDraft] = useState<Record<string, string>>({});
  const [showSnippetIssues, setShowSnippetIssues] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const latestFsRef = useRef<VFileSystem>(fs);
  latestFsRef.current = fs;

  const trimmedQuery = searchQuery.trim();
  const hasActiveSearch = trimmedQuery.length > 0;

  useEffect(() => {
    const syncConfig = () => setConfiguredSnippetFiles(getConfiguredSnippetFiles());
    window.addEventListener('ish:snippets-config-updated', syncConfig);
    return () => window.removeEventListener('ish:snippets-config-updated', syncConfig);
  }, []);

  const configuredFilesSet = useMemo(
    () => new Set(configuredSnippetFiles),
    [configuredSnippetFiles]
  );

  const collectedSnippets = useMemo(
    () => collectUserSnippets(fs, configuredSnippetFiles),
    [fs, configuredSnippetFiles]
  );

  const effectiveTargetSnippetFile =
    configuredSnippetFiles.includes(snippetTargetFile) &&
    fs[snippetTargetFile]?.type === 'file'
      ? snippetTargetFile
      : collectedSnippets.activeFiles[0] || DEFAULT_SNIPPETS_PATH;

  useEffect(() => {
    if (previewPath && (!fs[previewPath] || fs[previewPath].type !== 'file')) {
      setPreviewPath(null);
    }
  }, [fs, previewPath]);

  const previewNode =
    previewPath && fs[previewPath]?.type === 'file' ? fs[previewPath] : null;

  const showNotice = (msg: string) => {
    setFsNotice(msg);
    setTimeout(() => setFsNotice(prev => (prev === msg ? null : prev)), 2500);
  };

  const handlePreviewFile = (node: VNode) => {
    if (node.type !== 'file') return;
    setPreviewPath(node.path);
    onCloseEditor?.();
  };

  const handleOpenNodeInEditor = (node: VNode) => {
    if (node.type !== 'file') return;
    setPreviewPath(null);
    onOpenFile(node.name, node.content || '', node.path);
  };

  const handleOpenSnippetFile = (targetPath: string) => {
    setPreviewPath(null);
    let workingFs = latestFsRef.current;
    if (targetPath === DEFAULT_SNIPPETS_PATH && !workingFs[DEFAULT_SNIPPETS_PATH]) {
      const ensured = ensureUserSnippetsFile(workingFs, true);
      if (ensured.changed) {
        workingFs = ensured.fs;
        setFs(ensured.fs);
      }
    }
    const node = workingFs[targetPath];
    if (!node || node.type !== 'file') {
      showNotice(`File not found: ${targetPath}`);
      return;
    }
    onOpenFile(node.name, node.content || '', node.path);
  };

  const handleSaveNewSnippet = (e: React.FormEvent) => {
    e.preventDefault();
    const res = upsertSnippetInFile(
      fs,
      effectiveTargetSnippetFile,
      newSnippetName,
      newSnippetCommand,
      newSnippetKind
    );
    if (res.error) {
      showNotice(res.error);
      return;
    }
    setFs(res.fs);
    showNotice(`Saved ${newSnippetKind} '${newSnippetName.trim()}'`);
    setNewSnippetName('');
    setNewSnippetCommand('');
    setIsAddingSnippet(false);
  };

  const handleDeleteSnippet = (snip: UserSnippet) => {
    const res = removeSnippetFromFile(fs, snip.sourcePath, snip.name);
    if (!res.removed) {
      showNotice(`Could not remove '${snip.name}'`);
      return;
    }
    setFs(res.fs);
    showNotice(`Removed shortcut '${snip.name}'`);
  };

  const handleRunSnippet = (snip: UserSnippet) => {
    const key = `${snip.sourcePath}:${snip.name}`;
    const argDraft = (macroArgsDraft[key] || '').trim();
    if (snip.requiresArgs && !argDraft) {
      if (onPrefillCommand) {
        onPrefillCommand(`${snip.name} `);
        showNotice(`Enter args for '${snip.name}' (${snip.argHints.join(' ')}) in terminal`);
      } else {
        showNotice(`Requires args (${snip.argHints.join(' ')})`);
      }
      return;
    }
    const fullCmd = argDraft ? `${snip.name} ${argDraft}` : snip.name;
    if (onExecuteCommand) {
      onExecuteCommand(fullCmd);
    } else if (onPrefillCommand) {
      onPrefillCommand(fullCmd);
    }
  };

  const handleCopyFileContent = async (path: string, node: VNode) => {
    if (node.type !== 'file') return;
    await copyDataToClipboard(node.content || '', `File: ${node.name}`);
    setCopiedPath(path);
    showNotice(`Copied '${node.name}' to transfer buffer`);
    setTimeout(() => setCopiedPath(prev => (prev === path ? null : prev)), 1800);
  };

  // Global DFS index across the entire virtual filesystem preserving visual tree order
  const searchIndex = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    const matches = new Set<string>();
    const contentMatches = new Set<string>();
    const ancestorPaths = new Set<string>();
    const subtreeHasMatch = new Set<string>();
    const orderedMatches: string[] = [];

    if (!q || !fs['/']) {
      return { matches, contentMatches, ancestorPaths, subtreeHasMatch, orderedMatches };
    }

    const visited = new Set<string>();
    const walk = (currentPath: string, ancestors: string[]): boolean => {
      if (visited.has(currentPath)) return false;
      visited.add(currentPath);

      const node = fs[currentPath];
      if (!node) return false;

      const isSeedSmartQuery = q === 'seed' || q === 'seed phrase';
      const seedTermRegex = /(seed|mnemonic|bip39|electrum|recovery phrase)/i;

      const nameOrPathMatch = q.includes('/')
        ? q === '/'
          ? currentPath === '/'
          : currentPath.toLowerCase().includes(q)
        : isSeedSmartQuery
        ? seedTermRegex.test(node.name)
        : node.name.toLowerCase().includes(q);

      const contentMatch =
        !nameOrPathMatch &&
        searchInContents &&
        node.type === 'file' &&
        Boolean(
          node.content &&
            (isSeedSmartQuery
              ? seedTermRegex.test(node.content)
              : node.content.toLowerCase().includes(q))
        );

      const isSelfMatch = nameOrPathMatch || contentMatch;
      if (isSelfMatch) {
        matches.add(currentPath);
        if (contentMatch) contentMatches.add(currentPath);
        orderedMatches.push(currentPath);
        ancestors.forEach(a => ancestorPaths.add(a));
      }

      let hasDescendantMatch = false;
      if (node.type === 'dir' && node.children) {
        const nextAncestors = [...ancestors, currentPath];
        for (const childName of node.children) {
          const childPath = currentPath === '/' ? `/${childName}` : `${currentPath}/${childName}`;
          if (walk(childPath, nextAncestors)) {
            hasDescendantMatch = true;
          }
        }
      }

      if (isSelfMatch || hasDescendantMatch) {
        subtreeHasMatch.add(currentPath);
        return true;
      }
      return false;
    };

    walk('/', []);
    return { matches, contentMatches, ancestorPaths, subtreeHasMatch, orderedMatches };
  }, [fs, trimmedQuery, searchInContents]);

  const activeMatchPath =
    hasActiveSearch && searchIndex.orderedMatches.length > 0
      ? searchIndex.orderedMatches[Math.min(activeMatchIdx, searchIndex.orderedMatches.length - 1)]
      : null;

  // Reset active index and manual collapse overrides whenever the query changes
  useEffect(() => {
    setActiveMatchIdx(0);
    setManualSearchOverrides({});
  }, [trimmedQuery, searchInContents]);

  // Smoothly scroll the currently focused search match into view inside the tree
  useEffect(() => {
    if (!activeMatchPath) return;
    const el = nodeRefs.current[activeMatchPath];
    if (el) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch {
        try {
          el.scrollIntoView();
        } catch {}
      }
    }
  }, [activeMatchPath]);

  const stepMatch = (delta: 1 | -1) => {
    const total = searchIndex.orderedMatches.length;
    if (total === 0) return;
    setActiveMatchIdx(prev => (prev + delta + total) % total);
  };

  // Toggle expansion state of directories in the tree
  const toggleExpand = (path: string) => {
    if (hasActiveSearch) {
      const currentlyExpanded =
        manualSearchOverrides[path] !== undefined
          ? manualSearchOverrides[path]
          : Boolean(expandedDirs[path] || searchIndex.ancestorPaths.has(path));
      setManualSearchOverrides(prev => ({ ...prev, [path]: !currentlyExpanded }));
    } else {
      setExpandedDirs(prev => ({ ...prev, [path]: !prev[path] }));
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setManualSearchOverrides({});
    setActiveMatchIdx(0);
    searchInputRef.current?.focus();
  };

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newItemName.trim();
    if (!name) return;

    if (isCreatingFolder) {
      const res = createDirNode(fs, cwd, name);
      if (res.error) {
        showNotice(res.error);
      } else {
        setFs(res.fs);
      }
      setIsCreatingFolder(false);
    } else if (isCreatingFile) {
      const res = createFileNode(fs, cwd, name, '');
      if (res.error) {
        showNotice(res.error);
      } else {
        setFs(res.fs);
      }
      setIsCreatingFile(false);
    }

    setNewItemName('');
  };

  const handleDeleteItem = (path: string, name: string) => {
    const res = deleteNode(fs, cwd, path, true);
    if (res.error) {
      showNotice(res.error);
    } else {
      setFs(res.fs);
      showNotice(`Removed '${name}'`);
    }
  };

  // Drag and Drop & Batch Multi-File/Folder Upload Handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const commitStagedImports = (
    staged: Awaited<ReturnType<typeof readBrowserFileList>>['staged'],
    readErrors: Awaited<ReturnType<typeof readBrowserFileList>>['errors']
  ) => {
    if (staged.length === 0) {
      if (readErrors.length > 0) {
        showNotice(readErrors[0].error);
      }
      return;
    }

    const res = importBatchIntoFs(latestFsRef.current, cwd, staged, 'overwrite');
    latestFsRef.current = res.nextFs;
    setFs(res.nextFs);

    // Ensure current target directory is expanded so imported nodes are immediately visible
    setExpandedDirs((prev) => ({ ...prev, [cwd]: true }));

    if (res.errors.length > 0 || readErrors.length > 0) {
      const firstErr = readErrors[0]?.error || res.errors[0]?.error;
      showNotice(
        res.imported.length > 0
          ? `Imported ${res.imported.length} item(s); ${firstErr}`
          : firstErr
      );
    } else if (res.imported.length === 1) {
      showNotice(`Imported '${res.imported[0].name}' into ${cwd}`);
    } else {
      showNotice(`Imported ${res.imported.length} files into ${cwd}`);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const { staged, errors } = await readDataTransferFiles(e.dataTransfer);
    commitStagedImports(staged, errors);
  };

  const handleManualUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const { staged, errors } = await readBrowserFileList(e.target.files);
    e.target.value = '';
    commitStagedImports(staged, errors);
  };

  const folderInputExtraProps = {
    webkitdirectory: '',
    directory: ''
  } as React.InputHTMLAttributes<HTMLInputElement>;

  const downloadFile = (node: VNode) => {
    if (node.type !== 'file') return;
    const raw = node.content || '';
    const binaryBytes = decodeBinaryEnvelopeToBytes(raw);
    const envelope = parseVfsBinaryEnvelope(raw);
    const blob = binaryBytes
      ? new Blob([binaryBytes.buffer as ArrayBuffer], {
          type: envelope.mimeType || 'application/octet-stream'
        })
      : new Blob([raw], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = node.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Recursive tree view renderer with live global search highlights
  const renderTree = (path: string) => {
    const node = fs[path];
    if (!node) return null;

    if (hasActiveSearch && filterTreeOnly && !searchIndex.subtreeHasMatch.has(path)) {
      return null;
    }

    const isDir = node.type === 'dir';
    const isExpanded = hasActiveSearch
      ? manualSearchOverrides[path] !== undefined
        ? manualSearchOverrides[path]
        : Boolean(expandedDirs[path] || searchIndex.ancestorPaths.has(path))
      : Boolean(expandedDirs[path]);
    const isSelected = cwd === path;
    const isMatch = hasActiveSearch && searchIndex.matches.has(path);
    const isContentMatch = hasActiveSearch && searchIndex.contentMatches.has(path);
    const isFocusedMatch = isMatch && activeMatchPath === path;
    const hasMatchDescendant = hasActiveSearch && searchIndex.ancestorPaths.has(path);
    const nameContainsQuery = hasActiveSearch && node.name.toLowerCase().includes(trimmedQuery.toLowerCase());
    const isSnippetSource = !isDir && configuredFilesSet.has(path);

    const isPreviewing = !isDir && previewPath === path;
    const fileKind = !isDir
      ? detectPreviewFileKind(node.name, node.content || '').kind
      : null;

    const rowStyleClass = isFocusedMatch
      ? 'bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/80 border-l-2 border-amber-400 font-semibold shadow-sm'
      : isMatch
      ? 'bg-amber-500/12 hover:bg-amber-500/20 text-amber-200 border-l-2 border-amber-400/70 font-medium'
      : isPreviewing
      ? 'bg-indigo-600/20 text-indigo-200 ring-1 ring-indigo-500/50 font-medium'
      : isSelected
      ? 'bg-indigo-600/25 text-indigo-300 font-semibold'
      : hasActiveSearch && !hasMatchDescendant
      ? 'text-neutral-500 hover:bg-neutral-800/40 hover:text-neutral-300'
      : 'hover:bg-neutral-800/50 text-neutral-300';

    const domSafeId = `explorer-node-${path === '/' ? 'root' : path.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    return (
      <div key={path} className={path === '/' ? 'pl-0' : 'pl-3.5'} id={domSafeId}>
        <div
          ref={(el) => {
            nodeRefs.current[path] = el;
          }}
          title={`${path}${!isDir ? ' (click to preview)' : ''}`}
          data-search-match={isMatch ? 'true' : 'false'}
          className={`group flex items-center justify-between py-1 px-1.5 rounded-lg text-xs transition-colors cursor-pointer ${rowStyleClass}`}
          onClick={(e) => {
            e.stopPropagation();
            if (isMatch) {
              const idx = searchIndex.orderedMatches.indexOf(path);
              if (idx !== -1) setActiveMatchIdx(idx);
            }
            if (isDir) {
              setCwd(path);
              toggleExpand(path);
            } else {
              handlePreviewFile(node);
            }
          }}
        >
          <div className="flex items-center space-x-2 truncate min-w-0">
            {isDir ? (
              <span className={isMatch ? 'text-amber-300' : 'text-neutral-500'}>
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
            ) : (
              <span className="w-3.5 shrink-0" />
            )}
            {isDir ? (
              <Folder
                size={14}
                className={
                  isMatch
                    ? 'text-amber-400 shrink-0'
                    : isSelected
                    ? 'text-indigo-400 shrink-0'
                    : 'text-yellow-500/90 shrink-0'
                }
              />
            ) : fileKind === 'image' ? (
              <ImageIcon
                size={14}
                className={
                  isMatch
                    ? 'text-amber-300 shrink-0'
                    : 'text-emerald-400 shrink-0'
                }
              />
            ) : (
              <File
                size={14}
                className={
                  isMatch
                    ? 'text-amber-300 shrink-0'
                    : isSnippetSource
                    ? 'text-fuchsia-400 shrink-0'
                    : 'text-indigo-400 shrink-0'
                }
              />
            )}

            <span className="truncate">
              {isMatch && nameContainsQuery
                ? renderHighlightedText(node.name, trimmedQuery)
                : node.name}
            </span>

            {isSnippetSource && (
              <span className="text-[9px] px-1.5 py-[1px] rounded bg-fuchsia-950/80 text-fuchsia-300 border border-fuchsia-700/60 font-mono shrink-0">
                snippet
              </span>
            )}
            {isMatch && isContentMatch && (
              <span className="text-[9px] px-1.5 py-[1px] rounded bg-amber-900/70 text-amber-200 border border-amber-500/40 font-mono shrink-0">
                in file
              </span>
            )}
            {isMatch && !nameContainsQuery && !isContentMatch && (
              <span className="text-[9px] px-1.5 py-[1px] rounded bg-amber-900/60 text-amber-200 border border-amber-500/40 font-mono shrink-0">
                path
              </span>
            )}
            {!isMatch && hasMatchDescendant && !isExpanded && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" title="Contains search matches" />
            )}
          </div>

          <div
            className={`${
              isMatch || isSnippetSource ? 'opacity-100' : 'opacity-80 sm:opacity-0 group-hover:opacity-100'
            } flex items-center space-x-1 pl-2 transition-opacity shrink-0`}
          >
            {!isDir && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePreviewFile(node);
                  }}
                  className={`p-1 rounded cursor-pointer ${
                    isPreviewing
                      ? 'bg-indigo-950 text-indigo-300'
                      : 'hover:bg-neutral-700 text-neutral-400 hover:text-indigo-300'
                  }`}
                  title="Read-only preview"
                >
                  <Eye size={11} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenNodeInEditor(node);
                  }}
                  className="p-1 hover:bg-neutral-700 rounded text-neutral-400 hover:text-white cursor-pointer"
                  title="Open in full editor"
                >
                  <Edit3 size={11} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const updated = toggleCustomSnippetFile(path);
                    setConfiguredSnippetFiles(updated);
                    showNotice(
                      updated.includes(path)
                        ? `Enabled '${node.name}' as User Snippets source`
                        : `Disabled '${node.name}' as snippet source`
                    );
                  }}
                  className={`p-1 rounded cursor-pointer ${
                    isSnippetSource
                      ? 'bg-fuchsia-950/90 text-fuchsia-300 hover:bg-fuchsia-900'
                      : 'hover:bg-neutral-700 text-neutral-400 hover:text-fuchsia-300'
                  }`}
                  title={
                    isSnippetSource
                      ? 'Disable as User Snippets file'
                      : 'Use file as User Snippets / macro source'
                  }
                >
                  <Bookmark size={11} className={isSnippetSource ? 'fill-fuchsia-400/30' : ''} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopyFileContent(path, node);
                  }}
                  className="p-1 hover:bg-neutral-700 rounded text-neutral-400 hover:text-emerald-300 cursor-pointer"
                  title="Copy file content to transfer buffer"
                >
                  {copiedPath === path ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                </button>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    downloadFile(node);
                  }}
                  className="p-1 hover:bg-neutral-700 rounded text-neutral-400 hover:text-white cursor-pointer"
                  title="Download file"
                >
                  <Download size={11} />
                </button>
              </>
            )}
            {path !== '/' && (
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteItem(path, node.name);
                }}
                className="p-1 hover:bg-rose-950/80 rounded text-neutral-400 hover:text-rose-400 cursor-pointer"
                title="Delete"
              >
                <Trash2 size={11} />
              </button>
            )}
          </div>
        </div>

        {isDir && isExpanded && node.children && (
          <div
            className={`border-l ml-2 mt-1 space-y-0.5 ${
              hasMatchDescendant ? 'border-amber-500/40' : 'border-neutral-800'
            }`}
          >
            {node.children.map(childName => {
              const childPath = path === '/' ? `/${childName}` : `${path}/${childName}`;
              return renderTree(childPath);
            })}
          </div>
        )}
      </div>
    );
  };

  // Get current path nodes to list in detail view
  const currentDirNode = fs[cwd];
  const listItems = currentDirNode?.children || [];

  return (
    <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col h-full space-y-3" id="ish-file-explorer">
      {/* Explorer Header */}
      <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
        <div className="flex items-center space-x-2 min-w-0">
          <Folder size={18} className="text-yellow-500 shrink-0" />
          <h3 className="text-sm font-semibold text-neutral-200 truncate">VFS File Explorer</h3>
          {fsNotice && (
            <span className="text-[11px] bg-indigo-950 text-indigo-200 border border-indigo-700/60 px-2 py-0.5 rounded font-medium truncate">
              {fsNotice}
            </span>
          )}
        </div>
        <div className="flex items-center space-x-1 shrink-0">
          {onOpenImportModal ? (
            <button
              type="button"
              id="explorer-header-import-btn"
              onClick={() => onOpenImportModal('files')}
              className="px-2 py-1 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center space-x-1 shadow-sm cursor-pointer mr-0.5"
              title="Import local files, folders, clipboard snippets, or URLs"
            >
              <Upload size={12} />
              <span>Import</span>
            </button>
          ) : (
            <button
              type="button"
              id="explorer-header-import-btn"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-1 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center space-x-1 shadow-sm cursor-pointer mr-0.5"
              title="Import files into current directory"
            >
              <Upload size={12} />
              <span>Import</span>
            </button>
          )}
          <button 
            onClick={() => {
              setIsCreatingFile(false);
              setIsCreatingFolder(prev => !prev);
            }}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isCreatingFolder ? 'bg-indigo-600 text-white' : 'hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200'}`}
            title="New Folder"
          >
            <FolderPlus size={15} />
          </button>
          <button 
            onClick={() => {
              setIsCreatingFolder(false);
              setIsCreatingFile(prev => !prev);
            }}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isCreatingFile ? 'bg-indigo-600 text-white' : 'hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200'}`}
            title="New File"
          >
            <FilePlus size={15} />
          </button>
        </div>
      </div>

      {/* Global VFS Search Bar */}
      <div className="space-y-2" id="file-explorer-search-bar">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
            <Search size={14} className={hasActiveSearch ? 'text-amber-400' : 'text-neutral-400'} />
          </div>
          <input
            ref={searchInputRef}
            id="file-explorer-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchIndex.orderedMatches.length > 0) {
                e.preventDefault();
                stepMatch(e.shiftKey ? -1 : 1);
              } else if (e.key === 'Escape' && hasActiveSearch) {
                e.preventDefault();
                handleClearSearch();
              }
            }}
            placeholder="Global search across VFS tree (e.g. .md, /etc, apk)..."
            className={`w-full bg-neutral-950 border rounded-xl pl-9 pr-24 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none transition-all font-mono ${
              hasActiveSearch
                ? 'border-amber-500/70 ring-1 ring-amber-500/30'
                : 'border-neutral-700/80 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40'
            }`}
          />

          <div className="absolute inset-y-0 right-0 pr-2 flex items-center space-x-1">
            {hasActiveSearch && (
              <>
                <span
                  id="file-explorer-match-count"
                  className={`text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded border whitespace-nowrap ${
                    searchIndex.orderedMatches.length > 0
                      ? 'bg-amber-950/80 text-amber-300 border-amber-700/60'
                      : 'bg-rose-950/70 text-rose-300 border-rose-800/60'
                  }`}
                >
                  {searchIndex.orderedMatches.length > 0
                    ? `${Math.min(activeMatchIdx + 1, searchIndex.orderedMatches.length)}/${searchIndex.orderedMatches.length}`
                    : '0 matches'}
                </span>
                <button 
                  type="button"
                  onClick={handleClearSearch}
                  className="p-1 rounded text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 cursor-pointer"
                  title="Clear search (Esc)"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Quick Seed Phrase Search & Vault Row */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              id="explorer-find-seeds-btn"
              onClick={() => {
                if (trimmedQuery.toLowerCase() === 'seed' && searchInContents) {
                  handleClearSearch();
                } else {
                  setSearchInContents(true);
                  setFilterTreeOnly(true);
                  setSearchQuery('seed');
                }
              }}
              className={`px-2 py-1 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                trimmedQuery.toLowerCase() === 'seed' && searchInContents
                  ? 'bg-amber-600 text-white border-amber-400'
                  : 'bg-neutral-950 hover:bg-neutral-800 text-amber-300 border-amber-800/60'
              }`}
              title="Search across all VFS file contents for seed phrases, mnemonics, and wallet files"
            >
              <KeyRound size={11} />
              <span>Find Seed Files</span>
            </button>
            {onOpenSeedVault && (
              <button
                type="button"
                id="explorer-seed-vault-btn"
                onClick={onOpenSeedVault}
                className="px-2 py-1 rounded-lg border bg-neutral-950 hover:bg-neutral-800 text-emerald-300 border-emerald-800/60 text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                title="Open Seed Phrase Search & Encrypted Vault"
              >
                <KeyRound size={11} />
                <span>Seed Vault</span>
              </button>
            )}
          </div>
          <span className="text-[10px] text-neutral-500">
            Searches names, paths &amp; file contents
          </span>
        </div>

        {/* Active Search Navigation & Mode Bar (Visible only while searching) */}
        {hasActiveSearch && (
          <div
            className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-neutral-950/80 border border-neutral-800 text-[11px]"
            id="file-explorer-search-controls"
          >
            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={() => stepMatch(-1)}
                disabled={searchIndex.orderedMatches.length === 0}
                className="px-1.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-200 cursor-pointer flex items-center"
                title="Previous match (Shift+Enter)"
                aria-label="Previous match"
              >
                <ChevronUp size={13} />
              </button>
              <button
                type="button"
                onClick={() => stepMatch(1)}
                disabled={searchIndex.orderedMatches.length === 0}
                className="px-1.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-200 cursor-pointer flex items-center"
                title="Next match (Enter)"
                aria-label="Next match"
              >
                <ChevronDown size={13} />
              </button>
              {activeMatchPath ? (
                <span className="font-mono text-[10px] text-amber-300 truncate max-w-[140px] sm:max-w-[200px] pl-1" title={activeMatchPath}>
                  {activeMatchPath}
                </span>
              ) : (
                <span className="text-rose-400 text-[10px] pl-1">No matching nodes</span>
              )}
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={() => setFilterTreeOnly(prev => !prev)}
                className={`px-2 py-0.5 rounded border text-[10px] font-semibold flex items-center space-x-1 whitespace-nowrap cursor-pointer transition-colors ${
                  filterTreeOnly
                    ? 'bg-amber-600/90 text-white border-amber-400'
                    : 'bg-neutral-900 text-neutral-300 hover:text-white border-neutral-700'
                }`}
                title="Toggle between highlighting matches in the full tree or hiding non-matching branches"
              >
                <Filter size={10} />
                <span>{filterTreeOnly ? 'Matches Only' : 'Highlight Tree'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSearchInContents(prev => !prev)}
                className={`px-2 py-0.5 rounded border text-[10px] font-semibold flex items-center space-x-1 whitespace-nowrap cursor-pointer transition-colors ${
                  searchInContents
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-neutral-900 text-neutral-300 hover:text-white border-neutral-700'
                }`}
                title="Include text inside file contents when searching globally"
              >
                <FileText size={10} />
                <span>Contents</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Creation Prompt overlay */}
      {(isCreatingFile || isCreatingFolder) && (
        <form onSubmit={handleCreateItem} className="bg-neutral-800/60 border border-indigo-500/30 p-2.5 rounded-lg space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-300">
            <span>Create New {isCreatingFolder ? 'Folder' : 'File'}</span>
            <button 
              type="button" 
              onClick={() => {
                setIsCreatingFile(false);
                setIsCreatingFolder(false);
              }}
              className="text-neutral-500 hover:text-neutral-300 text-[10px]"
            >
              Cancel
            </button>
          </div>
          <div className="flex space-x-1.5">
            <input
              type="text"
              autoFocus
              required
              placeholder={isCreatingFolder ? 'folder_name' : 'script.py'}
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              className="flex-1 bg-neutral-950 border border-neutral-700/60 rounded px-2 py-1 text-xs text-neutral-200 outline-none focus:border-indigo-500"
            />
            <button 
              type="submit" 
              className="bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1 rounded text-xs text-white font-semibold flex items-center"
            >
              <Plus size={12} />
            </button>
          </div>
        </form>
      )}

      {/* Read-Only Preview Mode (rendered before opening in the full editor) */}
      {previewNode && (
        <FilePreview
          node={previewNode}
          onClose={() => setPreviewPath(null)}
          onOpenInEditor={handleOpenNodeInEditor}
          onCopy={(n) => handleCopyFileContent(n.path, n)}
          onDownload={downloadFile}
          copied={copiedPath === previewNode.path}
        />
      )}

      {/* Main Filesystem Tree View (highlights matching files & folders globally as user types) */}
      <div
        className="flex-1 overflow-y-auto min-h-[180px] bg-neutral-950/30 border border-neutral-800/40 rounded-xl p-2.5 space-y-1"
        id="file-explorer-tree-view"
      >
        {hasActiveSearch && filterTreeOnly && searchIndex.orderedMatches.length === 0 ? (
          <div className="py-8 text-center text-neutral-400 text-xs space-y-2">
            <p>No files or folders matching &ldquo;{trimmedQuery}&rdquo;</p>
            <div className="flex items-center justify-center space-x-2">
              {!searchInContents && (
                <button
                  type="button"
                  onClick={() => setSearchInContents(true)}
                  className="text-[11px] bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1 rounded-lg font-semibold cursor-pointer"
                >
                  Search Inside Files
                </button>
              )}
              <button 
                type="button"
                onClick={handleClearSearch}
                className="text-[11px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-3 py-1 rounded-lg font-semibold cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          </div>
        ) : (
          renderTree('/')
        )}
      </div>

      {/* User Snippets: Persistent Bash Aliases & Parameterized Command Macros */}
      <div
        id="file-explorer-user-snippets"
        className="bg-neutral-950/75 border border-fuchsia-900/40 rounded-xl overflow-hidden shrink-0 shadow-sm"
      >
        {/* Panel Header */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-neutral-900/90 border-b border-neutral-800/80">
          <button
            type="button"
            onClick={() => setSnippetsExpanded(prev => !prev)}
            className="flex items-center space-x-2 min-w-0 text-left cursor-pointer"
          >
            <Bookmark size={14} className="text-fuchsia-400 shrink-0" />
            <span className="text-xs font-bold text-neutral-100 truncate">User Snippets</span>
            <span className="text-[10px] font-mono tabular-nums px-1.5 py-[1px] rounded bg-fuchsia-950/80 text-fuchsia-300 border border-fuchsia-700/60">
              {collectedSnippets.snippets.length}
            </span>
            {snippetsExpanded ? (
              <ChevronUp size={13} className="text-neutral-400 shrink-0" />
            ) : (
              <ChevronDown size={13} className="text-neutral-400 shrink-0" />
            )}
          </button>

          <div className="flex items-center space-x-1 shrink-0">
            {collectedSnippets.issues.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSnippetsExpanded(true);
                  setShowSnippetIssues(prev => !prev);
                }}
                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950/80 text-amber-300 border border-amber-700/60 flex items-center space-x-1 cursor-pointer"
                title="Show snippet file parse warnings"
              >
                <AlertTriangle size={10} />
                <span>{collectedSnippets.issues.length}</span>
              </button>
            )}

            {!fs[DEFAULT_SNIPPETS_PATH] && (
              <button
                type="button"
                id="snippets-restore-btn"
                onClick={() => {
                  const restored = ensureUserSnippetsFile(fs, true);
                  if (restored.changed) {
                    setFs(restored.fs);
                    showNotice('Restored ~/.ish_snippets');
                  }
                }}
                className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[10px] font-semibold flex items-center space-x-1 border border-neutral-700 cursor-pointer"
                title="Restore default ~/.ish_snippets file"
              >
                <RotateCcw size={10} />
                <span>Restore</span>
              </button>
            )}

            <button
              type="button"
              id="snippets-edit-file-btn"
              onClick={() => handleOpenSnippetFile(effectiveTargetSnippetFile)}
              className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-[10px] font-semibold flex items-center space-x-1 border border-neutral-700 cursor-pointer"
              title={`Open ${effectiveTargetSnippetFile} in GUI Editor`}
            >
              <Edit3 size={10} className="text-indigo-400" />
              <span>Edit File</span>
            </button>

            <button
              type="button"
              id="snippets-new-toggle-btn"
              onClick={() => {
                setSnippetsExpanded(true);
                setIsAddingSnippet(prev => !prev);
              }}
              className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center space-x-1 border cursor-pointer ${
                isAddingSnippet
                  ? 'bg-fuchsia-600 text-white border-fuchsia-400'
                  : 'bg-fuchsia-950/80 hover:bg-fuchsia-900 text-fuchsia-200 border-fuchsia-700/70'
              }`}
              title="Define a new bash alias or command macro"
            >
              <Plus size={10} />
              <span>New</span>
            </button>
          </div>
        </div>

        {/* Collapsible Body */}
        {snippetsExpanded && (
          <div className="p-2.5 space-y-2">
            {/* Active Source File Pills */}
            <div className="flex flex-wrap items-center gap-1 text-[10px]">
              <span className="text-neutral-500 font-semibold mr-0.5">Sources:</span>
              {configuredSnippetFiles.map(srcPath => {
                const exists = fs[srcPath]?.type === 'file';
                const shortName = srcPath === DEFAULT_SNIPPETS_PATH ? '~/.ish_snippets' : srcPath.split('/').pop() || srcPath;
                const isTarget = effectiveTargetSnippetFile === srcPath;
                return (
                  <div
                    key={srcPath}
                    className={`inline-flex items-center rounded border px-1.5 py-[1px] font-mono ${
                      exists
                        ? isTarget
                          ? 'bg-fuchsia-950/70 text-fuchsia-200 border-fuchsia-600/70'
                          : 'bg-neutral-900 text-neutral-300 border-neutral-700'
                        : 'bg-neutral-900/50 text-neutral-500 border-neutral-800 border-dashed'
                    }`}
                    title={`${srcPath} (click to set target, double-click to edit)`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSnippetTargetFile(srcPath);
                        if (exists) handleOpenSnippetFile(srcPath);
                      }}
                      className="cursor-pointer hover:underline truncate max-w-[110px]"
                    >
                      {shortName}
                    </button>
                    {srcPath !== DEFAULT_SNIPPETS_PATH && srcPath !== '/root/.bashrc' && (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = toggleCustomSnippetFile(srcPath);
                          setConfiguredSnippetFiles(updated);
                        }}
                        className="ml-1 text-neutral-400 hover:text-rose-300 cursor-pointer"
                        title="Detach custom snippet file"
                      >
                        <X size={9} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Parse Warnings */}
            {showSnippetIssues && collectedSnippets.issues.length > 0 && (
              <div className="rounded-lg bg-amber-950/40 border border-amber-700/50 p-2 space-y-1 text-[10px] font-mono">
                {collectedSnippets.issues.map((iss, idx) => (
                  <button
                    key={`${iss.sourcePath}:${iss.lineNumber}:${idx}`}
                    type="button"
                    onClick={() => handleOpenSnippetFile(iss.sourcePath)}
                    className="w-full text-left text-amber-200 hover:text-white flex items-start justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">
                      <span className="text-amber-400 font-bold">
                        {iss.sourcePath.split('/').pop()}:{iss.lineNumber}
                      </span>{' '}
                      {iss.reason}
                    </span>
                    <span className="text-indigo-300 shrink-0 underline">fix</span>
                  </button>
                ))}
              </div>
            )}

            {/* Inline Create Form */}
            {isAddingSnippet && (
              <form
                id="snippet-create-form"
                onSubmit={handleSaveNewSnippet}
                className="bg-neutral-900/90 border border-fuchsia-600/40 rounded-lg p-2 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center space-x-1">
                    {(['alias', 'macro'] as const).map(k => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setNewSnippetKind(k)}
                        className={`px-2 py-0.5 rounded font-mono font-bold cursor-pointer ${
                          newSnippetKind === k
                            ? 'bg-fuchsia-600 text-white'
                            : 'bg-neutral-950 text-neutral-400 hover:text-neutral-200 border border-neutral-800'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] font-mono text-neutral-400 truncate">
                    → {effectiveTargetSnippetFile}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    required
                    value={newSnippetName}
                    onChange={(e) => setNewSnippetName(e.target.value)}
                    placeholder="name (e.g. scan)"
                    className="bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-xs font-mono text-neutral-100 placeholder-neutral-500 outline-none focus:border-fuchsia-500"
                  />
                  <input
                    type="text"
                    required
                    value={newSnippetCommand}
                    onChange={(e) => setNewSnippetCommand(e.target.value)}
                    placeholder={
                      newSnippetKind === 'macro'
                        ? 'nmap -sV ${1:-localhost}'
                        : 'ls -la /etc'
                    }
                    className="sm:col-span-2 bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-xs font-mono text-neutral-100 placeholder-neutral-500 outline-none focus:border-fuchsia-500"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-neutral-400 truncate">
                    {newSnippetKind === 'macro'
                      ? 'Use $1, $2, ${1:-default}, $@ for args'
                      : 'Simple shortcut alias (appends trailing args)'}
                  </span>
                  <div className="flex items-center space-x-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsAddingSnippet(false)}
                      className="px-2 py-1 rounded text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Parsed Snippets & Macros List */}
            {collectedSnippets.snippets.length === 0 ? (
              <div className="text-center py-3 text-[11px] text-neutral-400 bg-neutral-900/50 rounded-lg border border-neutral-800/70">
                No shortcuts found. Click <strong className="text-neutral-200">+ New</strong> or{' '}
                <strong className="text-neutral-200">Edit File</strong> on ~/.ish_snippets.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                {collectedSnippets.snippets.map(snip => {
                  const snipKey = `${snip.sourcePath}:${snip.name}`;
                  const draftArg = macroArgsDraft[snipKey] || '';
                  return (
                    <div
                      key={snipKey}
                      className="rounded-lg bg-neutral-900/80 border border-neutral-800 hover:border-fuchsia-700/50 px-2.5 py-1.5 space-y-1 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center space-x-1.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-neutral-100 truncate">
                            {snip.name}
                          </span>
                          <span
                            className={`text-[9px] font-mono font-bold px-1.5 py-[1px] rounded border shrink-0 ${
                              snip.kind === 'macro'
                                ? 'bg-fuchsia-950/80 text-fuchsia-300 border-fuchsia-700/60'
                                : 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60'
                            }`}
                          >
                            {snip.kind}
                          </span>
                          {snip.argHints.length > 0 && (
                            <span className="text-[9px] font-mono text-amber-300 bg-amber-950/60 border border-amber-700/40 px-1 py-[1px] rounded shrink-0">
                              {snip.argHints.join(' ')}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center space-x-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRunSnippet(snip)}
                            className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold flex items-center space-x-0.5 cursor-pointer"
                            title={
                              snip.requiresArgs && !draftArg.trim()
                                ? `Prefill '${snip.name}' in terminal`
                                : `Run '${snip.name}' in terminal`
                            }
                          >
                            <Play size={9} className="fill-white" />
                            <span>Run</span>
                          </button>
                          {onPrefillCommand && (
                            <button
                              type="button"
                              onClick={() => {
                                const cmd = draftArg.trim()
                                  ? `${snip.name} ${draftArg.trim()}`
                                  : snip.hasPlaceholders
                                  ? `${snip.name} `
                                  : snip.name;
                                onPrefillCommand(cmd);
                              }}
                              className="p-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white cursor-pointer"
                              title="Insert shortcut into terminal input"
                            >
                              <TerminalIcon size={10} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteSnippet(snip)}
                            className="p-1 rounded hover:bg-rose-950/80 text-neutral-400 hover:text-rose-400 cursor-pointer"
                            title={`Delete '${snip.name}' from ${snip.sourcePath}`}
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      </div>

                      <div className="text-[10px] font-mono text-neutral-400 truncate">
                        <span className="text-neutral-500">→</span> {snip.command}
                      </div>

                      {snip.hasPlaceholders && (
                        <input
                          type="text"
                          value={draftArg}
                          onChange={(e) =>
                            setMacroArgsDraft(prev => ({
                              ...prev,
                              [snipKey]: e.target.value
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleRunSnippet(snip);
                            }
                          }}
                          placeholder={`Args (${snip.argHints.join(' ')}) — press Enter to run`}
                          className="w-full bg-neutral-950 border border-neutral-800 rounded px-2 py-0.5 text-[10px] font-mono text-neutral-200 placeholder-neutral-500 outline-none focus:border-fuchsia-500"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Multi-File, Folder & Quick Paste/URL Upload Region */}
      <div 
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        className={`border border-dashed rounded-xl p-3 text-center transition-all flex flex-col items-center justify-center space-y-2 ${
          dragActive
            ? 'border-indigo-400 bg-indigo-950/30 text-indigo-200'
            : 'border-neutral-700/80 bg-neutral-950/40 text-neutral-300'
        }`}
        id="drag-upload-container"
      >
        <div className="flex items-center space-x-1.5 text-[11px] font-medium">
          <Upload size={14} className={dragActive ? 'text-indigo-400 animate-bounce' : 'text-indigo-400'} />
          <span>
            {dragActive
              ? `Drop files or folders into ${cwd}`
              : `Drag files/folders here → ${cwd}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
          <button
            type="button"
            id="explorer-upload-files-btn"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
          >
            <Upload size={12} />
            <span>Files</span>
          </button>
          <button
            type="button"
            id="explorer-upload-folder-btn"
            onClick={() => folderInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600 text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
          >
            <FolderUp size={12} className="text-yellow-400" />
            <span>Folder</span>
          </button>
          {onOpenImportModal && (
            <>
              <button
                type="button"
                id="explorer-import-paste-btn"
                onClick={() => onOpenImportModal('paste')}
                className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
              >
                <Clipboard size={12} className="text-emerald-400" />
                <span>Paste Text</span>
              </button>
              <button
                type="button"
                id="explorer-import-url-btn"
                onClick={() => onOpenImportModal('url')}
                className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-600 text-[11px] font-semibold flex items-center space-x-1 cursor-pointer"
              >
                <Globe size={12} className="text-indigo-300" />
                <span>URL</span>
              </button>
            </>
          )}
        </div>

        <input 
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleManualUpload}
          className="hidden" 
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          onChange={handleManualUpload}
          className="hidden"
          {...folderInputExtraProps}
        />
      </div>

      {/* Current Folder content details */}
      <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-700/80 space-y-2 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs text-neutral-200 uppercase font-bold tracking-wider">Directory Details</span>
          <span className="text-xs bg-indigo-950 text-indigo-300 font-bold px-2 py-0.5 rounded border border-indigo-800/80 font-mono tabular-nums">
            {listItems.length} items
          </span>
        </div>
        <div className="text-xs font-mono text-neutral-300 flex items-center">
          <AlertCircle size={13} className="mr-1.5 text-indigo-400 shrink-0" />
          <span className="truncate">Active Cwd: <span className="text-indigo-300 font-bold">{cwd}</span></span>
        </div>
      </div>
    </div>
  );
}
