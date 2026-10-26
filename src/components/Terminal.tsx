import React, { useState, useRef, useEffect } from 'react';
import { HistoryItem, TerminalTheme, VFileSystem, Process } from '../types';
import { parseAndExecuteCommand, ALPINE_LOGO_ASCII, generateProcesses } from '../utils/shell';
import { createFileNode, getNode, resolveAbsolutePath } from '../utils/fs';
import { BUNDLE_ALIASES } from '../utils/bundles';
import { Play, Square, RefreshCw, Clipboard, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, CornerDownLeft } from 'lucide-react';

interface TerminalProps {
  cwd: string;
  setCwd: (cwd: string) => void;
  fs: VFileSystem;
  setFs: React.Dispatch<React.SetStateAction<VFileSystem>>;
  installedPackages: string[];
  setInstalledPackages: React.Dispatch<React.SetStateAction<string[]>>;
  theme: TerminalTheme;
  fontSize: number;
}

export default function Terminal({
  cwd,
  setCwd,
  fs,
  setFs,
  installedPackages,
  setInstalledPackages,
  theme,
  fontSize
}: TerminalProps) {
  const [history, setHistory] = useState<HistoryItem[]>([
    {
      command: 'system_boot',
      output: `iSH Web Terminal v1.0.0 (Alpine Linux 3.19.1)
Type "help" for a list of available commands.
Type "apk update" to update package registries.
`,
      cwd: '/',
      timestamp: new Date().toLocaleTimeString()
    }
  ]);
  const [input, setInput] = useState('');
  const [commandHistory, setCommandHistory] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('ish_web_cmd_history');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return ['uname -a', 'cat /etc/alpine-release', 'help'];
  });
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [draftInput, setDraftInput] = useState<string>('');

  // REPL history tracking
  const [replCommandHistory, setReplCommandHistory] = useState<string[]>([]);
  const [replHistoryIndex, setReplHistoryIndex] = useState<number>(-1);
  const [replDraftInput, setReplDraftInput] = useState<string>('');

  const [ctrlActive, setCtrlActive] = useState(false);
  const [altActive, setAltActive] = useState(false);

  // REPL States
  const [replMode, setReplMode] = useState<'python' | 'js' | 'nano' | 'htop' | null>(null);
  const [replHistory, setReplHistory] = useState<string[]>([]);
  const [replInput, setReplInput] = useState('');
  
  // Python REPL specific
  const [pyVars, setPyVars] = useState<Record<string, number>>({});
  
  // Nano Editor specific
  const [nanoFile, setNanoFile] = useState('untitled.txt');
  const [nanoContent, setNanoContent] = useState('');
  const [nanoStatus, setNanoStatus] = useState('New File');

  // htop Monitor specific
  const [processes, setProcesses] = useState<Process[]>([]);
  const [selectedPid, setSelectedPid] = useState<number>(1205);
  const [cpuUsage, setCpuUsage] = useState(12.4);
  const [ramUsage, setRamUsage] = useState(132.8);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const replInputRef = useRef<HTMLInputElement>(null);
  const nanoTextAreaRef = useRef<HTMLTextAreaElement>(null);

  // Auto scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, replHistory, replMode, nanoStatus]);

  // Focus input on container click
  const focusInput = () => {
    if (replMode === 'nano') {
      nanoTextAreaRef.current?.focus();
    } else if (replMode) {
      replInputRef.current?.focus();
    } else {
      inputRef.current?.focus();
    }
  };

  useEffect(() => {
    focusInput();
  }, [replMode]);

  // htop simulation interval
  useEffect(() => {
    if (replMode !== 'htop') return;
    setProcesses(generateProcesses());
    
    const interval = setInterval(() => {
      setCpuUsage(prev => {
        const delta = (Math.random() - 0.5) * 10;
        return Math.max(2, Math.min(98, +(prev + delta).toFixed(1)));
      });
      setRamUsage(prev => {
        const delta = (Math.random() - 0.5) * 4;
        return Math.max(110, Math.min(480, +(prev + delta).toFixed(1)));
      });
      setProcesses(prev => 
        prev.map(p => {
          if (p.pid === 1205) {
            return { ...p, cpu: +(Math.random() * 8 + 0.5).toFixed(1) };
          }
          if (p.pid === 210 || p.pid === 124) {
            return { ...p, cpu: +(Math.random() * 2).toFixed(1) };
          }
          return p;
        })
      );
    }, 1500);

    return () => clearInterval(interval);
  }, [replMode]);

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const command = input.trim();
    if (!command) return;

    // Execute standard command
    const res = parseAndExecuteCommand(command, cwd, fs, installedPackages);

    // Update package state if we caught "apk add" successfully
    // Update package state if we caught "apk add" successfully (including chained commands)
    if (command.includes('apk add') && !res.isError) {
      const addMatches = command.match(/apk\s+add\s+([^&|;]+)/g);
      if (addMatches) {
        const pkgsToInstall: string[] = [];
        addMatches.forEach(match => {
          const parts = match.trim().split(/\s+/).slice(2).filter(p => !p.startsWith('-'));
          parts.forEach(pkg => {
            const lower = pkg.toLowerCase();
            if (BUNDLE_ALIASES[lower]) {
              pkgsToInstall.push(...BUNDLE_ALIASES[lower]);
            } else {
              pkgsToInstall.push(pkg);
            }
          });
        });
        pkgsToInstall.forEach(pkg => {
          if (!installedPackages.includes(pkg)) {
            setInstalledPackages(prev => Array.from(new Set([...prev, pkg])));
          }
        });
      }
    } else if (command.includes('apk del') && !res.isError) {
      const delMatches = command.match(/apk\s+del\s+([^&|;]+)/g);
      if (delMatches) {
        delMatches.forEach(match => {
          const parts = match.trim().split(/\s+/).slice(2).filter(p => !p.startsWith('-'));
          parts.forEach(pkg => {
            setInstalledPackages(prev => prev.filter(p => p !== pkg));
          });
        });
      }
    }

    if (res.isClear) {
      setHistory([]);
    } else {
      setHistory(prev => [
        ...prev,
        {
          command,
          output: res.output,
          cwd,
          timestamp: new Date().toLocaleTimeString(),
          isError: res.isError
        }
      ]);
    }

    if (res.newCwd) {
      setCwd(res.newCwd);
    }
    if (res.newFs) {
      setFs(res.newFs);
    }

    if (res.launchRepl) {
      setReplMode(res.launchRepl);
      setReplHistory([]);
      
      if (res.launchRepl === 'nano') {
        const filename = res.nanoTarget || 'untitled.txt';
        setNanoFile(filename);
        const absPath = resolveAbsolutePath(cwd, filename);
        const node = getNode(fs, absPath);
        if (node && node.type === 'file') {
          setNanoContent(node.content || '');
          setNanoStatus(`Opened '${filename}' (${node.size} bytes)`);
        } else {
          setNanoContent('');
          setNanoStatus(`New File: '${filename}'`);
        }
      } else if (res.launchRepl === 'python') {
        setReplHistory([
          'Python 3.11.5 (default, Aug 24 2023, 12:23:45)',
          '[GCC 12.2.1 20220924] on linux',
          'Type "help", "copyright", "credits" or "license" for more information.'
        ]);
      } else if (res.launchRepl === 'js') {
        setReplHistory([
          'Welcome to iSH Node REPL (V8 v12.4.254.14-node.9)',
          'Type ".exit" or "exit" to exit.'
        ]);
      }
    }

    // Save to command history (avoid consecutive duplicates)
    setCommandHistory(prev => {
      const updated = prev.length > 0 && prev[prev.length - 1] === command ? prev : [...prev, command];
      try {
        localStorage.setItem('ish_web_cmd_history', JSON.stringify(updated.slice(-100)));
      } catch {}
      return updated;
    });

    setInput('');
    setHistoryIndex(-1);
    setDraftInput('');
    setCtrlActive(false);
    setAltActive(false);
  };

  const handleReplSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const line = replInput.trim();
    if (!line) {
      setReplHistory(prev => [...prev, '>>> ']);
      return;
    }

    setReplHistory(prev => [...prev, `${replMode === 'python' ? '>>>' : '>'} ${replInput}`]);

    if (replMode === 'python') {
      if (line === 'quit()' || line === 'exit()') {
        setReplMode(null);
        setReplInput('');
        setReplHistoryIndex(-1);
        setReplDraftInput('');
        return;
      }

      // Simple math / variable parser for Python REPL
      let out = '';
      try {
        if (line === 'help') {
          out = 'Type math expressions or variable assignments, e.g. x = 5, x + 10. Type exit() to quit.';
        } else if (line.includes('=')) {
          const parts = line.split('=');
          const varName = parts[0].trim();
          const expr = parts[1].trim();
          
          // Basic sanitize & evaluate mathematical expression
          const sanitizedExpr = expr.replace(/[a-zA-Z_]+/g, (m) => pyVars[m] !== undefined ? String(pyVars[m]) : '0');
          // Safe eval for arithmetic
          const val = Function(`"use strict"; return (${sanitizedExpr})`)();
          
          if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(varName)) {
            setPyVars(prev => ({ ...prev, [varName]: val }));
            out = '';
          } else {
            out = 'SyntaxError: invalid syntax';
          }
        } else {
          // evaluate expression
          const sanitizedExpr = line.replace(/[a-zA-Z_]+/g, (m) => {
            if (m === 'print') return 'console.log';
            return pyVars[m] !== undefined ? String(pyVars[m]) : m;
          });
          
          if (sanitizedExpr.startsWith('print(') && sanitizedExpr.endsWith(')')) {
            const inner = sanitizedExpr.substring(6, sanitizedExpr.length - 1);
            const val = Function(`"use strict"; return (${inner})`)();
            out = String(val);
          } else {
            const val = Function(`"use strict"; return (${sanitizedExpr})`)();
            out = val !== undefined ? String(val) : '';
          }
        }
      } catch (err) {
        out = `NameError: name is not defined or syntax is invalid`;
      }
      if (out) setReplHistory(prev => [...prev, out]);
    } else if (replMode === 'js') {
      if (line === '.exit' || line === 'exit') {
        setReplMode(null);
        setReplInput('');
        setReplHistoryIndex(-1);
        setReplDraftInput('');
        return;
      }

      let out = '';
      try {
        const res = Function(`"use strict"; return (${line})`)();
        out = res !== undefined ? String(res) : 'undefined';
      } catch (err: any) {
        out = `Error: ${err.message}`;
      }
      setReplHistory(prev => [...prev, out]);
    }

    setReplCommandHistory(prev => {
      return prev.length > 0 && prev[prev.length - 1] === line ? prev : [...prev, line];
    });

    setReplInput('');
    setReplHistoryIndex(-1);
    setReplDraftInput('');
  };

  // Auto-complete based on current folder files
  const triggerTabCompletion = () => {
    const parentNode = getNode(fs, cwd);
    if (parentNode && parentNode.children) {
      const typing = replMode ? replInput : input;
      const matching = parentNode.children.filter(name => name.startsWith(typing));
      if (matching.length === 1) {
        if (replMode) setReplInput(matching[0]);
        else setInput(matching[0]);
      } else if (matching.length > 1) {
        // Print possibilities in terminal stream
        if (replMode) {
          setReplHistory(prev => [...prev, matching.join('  ')]);
        } else {
          setHistory(prev => [
            ...prev,
            {
              command: typing,
              output: matching.join('  '),
              cwd,
              timestamp: new Date().toLocaleTimeString()
            }
          ]);
        }
      }
    }
  };

  // Cycle through command history with Up/Down arrows
  const navigateHistory = (direction: 'up' | 'down') => {
    if (replMode === 'python' || replMode === 'js') {
      if (replCommandHistory.length === 0) return;

      if (direction === 'up') {
        if (replHistoryIndex === -1) {
          setReplDraftInput(replInput);
          const newIdx = replCommandHistory.length - 1;
          setReplHistoryIndex(newIdx);
          setReplInput(replCommandHistory[newIdx]);
        } else if (replHistoryIndex > 0) {
          const newIdx = replHistoryIndex - 1;
          setReplHistoryIndex(newIdx);
          setReplInput(replCommandHistory[newIdx]);
        }
      } else {
        // direction === 'down'
        if (replHistoryIndex === -1) return;
        if (replHistoryIndex < replCommandHistory.length - 1) {
          const newIdx = replHistoryIndex + 1;
          setReplHistoryIndex(newIdx);
          setReplInput(replCommandHistory[newIdx]);
        } else {
          setReplHistoryIndex(-1);
          setReplInput(replDraftInput);
        }
      }

      setTimeout(() => {
        if (replInputRef.current) {
          const len = replInputRef.current.value.length;
          replInputRef.current.setSelectionRange(len, len);
        }
      }, 0);
      return;
    }

    if (replMode === 'htop') {
      if (processes.length === 0) return;
      const currentIdx = processes.findIndex(p => p.pid === selectedPid);
      if (direction === 'up' && currentIdx > 0) {
        setSelectedPid(processes[currentIdx - 1].pid);
      } else if (direction === 'down' && currentIdx < processes.length - 1) {
        setSelectedPid(processes[currentIdx + 1].pid);
      }
      return;
    }

    // Standard shell command history
    if (commandHistory.length === 0) return;

    if (direction === 'up') {
      if (historyIndex === -1) {
        // First up: preserve currently typed text as draft
        setDraftInput(input);
        const newIdx = commandHistory.length - 1;
        setHistoryIndex(newIdx);
        setInput(commandHistory[newIdx]);
      } else if (historyIndex > 0) {
        const newIdx = historyIndex - 1;
        setHistoryIndex(newIdx);
        setInput(commandHistory[newIdx]);
      }
    } else {
      // direction === 'down'
      if (historyIndex === -1) return;
      if (historyIndex < commandHistory.length - 1) {
        const newIdx = historyIndex + 1;
        setHistoryIndex(newIdx);
        setInput(commandHistory[newIdx]);
      } else {
        // Reached the bottom: restore draft
        setHistoryIndex(-1);
        setInput(draftInput);
      }
    }

    setTimeout(() => {
      if (inputRef.current) {
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange(len, len);
      }
    }, 0);
  };

  // On-screen auxiliary toolbar buttons functionality
  const handleToolbarPress = (btn: string) => {
    focusInput();
    
    if (btn === 'Ctrl') {
      setCtrlActive(prev => !prev);
      return;
    }
    if (btn === 'Alt') {
      setAltActive(prev => !prev);
      return;
    }
    if (btn === 'Esc') {
      if (replMode === 'htop') {
        setReplMode(null);
      } else if (replMode === 'nano') {
        handleNanoShortcut('exit');
      }
      return;
    }
    
    if (btn === 'Tab') {
      triggerTabCompletion();
      return;
    }

    if (btn === '▲' || btn === 'Up') {
      navigateHistory('up');
      return;
    }

    if (btn === '▼' || btn === 'Down') {
      navigateHistory('down');
      return;
    }

    if (btn === 'Clear') {
      setHistory([]);
      return;
    }

    if (btn === '^C' || btn === 'Ctrl+C') {
      if (replMode) {
        setReplHistory(prev => [...prev, `${replMode === 'python' ? '>>>' : '>'} ${replInput}^C`]);
        setReplInput('');
        setReplHistoryIndex(-1);
        setReplDraftInput('');
      } else {
        setHistory(prev => [...prev, { command: `${input}^C`, output: '', cwd, timestamp: new Date().toLocaleTimeString() }]);
        setInput('');
        setHistoryIndex(-1);
        setDraftInput('');
      }
      setCtrlActive(false);
      return;
    }

    if (['~', '/', '|', '-'].includes(btn)) {
      if (replMode) setReplInput(prev => prev + btn);
      else setInput(prev => prev + btn);
      return;
    }

    if (btn === 'Paste') {
      // Paste simulation: read clipboard content or fallback
      navigator.clipboard.readText()
        .then(text => {
          if (replMode) setReplInput(prev => prev + text);
          else setInput(prev => prev + text);
        })
        .catch(() => {
          const text = "cat /home/root/welcome.txt";
          if (replMode) setReplInput(prev => prev + text);
          else setInput(prev => prev + text);
        });
      return;
    }
  };

  // Keyboard shortcut simulator (e.g. Up/Down arrows, Tab, Ctrl+C, Ctrl+D, Ctrl+L)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Arrow keys for command history navigation
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      navigateHistory('up');
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      navigateHistory('down');
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      triggerTabCompletion();
      return;
    }

    if ((e.ctrlKey || ctrlActive)) {
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        // Cancel line
        if (replMode) {
          setReplHistory(prev => [...prev, `${replMode === 'python' ? '>>>' : '>'} ${replInput}^C`]);
          setReplInput('');
          setReplHistoryIndex(-1);
          setReplDraftInput('');
        } else {
          setHistory(prev => [...prev, { command: `${input}^C`, output: '', cwd, timestamp: new Date().toLocaleTimeString() }]);
          setInput('');
          setHistoryIndex(-1);
          setDraftInput('');
        }
        setCtrlActive(false);
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        // Exit REPL
        if (replMode === 'python' || replMode === 'js') {
          setReplMode(null);
          setReplInput('');
          setReplHistoryIndex(-1);
          setReplDraftInput('');
        }
        setCtrlActive(false);
      } else if (e.key === 'l' || e.key === 'L') {
        // Ctrl+L clears terminal screen without clearing command history
        e.preventDefault();
        setHistory([]);
        setCtrlActive(false);
      }
    }
  };

  // Nano Shortcuts Handler
  const handleNanoShortcut = (action: 'save' | 'exit') => {
    if (action === 'save') {
      const absPath = resolveAbsolutePath(cwd, nanoFile);
      const writeRes = createFileNode(fs, cwd, nanoFile, nanoContent);
      setFs(writeRes.fs);
      setNanoStatus(`Wrote ${nanoContent.length} bytes to ${nanoFile}`);
    } else if (action === 'exit') {
      // Go back to main shell
      setReplMode(null);
    }
  };

  const handleNanoKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Intercept Ctrl+O (Save) and Ctrl+X (Exit)
    if (e.ctrlKey) {
      if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        handleNanoShortcut('save');
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        handleNanoShortcut('exit');
      }
    }
  };

  return (
    <div 
      className={`flex flex-col h-full rounded-xl border overflow-hidden font-mono text-sm shadow-2xl transition-all duration-300 ${theme.bg} ${theme.text} ${theme.border} ${theme.isRetro ? 'scanlines' : ''}`}
      id="ish-terminal-container"
      onClick={focusInput}
      style={{ fontFamily: theme.font }}
    >
      {/* Terminal Titlebar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-neutral-800/60 bg-neutral-900/60 text-neutral-400 select-none text-xs">
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
          <div className="w-3 h-3 rounded-full bg-yellow-500/80"></div>
          <div className="w-3 h-3 rounded-full bg-green-500/80"></div>
          <span className="font-semibold ml-2 text-neutral-300">
            {replMode === 'nano' ? `nano ${nanoFile}` : replMode === 'htop' ? 'htop' : 'sh (busybox)'}
          </span>
        </div>
        <div className="flex items-center space-x-3">
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-400">root@ish</span>
          <span className="text-[10px] text-neutral-500 font-bold">{cwd}</span>
        </div>
      </div>

      {/* htop Mode Overlay */}
      {replMode === 'htop' && (
        <div className="flex-1 flex flex-col p-3 bg-black text-emerald-400 font-mono select-none overflow-y-auto">
          {/* htop meters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs border-b border-neutral-800 pb-2 mb-2">
            <div>
              <div className="flex items-center space-x-1">
                <span className="w-12 text-neutral-400">1 [</span>
                <div className="flex-1 bg-neutral-800 h-3 rounded overflow-hidden flex">
                  <div className="bg-blue-600" style={{ width: `${Math.min(100, cpuUsage * 0.7)}%` }}></div>
                  <div className="bg-green-600" style={{ width: `${Math.min(100, cpuUsage * 0.2)}%` }}></div>
                  <div className="bg-red-600" style={{ width: `${Math.min(100, cpuUsage * 0.1)}%` }}></div>
                </div>
                <span className="w-16 text-right font-bold">{cpuUsage}%]</span>
              </div>
              <div className="flex items-center space-x-1 mt-1">
                <span className="w-12 text-neutral-400">Mem[</span>
                <div className="flex-1 bg-neutral-800 h-3 rounded overflow-hidden flex">
                  <div className="bg-green-600" style={{ width: `${(ramUsage / 2048) * 100}%` }}></div>
                </div>
                <span className="w-16 text-right font-bold">{ramUsage.toFixed(0)}/2048MB]</span>
              </div>
            </div>
            <div className="text-right text-neutral-400">
              <div>Tasks: <span className="text-white font-bold">{processes.length}</span>, 1 running</div>
              <div>Load average: <span className="text-white font-bold">0.05 0.03 0.01</span></div>
              <div>Uptime: <span className="text-white font-bold">1h, 24m, 12s</span></div>
            </div>
          </div>

          {/* Process Table */}
          <div className="flex-1 overflow-x-auto text-[11px] min-w-[500px]">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-emerald-950 text-emerald-300">
                  <th className="px-1 py-0.5">PID</th>
                  <th className="px-1 py-0.5">USER</th>
                  <th className="px-1 py-0.5">PRI</th>
                  <th className="px-1 py-0.5">NI</th>
                  <th className="px-1 py-0.5">VIRT</th>
                  <th className="px-1 py-0.5">RES</th>
                  <th className="px-1 py-0.5">CPU%</th>
                  <th className="px-1 py-0.5">MEM%</th>
                  <th className="px-1 py-0.5">Command</th>
                </tr>
              </thead>
              <tbody>
                {processes.map(proc => (
                  <tr 
                    key={proc.pid} 
                    className={`cursor-pointer ${selectedPid === proc.pid ? 'bg-emerald-500 text-black font-bold' : 'hover:bg-neutral-900'}`}
                    onClick={() => setSelectedPid(proc.pid)}
                  >
                    <td className="px-1 py-0.5">{proc.pid}</td>
                    <td className="px-1 py-0.5">root</td>
                    <td className="px-1 py-0.5">20</td>
                    <td className="px-1 py-0.5">0</td>
                    <td className="px-1 py-0.5">{proc.pid === 1 ? '12.4M' : '8.6M'}</td>
                    <td className="px-1 py-0.5">{proc.memory.toFixed(1)}M</td>
                    <td className="px-1 py-0.5">{proc.cpu}%</td>
                    <td className="px-1 py-0.5">{(proc.memory / 20.48).toFixed(1)}%</td>
                    <td className="px-1 py-0.5 truncate">{proc.command}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Footer Keyboard actions */}
          <div className="flex justify-between items-center text-xs mt-2 border-t border-neutral-700/80 pt-2.5 text-neutral-200 bg-neutral-900/80 px-3 py-2 rounded-lg shadow-inner">
            <div className="flex space-x-2">
              <span className="bg-neutral-800 text-white font-mono font-bold px-2.5 py-1 rounded text-xs border border-neutral-600 select-none shadow-sm">F9 Kill</span>
              <span className="bg-neutral-800 text-white font-mono font-bold px-2.5 py-1 rounded text-xs border border-neutral-600 select-none shadow-sm">F10 Quit</span>
            </div>
            <button 
              className="bg-red-900 hover:bg-red-800 border border-red-600 text-red-100 font-bold px-3.5 py-1.5 rounded-lg text-xs flex items-center space-x-1.5 shadow-sm transition-colors cursor-pointer"
              onClick={() => {
                if (selectedPid === 1205) {
                  alert("Cannot kill active shell init process");
                } else {
                  setProcesses(prev => prev.filter(p => p.pid !== selectedPid));
                }
              }}
            >
              <Square size={12} className="fill-red-200" />
              <span>Kill Selected (PID {selectedPid})</span>
            </button>
            <button 
              className="bg-neutral-800 hover:bg-neutral-700 text-white font-bold border border-neutral-600 px-3.5 py-1.5 rounded-lg text-xs flex items-center space-x-1 shadow-sm transition-colors cursor-pointer"
              onClick={() => setReplMode(null)}
            >
              <span>Quit (q)</span>
            </button>
          </div>
        </div>
      )}

      {/* GNU Nano Editor Mode Overlay */}
      {replMode === 'nano' && (
        <div className="flex-1 flex flex-col bg-[#110101] text-neutral-100 font-mono p-1 text-xs select-none">
          <div className="bg-neutral-200 text-black font-semibold text-center py-1 mb-1 flex justify-between px-3 rounded">
            <span className="font-bold">GNU nano 7.2</span>
            <span className="font-bold underline">{nanoFile}</span>
            <span className="font-semibold text-rose-800">Modified</span>
          </div>

          <textarea
            ref={nanoTextAreaRef}
            className="flex-1 bg-transparent border-0 outline-none resize-none p-3 font-mono text-sm text-neutral-100 placeholder-neutral-600 caret-white"
            value={nanoContent}
            onChange={(e) => setNanoContent(e.target.value)}
            onKeyDown={handleNanoKeyDown}
            placeholder="Write file content here... Press Ctrl+O to Save, Ctrl+X to Exit"
          />

          <div className="bg-neutral-900 px-3 py-1 border-t border-neutral-700 flex justify-between text-xs text-neutral-300 font-medium">
            <span className="text-emerald-400 font-semibold">[ {nanoStatus} ]</span>
            <span>Line: {nanoContent.split('\n').length}</span>
          </div>

          {/* Keybindings helper bar */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 p-2 text-xs font-semibold bg-neutral-950 text-neutral-200 mt-1 rounded-lg border border-neutral-800 shadow-inner">
            <button onClick={() => handleNanoShortcut('exit')} className="flex items-center hover:bg-neutral-800 p-1.5 rounded-md text-left transition-colors border border-neutral-800 hover:border-neutral-700 cursor-pointer">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^X</span> 
              <span>Exit</span>
            </button>
            <button onClick={() => handleNanoShortcut('save')} className="flex items-center hover:bg-neutral-800 p-1.5 rounded-md text-left transition-colors border border-neutral-800 hover:border-neutral-700 cursor-pointer">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^O</span> 
              <span>WriteOut</span>
            </button>
            <div className="flex items-center p-1.5 border border-neutral-800/80 rounded-md">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^R</span> 
              <span>ReadFile</span>
            </div>
            <div className="flex items-center p-1.5 border border-neutral-800/80 rounded-md">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^W</span> 
              <span>WhereIs</span>
            </div>
            <div className="flex items-center p-1.5 border border-neutral-800/80 rounded-md">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^K</span> 
              <span>Cut</span>
            </div>
            <div className="flex items-center p-1.5 border border-neutral-800/80 rounded-md">
              <span className="text-black bg-neutral-200 font-mono font-bold px-1.5 py-0.5 rounded text-[11px] mr-1.5">^U</span> 
              <span>Paste</span>
            </div>
          </div>
        </div>
      )}

      {/* Standard Terminal and Python/JS REPL scrollback area */}
      {replMode !== 'nano' && replMode !== 'htop' && (
        <div 
          className="flex-1 p-4 overflow-y-auto space-y-2 select-text"
          ref={scrollRef}
          style={{ fontSize: `${fontSize}px` }}
        >
          {/* Main prompt history */}
          {!replMode ? (
            history.map((h, idx) => (
              <div key={idx} className="space-y-1">
                {h.command !== 'system_boot' && (
                  <div className="flex items-center space-x-1 text-neutral-400 font-bold select-none text-xs">
                    <span className="text-emerald-500">ish-alpine</span>
                    <span>:</span>
                    <span className="text-blue-500 font-medium">
                      {h.cwd === '/' ? '~' : h.cwd.replace(/^\/home\/root/, '~')}
                    </span>
                    <span className="text-neutral-500">#</span>
                    <span className="text-neutral-200 ml-1 font-mono text-sm">{h.command}</span>
                  </div>
                )}
                {h.output && (
                  <pre className={`whitespace-pre-wrap leading-relaxed ${h.isError ? 'text-rose-500' : ''}`}>
                    {h.output}
                  </pre>
                )}
              </div>
            ))
          ) : (
            // Python or JS REPL scrollback
            <div className="space-y-1">
              {replHistory.map((line, idx) => (
                <pre key={idx} className="whitespace-pre-wrap leading-relaxed">
                  {line}
                </pre>
              ))}
            </div>
          )}

          {/* Interactive cursor line */}
          <div className="flex items-center space-x-1 mt-2">
            {!replMode ? (
              <div className="flex items-center space-x-0.5 text-neutral-400 font-bold select-none">
                <span className="text-emerald-400">ish-alpine</span>
                <span>:</span>
                <span className="text-blue-400">
                  {cwd === '/' ? '~' : cwd.replace(/^\/home\/root/, '~')}
                </span>
                <span className="text-neutral-500">#</span>
              </div>
            ) : (
              <span className="text-yellow-500 font-bold select-none mr-1">
                {replMode === 'python' ? '>>>' : '>'}
              </span>
            )}

            <form 
              onSubmit={replMode ? handleReplSubmit : handleCommandSubmit}
              className="flex-1 flex items-center relative"
            >
              <input
                ref={replMode ? replInputRef : inputRef}
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={replMode ? replInput : input}
                onChange={(e) => replMode ? setReplInput(e.target.value) : setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                className="flex-1 bg-transparent border-0 outline-none ring-0 p-0 font-mono resize-none caret-transparent text-neutral-100"
              />
              {/* Custom styled blinking block cursor */}
              <div 
                className="absolute bg-neutral-300 w-2 h-4 cursor-blink pointer-events-none"
                style={{
                  left: `${((replMode ? replInput : input).length) * (fontSize * 0.6)}px`,
                  bottom: '2px'
                }}
              />
            </form>
          </div>
        </div>
      )}

      {/* On-screen auxiliary toolbar keyboard (faithful to iSH iPad UI, high contrast & legible) */}
      <div 
        className="border-t-2 border-neutral-700/80 bg-neutral-900/95 backdrop-blur-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 select-none shadow-xl"
        id="terminal-accessory-bar"
      >
        {/* Left cluster: Control and modifier keys */}
        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
          {['Esc', 'Tab'].map((btn) => (
            <button
              key={btn}
              onClick={() => handleToolbarPress(btn)}
              className="h-8 sm:h-9 px-3 py-1 rounded-lg text-xs sm:text-sm font-bold text-neutral-100 bg-neutral-800 hover:bg-neutral-700 active:bg-neutral-600 border border-neutral-600/80 transition-all shadow-sm flex items-center justify-center min-w-[42px] cursor-pointer"
            >
              {btn}
            </button>
          ))}

          {/* CTRL Key with clear active state */}
          <button
            onClick={() => handleToolbarPress('Ctrl')}
            className={`h-8 sm:h-9 px-3 py-1 rounded-lg text-xs sm:text-sm font-bold transition-all shadow-sm flex items-center justify-center space-x-1.5 min-w-[54px] cursor-pointer ${
              ctrlActive 
                ? 'bg-indigo-600 text-white border-2 border-indigo-300 ring-2 ring-indigo-400/50 shadow-indigo-500/40' 
                : 'text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600/80'
            }`}
            title="Toggle Control key modifier (Ctrl+C, Ctrl+L, etc.)"
          >
            <span>Ctrl</span>
            {ctrlActive ? (
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
            ) : null}
          </button>

          {/* ALT Key with clear active state */}
          <button
            onClick={() => handleToolbarPress('Alt')}
            className={`h-8 sm:h-9 px-3 py-1 rounded-lg text-xs sm:text-sm font-bold transition-all shadow-sm flex items-center justify-center space-x-1.5 min-w-[54px] cursor-pointer ${
              altActive 
                ? 'bg-indigo-600 text-white border-2 border-indigo-300 ring-2 ring-indigo-400/50 shadow-indigo-500/40' 
                : 'text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600/80'
            }`}
            title="Toggle Alt key modifier"
          >
            <span>Alt</span>
            {altActive ? (
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
            ) : null}
          </button>

          {/* Linux Shell Quick Symbol keys */}
          <div className="flex items-center space-x-1 pl-1 border-l border-neutral-700/80">
            {['~', '/', '|', '-'].map((sym) => (
              <button
                key={sym}
                onClick={() => handleToolbarPress(sym)}
                className="h-8 sm:h-9 px-2.5 py-1 rounded-lg font-mono text-xs sm:text-sm font-bold text-amber-300 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 hover:border-neutral-500 transition-all shadow-sm flex items-center justify-center min-w-[32px] cursor-pointer"
                title={`Insert ${sym} into command`}
              >
                {sym}
              </button>
            ))}
          </div>

          {/* Quick Interrupt & Clear */}
          <button
            onClick={() => handleToolbarPress('^C')}
            className="h-8 sm:h-9 px-2.5 py-1 rounded-lg text-xs font-bold text-rose-300 bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/80 transition-all flex items-center space-x-1 cursor-pointer shadow-sm"
            title="Cancel current input (Ctrl+C)"
          >
            <span>^C</span>
          </button>
          <button
            onClick={() => handleToolbarPress('Clear')}
            className="h-8 sm:h-9 px-2.5 py-1 rounded-lg text-xs font-bold text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600/80 transition-all cursor-pointer shadow-sm"
            title="Clear terminal screen (Ctrl+L)"
          >
            Clear
          </button>
        </div>

        {/* Right cluster: Command History navigation & Paste */}
        <div className="flex items-center space-x-2">
          {/* Paste button */}
          <button 
            onClick={() => handleToolbarPress('Paste')}
            className="h-8 sm:h-9 px-3 py-1 rounded-lg text-xs sm:text-sm font-bold text-neutral-100 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600/80 transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer"
            title="Paste text from clipboard"
          >
            <Clipboard size={14} className="text-neutral-200" />
            <span>Paste</span>
          </button>

          {/* History Navigation Buttons with clear labels and high contrast */}
          <div className="flex items-center bg-neutral-800 border border-neutral-600/80 rounded-lg overflow-hidden shadow-sm">
            <button 
              onClick={() => handleToolbarPress('▲')}
              className="h-8 sm:h-9 px-3 py-1 hover:bg-neutral-700 text-neutral-100 font-bold text-xs sm:text-sm flex items-center space-x-1 border-r border-neutral-600/80 transition-colors cursor-pointer"
              title="History Up (Previous Command)"
            >
              <ArrowUp size={14} className="text-neutral-200" />
              <span>Up</span>
            </button>
            <button 
              onClick={() => handleToolbarPress('▼')}
              className="h-8 sm:h-9 px-3 py-1 hover:bg-neutral-700 text-neutral-100 font-bold text-xs sm:text-sm flex items-center space-x-1 transition-colors cursor-pointer"
              title="History Down (Next Command)"
            >
              <ArrowDown size={14} className="text-neutral-200" />
              <span>Down</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
