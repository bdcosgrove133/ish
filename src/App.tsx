import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { VFileSystem, TerminalTheme } from './types';
import { getPersistedFS, savePersistedFS } from './utils/fs';
import { TERMINAL_THEMES } from './components/Dashboard';
import Terminal from './components/Terminal';
import FileExplorer from './components/FileExplorer';
import Dashboard from './components/Dashboard';
import { 
  Terminal as TermIcon, 
  Folder, 
  Cpu, 
  Settings, 
  Info, 
  X, 
  FileText, 
  Save, 
  BookOpen, 
  Github, 
  Sparkles, 
  HelpCircle,
  Code
} from 'lucide-react';

export default function App() {
  const [cwd, setCwd] = useState('/home/root');
  const [fs, setFs] = useState<VFileSystem>({});
  const [installedPackages, setInstalledPackages] = useState<string[]>(['curl']);
  const [theme, setTheme] = useState<TerminalTheme>(TERMINAL_THEMES[0]);
  const [fontSize, setFontSize] = useState(13);
  
  // App views
  const [activeTab, setActiveTab] = useState<'dashboard' | 'explorer'>('dashboard');
  
  // Visual GUI Editor state
  const [editorFile, setEditorFile] = useState<string | null>(null);
  const [editorContent, setEditorContent] = useState('');

  // Info modal state
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Load initial VFS on mount
  useEffect(() => {
    const loadedFs = getPersistedFS();
    setFs(loadedFs);
  }, []);

  // Pipe GUI commands to Terminal (interacts via appending history & parsing state)
  const [forceExecute, setForceExecute] = useState<string | null>(null);

  const handleExecuteCommand = (cmdStr: string) => {
    // We can simulate command execution by triggering a state change that Terminal component listens to
    // or we can write directly to Terminal if we expose a ref.
    // The easiest and highly reliable React way is using a command stream / temporary event state.
    setForceExecute(cmdStr);
  };

  // Intercept command execution from dashboard triggers
  useEffect(() => {
    if (!forceExecute) return;
    
    // Find the Terminal inputs/elements and execute
    const terminalContainer = document.getElementById('ish-terminal-container');
    if (terminalContainer) {
      // Find the input element inside
      const inputEl = terminalContainer.querySelector('input') as HTMLInputElement;
      if (inputEl) {
        inputEl.value = forceExecute;
        // Dispatch change event to sync state
        const event = new Event('input', { bubbles: true });
        inputEl.dispatchEvent(event);
        
        // Find and submit the form
        const formEl = terminalContainer.querySelector('form') as HTMLFormElement;
        if (formEl) {
          formEl.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
      }
    }
    
    setForceExecute(null);
  }, [forceExecute]);

  const handleOpenFileInEditor = (filename: string, content: string) => {
    setEditorFile(filename);
    setEditorContent(content);
    setActiveTab('explorer');
  };

  const handleSaveEditorFile = () => {
    if (!editorFile) return;

    // Resolve full path of the file
    let path = editorFile;
    if (!editorFile.startsWith('/')) {
      path = cwd === '/' ? `/${editorFile}` : `${cwd}/${editorFile}`;
    }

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
      alert(`File '${editorFile}' saved successfully to VFS!`);
    } else {
      // Create new file
      const updatedNode = {
        name: editorFile,
        type: 'file' as const,
        content: editorContent,
        parentPath: cwd,
        path: path,
        size: editorContent.length,
        createdAt: new Date().toISOString(),
        modifiedAt: new Date().toISOString()
      };
      const updatedFs = { ...fs, [path]: updatedNode };
      
      // Update parent folder children list
      const parentDir = fs[cwd];
      if (parentDir && parentDir.children && !parentDir.children.includes(editorFile)) {
        updatedFs[cwd] = {
          ...parentDir,
          children: [...parentDir.children, editorFile],
          modifiedAt: new Date().toISOString()
        };
      }

      setFs(updatedFs);
      savePersistedFS(updatedFs);
      alert(`New file '${editorFile}' created and saved!`);
    }
  };

  const resetVfsToDefault = () => {
    if (confirm("Are you sure you want to completely format and reset the root filesystem? All custom files will be lost.")) {
      localStorage.removeItem('ish_web_vfs');
      window.location.reload();
    }
  };

  return (
    <div className="flex flex-col h-screen bg-neutral-950 text-neutral-100 font-sans overflow-hidden">
      {/* Header bar */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-neutral-900 bg-neutral-950/80 backdrop-blur select-none">
        <div className="flex items-center space-x-3">
          <div className="bg-indigo-600 p-2 rounded-xl text-white shadow-lg shadow-indigo-500/20 flex items-center justify-center">
            <TermIcon size={18} className="animate-pulse" />
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <span className="font-bold text-sm tracking-tight bg-gradient-to-r from-neutral-100 to-neutral-400 bg-clip-text text-transparent">iSH Web Terminal</span>
              <span className="text-[10px] bg-indigo-950 text-indigo-300 font-bold px-1.5 py-0.5 rounded border border-indigo-900/30">Alpine v3.19</span>
            </div>
            <p className="text-[10px] text-neutral-400">Interactive x86 Alpine Emulator Simulator</p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-3">
          <button 
            onClick={() => setIsHelpOpen(true)}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900 transition-all text-xs flex items-center space-x-1"
            title="Help / FAQ"
          >
            <HelpCircle size={15} />
            <span className="hidden sm:inline">Guide</span>
          </button>
          <button 
            onClick={() => setIsAboutOpen(true)}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900 transition-all text-xs flex items-center space-x-1"
            title="About iSH Project"
          >
            <Info size={15} />
            <span className="hidden sm:inline">About</span>
          </button>
          <button 
            onClick={resetVfsToDefault}
            className="p-1.5 rounded-lg text-rose-500 hover:text-rose-400 hover:bg-rose-950/20 transition-all text-[10px] font-semibold border border-rose-950/40"
            title="Format Drive"
          >
            Format VFS
          </button>
        </div>
      </header>

      {/* Main Workspace Workspace layout */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden p-4 gap-4 bg-[#0a0a0c]">
        {/* Left Side Panel: Interactive Terminal */}
        <div className="flex-1 flex flex-col h-1/2 lg:h-full overflow-hidden" id="left-terminal-pane">
          <Terminal 
            cwd={cwd}
            setCwd={setCwd}
            fs={fs}
            setFs={setFs}
            installedPackages={installedPackages}
            setInstalledPackages={setInstalledPackages}
            theme={theme}
            fontSize={fontSize}
          />
        </div>

        {/* Right Side Panel: System Dashboard & VFS File Explorer Tabs */}
        <div className="w-full lg:w-[420px] xl:w-[480px] h-1/2 lg:h-full flex flex-col overflow-hidden" id="right-control-pane">
          <div className="flex space-x-2 bg-neutral-900 p-1.5 rounded-xl border border-neutral-700/80 mb-3 select-none shadow-sm">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`flex-1 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                activeTab === 'dashboard' 
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30 ring-1 ring-indigo-400/50' 
                  : 'bg-neutral-950/60 text-neutral-200 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
              }`}
            >
              <Cpu size={15} className={activeTab === 'dashboard' ? 'text-white' : 'text-indigo-400'} />
              <span>apk Bundles & Tools</span>
            </button>
            <button
              onClick={() => setActiveTab('explorer')}
              className={`flex-1 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                activeTab === 'explorer' 
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30 ring-1 ring-indigo-400/50' 
                  : 'bg-neutral-950/60 text-neutral-200 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
              }`}
            >
              <Folder size={15} className={activeTab === 'explorer' ? 'text-white' : 'text-yellow-400'} />
              <span>File Explorer {editorFile && '•'}</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {activeTab === 'dashboard' ? (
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
              />
            ) : (
              <div className="flex flex-col h-full space-y-4">
                {/* Visual GUI Code Editor (triggered by file explorer click) */}
                {editorFile && (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-neutral-900 border border-indigo-500/20 rounded-xl p-4 flex flex-col space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                      <div className="flex items-center space-x-2 text-xs font-semibold text-neutral-200">
                        <FileText size={14} className="text-indigo-400" />
                        <span>Editing: {editorFile}</span>
                      </div>
                      <button 
                        onClick={() => setEditorFile(null)}
                        className="text-neutral-500 hover:text-neutral-300 p-0.5 rounded hover:bg-neutral-800"
                        title="Close Editor"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <textarea
                      value={editorContent}
                      onChange={(e) => setEditorContent(e.target.value)}
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-lg p-3 font-mono text-xs text-neutral-100 outline-none focus:border-indigo-500 h-[180px] resize-none"
                      placeholder="Write text file contents..."
                      spellCheck={false}
                    />

                    <div className="flex justify-end space-x-2">
                      <button
                        onClick={() => {
                          const runCmd = `cat << 'EOF' > ${editorFile}\n${editorContent}\nEOF`;
                          handleExecuteCommand(runCmd);
                        }}
                        className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-semibold px-3 py-1.5 rounded-lg text-xs flex items-center space-x-1.5"
                        title="Pipes this code to the CLI shell directly"
                      >
                        <Code size={13} />
                        <span>Pipe to Terminal</span>
                      </button>
                      <button
                        onClick={handleSaveEditorFile}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-3 py-1.5 rounded-lg text-xs flex items-center space-x-1.5"
                      >
                        <Save size={13} />
                        <span>Save VFS File</span>
                      </button>
                    </div>
                  </motion.div>
                )}

                <FileExplorer 
                  cwd={cwd}
                  setCwd={setCwd}
                  fs={fs}
                  setFs={setFs}
                  onOpenFile={handleOpenFileInEditor}
                />
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Bottom Status & Quick Action Bar (High contrast, clearly legible) */}
      <footer className="border-t border-neutral-800 bg-neutral-950 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-200 select-none shrink-0 shadow-lg" id="app-bottom-bar">
        {/* Left: Environment & CWD */}
        <div className="flex items-center space-x-3 font-mono">
          <div className="flex items-center space-x-1.5 text-neutral-200">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-bold text-emerald-400">ish-alpine</span>
            <span className="text-neutral-400 font-medium">v3.19</span>
          </div>

          <span className="text-neutral-700">|</span>

          <div className="flex items-center space-x-1 text-neutral-200">
            <span className="text-neutral-400 font-sans">cwd:</span>
            <span className="text-blue-400 font-bold">{cwd}</span>
          </div>

          <span className="text-neutral-700 hidden sm:inline">|</span>

          <span className="hidden sm:inline text-neutral-200 font-bold bg-neutral-900 border border-neutral-700 px-2.5 py-0.5 rounded text-[11px]">
            {installedPackages.length} packages active
          </span>
        </div>

        {/* Center: Command Shortcuts Legend */}
        <div className="hidden md:flex items-center space-x-3 text-[11px] text-neutral-200 font-medium">
          <span className="text-neutral-400">Shortcuts:</span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-800 text-white font-mono font-bold px-1.5 py-0.5 rounded border border-neutral-600 text-[10px] shadow-sm">↑ / ↓</kbd>
            <span className="text-neutral-200">History</span>
          </span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-800 text-white font-mono font-bold px-1.5 py-0.5 rounded border border-neutral-600 text-[10px] shadow-sm">Tab</kbd>
            <span className="text-neutral-200">Auto-complete</span>
          </span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-800 text-white font-mono font-bold px-1.5 py-0.5 rounded border border-neutral-600 text-[10px] shadow-sm">Ctrl+C</kbd>
            <span className="text-neutral-200">Interrupt</span>
          </span>
          <span className="flex items-center space-x-1">
            <kbd className="bg-neutral-800 text-white font-mono font-bold px-1.5 py-0.5 rounded border border-neutral-600 text-[10px] shadow-sm">Ctrl+L</kbd>
            <span className="text-neutral-200">Clear</span>
          </span>
        </div>

        {/* Right: Quick Action Triggers */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleExecuteCommand('help')}
            className="px-3 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-100 hover:text-white border border-neutral-700 font-bold text-xs transition-colors cursor-pointer shadow-sm"
            title="Runs 'help' in terminal"
          >
            $ help
          </button>
          <button
            onClick={() => setIsHelpOpen(true)}
            className="px-3 py-1 rounded-lg bg-indigo-950 hover:bg-indigo-900 text-indigo-200 hover:text-white border border-indigo-700/80 font-bold text-xs transition-colors cursor-pointer flex items-center space-x-1 shadow-sm"
          >
            <HelpCircle size={13} />
            <span>Guide</span>
          </button>
        </div>
      </footer>

      {/* Guide Help Modal */}
      <AnimatePresence>
        {isHelpOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl"
              id="help-guide-modal"
            >
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center space-x-2 text-indigo-400">
                  <BookOpen size={20} />
                  <h2 className="text-base font-bold text-neutral-100">iSH Terminal User Guide</h2>
                </div>
                <button onClick={() => setIsHelpOpen(false)} className="text-neutral-500 hover:text-neutral-300 p-1 rounded-lg hover:bg-neutral-800">
                  <X size={18} />
                </button>
              </div>

              <div className="text-xs text-neutral-300 space-y-3 leading-relaxed">
                <h3 className="font-bold text-rose-300 text-sm">Cybersecurity & apk Interest Bundles</h3>
                <p>
                  iSH Web Terminal supports one-click interest bundles and CLI meta-packages for ethical security, pentesting, and forensics:
                </p>
                <div className="bg-neutral-950 p-2.5 rounded font-mono text-[11px] text-rose-400 border border-neutral-800 space-y-1">
                  <div>apk add cybersecurity  <span className="text-neutral-500"># Installs nmap, tcpdump, whois, netcat, nikto</span></div>
                  <div>apk add redteam        <span className="text-neutral-500"># Installs hydra, john, aircrack-ng, sqlmap</span></div>
                  <div>apk add forensics      <span className="text-neutral-500"># Installs strace, lsof, binutils, socat</span></div>
                </div>

                <h3 className="font-bold text-indigo-300 text-sm">Package Management (apk)</h3>
                <p>
                  You can also manage individual packages using Alpine apk commands: `apk update`, `apk add &lt;package&gt;`, `apk del &lt;package&gt;`, or `apk info`.
                </p>

                <h3 className="font-bold text-indigo-300 text-sm">File System Manipulation</h3>
                <p>
                  Create, view and organize files with Linux-native CLI operations, which synchronize inside our browser's local VFS:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><span className="font-mono text-indigo-400">ls -la</span>: Displays directory nodes with metadata</li>
                  <li><span className="font-mono text-indigo-400">cd &lt;folder&gt;</span>: Change shell directory</li>
                  <li><span className="font-mono text-indigo-400">mkdir /var/test</span>: Create a folder path</li>
                  <li><span className="font-mono text-indigo-400">echo "hello" &gt; file.txt</span>: Write a file via standard redirection</li>
                </ul>

                <h3 className="font-bold text-indigo-300 text-sm">Keyboard Shortcuts & History</h3>
                <ul className="list-disc pl-5 space-y-1">
                  <li><span className="font-mono text-indigo-400">↑ (Up Arrow)</span> / <span className="font-mono text-indigo-400">↓ (Down Arrow)</span>: Cycle backwards and forwards through previous command history</li>
                  <li><span className="font-mono text-indigo-400">Tab</span>: Auto-complete file and directory names</li>
                  <li><span className="font-mono text-indigo-400">Ctrl+L</span>: Clear screen without wiping command history</li>
                  <li><span className="font-mono text-indigo-400">Ctrl+C</span>: Cancel currently typed command / interrupt</li>
                </ul>

                <h3 className="font-bold text-indigo-300 text-sm">GNU Nano and Python REPL</h3>
                <p>
                  Installing python3 or running nano file lets you boot complete full-screen visual REPL shells directly inside the terminal panel, exactly like terminal apps! Type `quit()` in python to leave, or `Ctrl+X` in nano.
                </p>
              </div>

              <div className="pt-3 border-t border-neutral-800 flex justify-end">
                <button 
                  onClick={() => setIsHelpOpen(false)}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs px-4 py-2 rounded-lg"
                >
                  Got it!
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* About iSH Modal */}
      <AnimatePresence>
        {isAboutOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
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
                This web application simulates the on-screen terminal layouts, apk package management, and virtual file explorer utilities of iSH, providing a responsive environment to learn and test Linux environments in any web browser.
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
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs px-4 py-2 rounded-lg"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
