import React, { useState, useRef } from 'react';
import { VFileSystem, VNode } from '../types';
import { resolveAbsolutePath, createDirNode, createFileNode, deleteNode } from '../utils/fs';
import { Folder, File, Plus, Trash2, FolderPlus, FilePlus, Upload, ChevronRight, ChevronDown, Download, AlertCircle } from 'lucide-react';

interface FileExplorerProps {
  cwd: string;
  setCwd: (cwd: string) => void;
  fs: VFileSystem;
  setFs: React.Dispatch<React.SetStateAction<VFileSystem>>;
  onOpenFile: (filename: string, content: string) => void;
}

export default function FileExplorer({
  cwd,
  setCwd,
  fs,
  setFs,
  onOpenFile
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
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Toggle expansion state of directories in the sidebar
  const toggleExpand = (path: string) => {
    setExpandedDirs(prev => ({ ...prev, [path]: !prev[path] }));
  };

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newItemName.trim();
    if (!name) return;

    if (isCreatingFolder) {
      const res = createDirNode(fs, cwd, name);
      if (res.error) {
        alert(res.error);
      } else {
        setFs(res.fs);
      }
      setIsCreatingFolder(false);
    } else if (isCreatingFile) {
      const res = createFileNode(fs, cwd, name, '');
      if (res.error) {
        alert(res.error);
      } else {
        setFs(res.fs);
      }
      setIsCreatingFile(false);
    }

    setNewItemName('');
  };

  const handleDeleteItem = (path: string, name: string) => {
    if (confirm(`Are you sure you want to delete ${name}?`)) {
      const res = deleteNode(fs, cwd, path, true);
      if (res.error) {
        alert(res.error);
      } else {
        setFs(res.fs);
      }
    }
  };

  // Drag and Drop File Handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const processUploadedFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string || '';
      const res = createFileNode(fs, cwd, file.name, content);
      if (res.error) {
        alert(res.error);
      } else {
        setFs(res.fs);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      processUploadedFile(file);
    }
  };

  const handleManualUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processUploadedFile(e.target.files[0]);
    }
  };

  const downloadFile = (node: VNode) => {
    if (node.type !== 'file') return;
    const blob = new Blob([node.content || ''], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = node.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Recursive tree view renderer
  const renderTree = (path: string) => {
    const node = fs[path];
    if (!node) return null;

    const isDir = node.type === 'dir';
    const isExpanded = expandedDirs[path];
    const isSelected = cwd === path;

    return (
      <div key={path} className="pl-3.5" id={`explorer-node-${node.name}`}>
        <div 
          className={`group flex items-center justify-between py-1 px-1.5 rounded-lg text-xs transition-colors cursor-pointer ${isSelected ? 'bg-indigo-600/25 text-indigo-300 font-semibold' : 'hover:bg-neutral-800/50 text-neutral-300'}`}
          onClick={(e) => {
            e.stopPropagation();
            if (isDir) {
              setCwd(path);
              toggleExpand(path);
            } else {
              onOpenFile(node.name, node.content || '');
            }
          }}
        >
          <div className="flex items-center space-x-2 truncate">
            {isDir ? (
              <span className="text-neutral-500">
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
            ) : (
              <span className="w-3.5"></span>
            )}
            {isDir ? (
              <Folder size={14} className={isSelected ? 'text-indigo-400' : 'text-yellow-500/90'} />
            ) : (
              <File size={14} className="text-indigo-400" />
            )}
            <span className="truncate">{node.name}</span>
          </div>

          <div className="opacity-0 group-hover:opacity-100 flex items-center space-x-1 pl-2 transition-opacity">
            {!isDir && (
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  downloadFile(node);
                }}
                className="p-1 hover:bg-neutral-700 rounded text-neutral-400 hover:text-white"
                title="Download file"
              >
                <Download size={11} />
              </button>
            )}
            {path !== '/' && (
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteItem(path, node.name);
                }}
                className="p-1 hover:bg-rose-950/80 rounded text-neutral-400 hover:text-rose-400"
                title="Delete"
              >
                <Trash2 size={11} />
              </button>
            )}
          </div>
        </div>

        {isDir && isExpanded && node.children && (
          <div className="border-l border-neutral-800 ml-2 mt-1 space-y-0.5">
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
    <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col h-full space-y-4" id="ish-file-explorer">
      {/* Explorer Header */}
      <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
        <div className="flex items-center space-x-2">
          <Folder size={18} className="text-yellow-500" />
          <h3 className="text-sm font-semibold text-neutral-200">VFS File Explorer</h3>
        </div>
        <div className="flex items-center space-x-1">
          <button 
            onClick={() => {
              setIsCreatingFile(false);
              setIsCreatingFolder(prev => !prev);
            }}
            className={`p-1.5 rounded-lg transition-colors ${isCreatingFolder ? 'bg-indigo-600 text-white' : 'hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200'}`}
            title="New Folder"
          >
            <FolderPlus size={15} />
          </button>
          <button 
            onClick={() => {
              setIsCreatingFolder(false);
              setIsCreatingFile(prev => !prev);
            }}
            className={`p-1.5 rounded-lg transition-colors ${isCreatingFile ? 'bg-indigo-600 text-white' : 'hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200'}`}
            title="New File"
          >
            <FilePlus size={15} />
          </button>
        </div>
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

      {/* Sidebar VFS Tree View */}
      <div className="flex-1 overflow-y-auto max-h-[220px] bg-neutral-950/30 border border-neutral-800/40 rounded-xl p-2.5 space-y-1">
        {renderTree('/')}
      </div>

      {/* Drag & Drop File Upload Region */}
      <div 
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border border-dashed rounded-xl p-3 text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-1 ${dragActive ? 'border-indigo-500 bg-indigo-950/20 text-indigo-300' : 'border-neutral-800/80 hover:border-neutral-700 hover:bg-neutral-800/10 text-neutral-400'}`}
        id="drag-upload-container"
      >
        <Upload size={16} className={dragActive ? 'text-indigo-400 animate-bounce' : 'text-neutral-500'} />
        <span className="text-[10px] font-medium block">
          {dragActive ? 'Drop file to upload!' : 'Drag & Drop files here, or click to upload'}
        </span>
        <span className="text-[9px] text-neutral-500 block">
          Files will be imported into {cwd}
        </span>
        <input 
          ref={fileInputRef}
          type="file" 
          onChange={handleManualUpload}
          className="hidden" 
        />
      </div>

      {/* Current Folder content details */}
      <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-700/80 space-y-2 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs text-neutral-200 uppercase font-bold tracking-wider">Directory Details</span>
          <span className="text-xs bg-indigo-950 text-indigo-300 font-bold px-2 py-0.5 rounded border border-indigo-800/80 font-mono">
            {listItems.length} items
          </span>
        </div>
        <div className="text-xs font-mono text-neutral-300 flex items-center">
          <AlertCircle size={13} className="mr-1.5 text-indigo-400 shrink-0" />
          <span>Active Cwd: <span className="text-indigo-300 font-bold">{cwd}</span></span>
        </div>
      </div>
    </div>
  );
}
