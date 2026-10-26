import React, { useState, useEffect } from 'react';
import { Package, RootFS, TerminalTheme, VFileSystem } from '../types';
import { INITIAL_PACKAGES } from '../utils/shell';
import { getCleanInitialFS } from '../utils/fs';
import ApkBundles from './ApkBundles';
import Workflows from './Workflows';
import { 
  Cpu, 
  HardDrive, 
  Terminal as TermIcon, 
  Sliders, 
  Play, 
  Cpu as CpuIcon, 
  Layers, 
  Settings, 
  Eye, 
  RefreshCw, 
  Sparkles,
  ShieldAlert,
  Boxes,
  Zap
} from 'lucide-react';

interface DashboardProps {
  cwd: string;
  fs: VFileSystem;
  setFs: React.Dispatch<React.SetStateAction<VFileSystem>>;
  installedPackages: string[];
  setInstalledPackages: React.Dispatch<React.SetStateAction<string[]>>;
  theme: TerminalTheme;
  setTheme: (theme: TerminalTheme) => void;
  fontSize: number;
  setFontSize: (size: number) => void;
  onExecuteCommand: (cmd: string) => void;
}

export const TERMINAL_THEMES: TerminalTheme[] = [
  {
    id: 'classic',
    name: 'Classic Alpine',
    bg: 'bg-neutral-950',
    text: 'text-neutral-100',
    accent: 'bg-indigo-600 hover:bg-indigo-500 text-white',
    border: 'border-neutral-800',
    font: 'JetBrains Mono'
  },
  {
    id: 'retro-crt',
    name: 'CRT Terminal',
    bg: 'bg-emerald-950/80',
    text: 'text-emerald-400',
    accent: 'bg-emerald-800 hover:bg-emerald-700 text-emerald-100',
    border: 'border-emerald-800',
    font: 'Courier New',
    isRetro: true
  },
  {
    id: 'matrix',
    name: 'Digital Rain',
    bg: 'bg-black',
    text: 'text-green-500',
    accent: 'bg-green-900 hover:bg-green-800 text-green-100',
    border: 'border-green-900',
    font: 'Courier New'
  },
  {
    id: 'dracula',
    name: 'Dracula Dark',
    bg: 'bg-[#282a36]',
    text: 'text-[#f8f8f2]',
    accent: 'bg-[#bd93f9] hover:bg-[#bd93f9]/80 text-black',
    border: 'border-[#44475a]',
    font: 'JetBrains Mono'
  },
  {
    id: 'solarized-dark',
    name: 'Solarized Dark',
    bg: 'bg-[#002b36]',
    text: 'text-[#839496]',
    accent: 'bg-[#268bd2] hover:bg-[#268bd2]/80 text-white',
    border: 'border-[#073642]',
    font: 'Fira Code'
  },
  {
    id: 'monokai',
    name: 'Monokai Pro',
    bg: 'bg-[#2d2a2e]',
    text: 'text-[#fcfcfa]',
    accent: 'bg-[#ffd866] hover:bg-[#ffd866]/80 text-black',
    border: 'border-[#403e41]',
    font: 'JetBrains Mono'
  }
];

export default function Dashboard({
  cwd,
  fs,
  setFs,
  installedPackages,
  setInstalledPackages,
  theme,
  setTheme,
  fontSize,
  setFontSize,
  onExecuteCommand
}: DashboardProps) {
  // GUI Package list synced with installedPackages
  const [packages, setPackages] = useState<Package[]>(INITIAL_PACKAGES);
  const [rootFilesystems, setRootFilesystems] = useState<RootFS[]>([
    { id: 'alpine319', name: 'Alpine Linux 3.19.1', version: 'v3.19', active: true, size: '5.2 MB', status: 'installed' },
    { id: 'alpine314', name: 'Alpine Linux 3.14.8', version: 'v3.14', active: false, size: '4.8 MB', status: 'not-installed' },
    { id: 'debian12', name: 'Debian 12 Minimal (VFS)', version: 'v12', active: false, size: '24.1 MB', status: 'not-installed' }
  ]);
  const [sysCpu, setSysCpu] = useState(4.5);
  const [sysRam, setSysRam] = useState(132.8);
  const [sysUptime, setSysUptime] = useState(0);

  // Sync package states when changed via CLI/shell
  useEffect(() => {
    setPackages(prev => 
      prev.map(p => ({
        ...p,
        installed: installedPackages.includes(p.name) || p.name === 'curl'
      }))
    );
  }, [installedPackages]);

  // System statistics update simulator
  useEffect(() => {
    const start = Date.now();
    const interval = setInterval(() => {
      setSysCpu(prev => {
        const delta = (Math.random() - 0.5) * 5;
        return Math.max(1, Math.min(99, +(prev + delta).toFixed(1)));
      });
      setSysRam(prev => {
        const delta = (Math.random() - 0.5) * 1.5;
        return Math.max(120, Math.min(240, +(prev + delta).toFixed(1)));
      });
      setSysUptime(Math.floor((Date.now() - start) / 1000) + 5040); // 1h 24m base
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  const handleInstallPackage = (pkg: Package) => {
    if (pkg.installed) {
      // Uninstall
      onExecuteCommand(`apk del ${pkg.name}`);
      setInstalledPackages(prev => prev.filter(p => p !== pkg.name));
    } else {
      // Install
      onExecuteCommand(`apk add ${pkg.name}`);
      setInstalledPackages(prev => [...prev, pkg.name]);
    }
  };

  const handleSwitchRoot = (rootId: string) => {
    const targetRoot = rootFilesystems.find(r => r.id === rootId);
    if (!targetRoot) return;

    if (targetRoot.status === 'not-installed') {
      // Download flow
      setRootFilesystems(prev => prev.map(r => r.id === rootId ? { ...r, status: 'downloading', progress: 0 } : r));
      onExecuteCommand(`echo "Fetching root filesystem meta archive..."`);
      
      let prog = 0;
      const interval = setInterval(() => {
        prog += 20;
        setRootFilesystems(prev => prev.map(r => r.id === rootId ? { ...r, progress: prog } : r));
        
        onExecuteCommand(`echo "Unpacking VFS layers: ${prog}% complete..."`);

        if (prog >= 100) {
          clearInterval(interval);
          setRootFilesystems(prev => prev.map(r => r.id === rootId ? { ...r, status: 'installed' } : r));
          onExecuteCommand(`echo "Rootfs: ${targetRoot.name} unpacked and ready."`);
        }
      }, 500);
      return;
    }

    // Switch flow
    setRootFilesystems(prev => prev.map(r => ({ ...r, active: r.id === rootId })));
    onExecuteCommand(`echo "Rebooting iSH kernel container..."`);
    
    setTimeout(() => {
      if (rootId === 'alpine319' || rootId === 'alpine314') {
        setFs(getCleanInitialFS());
        setInstalledPackages(['curl']);
        onExecuteCommand(`clear`);
        onExecuteCommand(`echo "Booting ${targetRoot.name}..."`);
        onExecuteCommand(`neofetch`);
      } else {
        // Mock Debian
        const debianFs = { ...getCleanInitialFS() };
        debianFs['/etc/alpine-release'] = {
          name: 'debian-release',
          type: 'file',
          content: 'Debian GNU/Linux 12 (bookworm)\n',
          parentPath: '/etc',
          path: '/etc/alpine-release',
          size: 30,
          createdAt: new Date().toISOString(),
          modifiedAt: new Date().toISOString()
        };
        debianFs['/etc/hostname'] = {
          name: 'hostname',
          type: 'file',
          content: 'ish-debian\n',
          parentPath: '/etc',
          path: '/etc/hostname',
          size: 11,
          createdAt: new Date().toISOString(),
          modifiedAt: new Date().toISOString()
        };
        setFs(debianFs);
        setInstalledPackages([]);
        onExecuteCommand(`clear`);
        onExecuteCommand(`echo "Welcome to Debian GNU/Linux 12 (bookworm) inside iSH!"`);
        onExecuteCommand(`uname -a`);
      }
    }, 1000);
  };

  const getUptimeString = () => {
    const hrs = Math.floor(sysUptime / 3600);
    const mins = Math.floor((sysUptime % 3600) / 60);
    const secs = sysUptime % 60;
    return `${hrs}h ${mins}m ${secs}s`;
  };

  const [subTab, setSubTab] = useState<'workflows' | 'bundles' | 'metrics' | 'roots'>('workflows');

  // Recipe commands
  const recipes = [
    { label: 'Port Scan Host', cmd: 'nmap -sV scanme.nmap.org', requires: 'nmap' },
    { label: 'Sniff Packets', cmd: 'tcpdump -i eth0 -c 5', requires: 'tcpdump' },
    { label: 'Web Vulnerability Audit', cmd: 'nikto -h scanme.nmap.org', requires: 'nikto' },
    { label: 'SQL Injection Test', cmd: 'sqlmap -u "http://target.com/page?id=1" --batch', requires: 'sqlmap' },
    { label: 'SSH Brute-force Demo', cmd: 'hydra -l admin -P wordlist.txt 192.168.1.1 ssh', requires: 'hydra' },
    { label: 'Matrix Digital Rain', cmd: 'cmatrix', requires: 'cmatrix' },
    { label: 'Talking Cyber Cow', cmd: 'cowsay "System Compromised!"', requires: 'cowsay' },
    { label: 'VFS Directory Tree', cmd: 'tree /etc', requires: 'tree' },
    { label: 'Process Monitor', cmd: 'htop', requires: 'htop' },
    { label: 'Check OS Specs', cmd: 'neofetch', requires: 'neofetch' },
    { label: 'Python shell', cmd: 'python3', requires: 'python3' },
    { label: 'Domain WHOIS', cmd: 'whois example.com', requires: 'whois' }
  ];

  return (
    <div className="flex flex-col h-full space-y-3" id="ish-dashboard-container">
      {/* Sub-tab Navigation with high contrast and legible typography */}
      <div className="flex flex-wrap gap-1.5 bg-neutral-950 p-2 rounded-xl border border-neutral-800 shrink-0 select-none shadow-sm">
        <button
          onClick={() => setSubTab('workflows')}
          className={`flex-1 min-w-[130px] py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
            subTab === 'workflows'
              ? 'bg-amber-600 text-white shadow-md shadow-amber-950/60 ring-1 ring-amber-400/50'
              : 'bg-neutral-900 text-neutral-200 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
          }`}
        >
          <Zap size={15} className={subTab === 'workflows' ? 'text-amber-100 fill-amber-100 animate-pulse' : 'text-amber-400'} />
          <span>Workflows</span>
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
            subTab === 'workflows' 
              ? 'bg-amber-900/90 text-amber-100 border-amber-400/60' 
              : 'bg-neutral-950 text-amber-300 border-amber-800/60'
          }`}>
            Hacking & Crypto
          </span>
        </button>

        <button
          onClick={() => setSubTab('bundles')}
          className={`flex-1 min-w-[120px] py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
            subTab === 'bundles'
              ? 'bg-rose-600 text-white shadow-md shadow-rose-950/60 ring-1 ring-rose-400/50'
              : 'bg-neutral-900 text-neutral-200 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
          }`}
        >
          <ShieldAlert size={15} className={subTab === 'bundles' ? 'animate-pulse text-white' : 'text-rose-400'} />
          <span>apk Bundles</span>
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
            subTab === 'bundles' 
              ? 'bg-rose-900/90 text-rose-100 border-rose-400/60' 
              : 'bg-neutral-950 text-rose-300 border-rose-800/60'
          }`}>
            Security
          </span>
        </button>

        <button
          onClick={() => setSubTab('metrics')}
          className={`flex-1 min-w-[120px] py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
            subTab === 'metrics'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-950/60 ring-1 ring-indigo-400/50'
              : 'bg-neutral-900 text-neutral-200 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
          }`}
        >
          <Cpu size={15} className={subTab === 'metrics' ? 'text-white' : 'text-indigo-400'} />
          <span>Packages & Metrics</span>
        </button>

        <button
          onClick={() => setSubTab('roots')}
          className={`flex-1 min-w-[110px] py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
            subTab === 'roots'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-950/60 ring-1 ring-indigo-400/50'
              : 'bg-neutral-900 text-neutral-200 hover:text-white hover:bg-neutral-800 border border-neutral-700/60'
          }`}
        >
          <Layers size={15} className={subTab === 'roots' ? 'text-white' : 'text-indigo-400'} />
          <span>Roots & Theme</span>
        </button>
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-y-auto pr-0.5">
        {subTab === 'workflows' && (
          <Workflows 
            installedPackages={installedPackages}
            setInstalledPackages={setInstalledPackages}
            onExecuteCommand={onExecuteCommand}
          />
        )}

        {subTab === 'bundles' && (
          <ApkBundles 
            installedPackages={installedPackages}
            setInstalledPackages={setInstalledPackages}
            onExecuteCommand={onExecuteCommand}
          />
        )}

        {subTab === 'metrics' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Metrics Dial / System Status card */}
      <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col justify-between space-y-4 shadow-md">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
          <div className="flex items-center space-x-2">
            <Cpu size={18} className="text-indigo-400" />
            <h3 className="text-sm font-semibold text-neutral-200">Simulated Kernel Metrics</h3>
          </div>
          <span className="text-[10px] bg-indigo-900/40 text-indigo-300 px-2 py-0.5 rounded font-mono">iSH-JIT x86 Engine</span>
        </div>

        <div className="grid grid-cols-2 gap-3 flex-1 items-center">
          {/* CPU Meter */}
          <div className="bg-neutral-950/40 border border-neutral-800/40 rounded-xl p-3 text-center flex flex-col items-center justify-center space-y-1">
            <CpuIcon size={18} className="text-indigo-400 animate-pulse" />
            <span className="text-[10px] text-neutral-400">Virtual CPU Usage</span>
            <span className="text-xl font-bold font-mono text-neutral-100">{sysCpu}%</span>
            <div className="w-full bg-neutral-800 h-1.5 rounded-full overflow-hidden mt-1">
              <div className="bg-indigo-500 h-full transition-all duration-500" style={{ width: `${sysCpu}%` }}></div>
            </div>
          </div>

          {/* RAM Meter */}
          <div className="bg-neutral-950/40 border border-neutral-800/40 rounded-xl p-3 text-center flex flex-col items-center justify-center space-y-1">
            <HardDrive size={18} className="text-indigo-400" />
            <span className="text-[10px] text-neutral-400">Memory (Allocated)</span>
            <span className="text-xl font-bold font-mono text-neutral-100">{sysRam.toFixed(0)} MB</span>
            <div className="w-full bg-neutral-800 h-1.5 rounded-full overflow-hidden mt-1">
              <div className="bg-indigo-500 h-full transition-all duration-500" style={{ width: `${(sysRam / 512) * 100}%` }}></div>
            </div>
          </div>
        </div>

        <div className="border-t border-neutral-800/60 pt-2 flex justify-between items-center text-xs text-neutral-400">
          <span>Uptime: <span className="font-mono text-neutral-200">{getUptimeString()}</span></span>
          <span className="flex items-center text-[10px] text-neutral-500 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5 animate-ping"></span>
            ACTIVE EMULATOR
          </span>
        </div>
      </div>

      {/* Package Manager GUI card */}
      <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col space-y-3 shadow-md" id="gui-apk-packages">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
          <div className="flex items-center space-x-2">
            <Sliders size={18} className="text-indigo-400" />
            <h3 className="text-sm font-semibold text-neutral-200">apk Package Manager GUI</h3>
          </div>
          <span className="text-[10px] text-neutral-500">Dual-Synced</span>
        </div>

        <div className="flex-1 overflow-y-auto max-h-[140px] space-y-2 pr-1">
          {packages.map(pkg => {
            const canRun = pkg.installed;
            return (
              <div key={pkg.name} className="flex items-center justify-between p-2 rounded-lg bg-neutral-950/40 border border-neutral-800/60 text-xs">
                <div>
                  <div className="flex items-center space-x-1.5">
                    <span className="font-semibold text-neutral-200">{pkg.name}</span>
                    <span className="text-[9px] text-neutral-500">{pkg.version}</span>
                  </div>
                  <p className="text-[10px] text-neutral-400 truncate max-w-[160px] md:max-w-[200px]">{pkg.description}</p>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-[9px] text-neutral-500 font-mono">{pkg.size}</span>
                  <button
                    onClick={() => handleInstallPackage(pkg)}
                    className={`px-2.5 py-1 rounded font-semibold text-[10px] transition-colors ${pkg.installed ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300' : 'bg-indigo-600 hover:bg-indigo-500 text-white'}`}
                  >
                    {pkg.installed ? 'Uninstall' : 'Install'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick recipes recipe list */}
      <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col justify-between space-y-3 shadow-md">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
          <div className="flex items-center space-x-2">
            <TermIcon size={18} className="text-indigo-400" />
            <h3 className="text-sm font-semibold text-neutral-200">Terminal Shell Recipes</h3>
          </div>
          <span className="text-[10px] text-neutral-500">Click to execute</span>
        </div>

        <div className="flex-1 overflow-y-auto max-h-[140px] grid grid-cols-2 gap-1.5 p-1">
          {recipes.map((recipe, idx) => {
            const isMissingDep = recipe.requires && !installedPackages.includes(recipe.requires);
            return (
              <button
                key={idx}
                onClick={() => onExecuteCommand(recipe.cmd)}
                className={`p-2 rounded-lg border text-left text-[11px] transition-all flex flex-col justify-between ${isMissingDep ? 'border-dashed border-neutral-800/60 bg-neutral-950/20 text-neutral-500 hover:border-indigo-800/40 hover:bg-indigo-950/10' : 'border-neutral-800/60 bg-neutral-950/40 text-neutral-300 hover:border-indigo-500/40 hover:bg-indigo-950/20'}`}
              >
                <div className="font-semibold truncate">{recipe.label}</div>
                <div className="font-mono text-[9px] text-indigo-400 mt-1 flex items-center justify-between w-full">
                  <span className="truncate">$ {recipe.cmd}</span>
                  <Play size={8} className="text-indigo-500 ml-1 shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
    )}

      {subTab === 'roots' && (
        <div className="space-y-4">
          {/* Appearance & Themes Controller */}
          <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col justify-between space-y-3 shadow-md" id="appearance-config-card">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <div className="flex items-center space-x-2">
                <Sliders size={18} className="text-indigo-400" />
                <h3 className="text-sm font-semibold text-neutral-200">Terminal Aesthetics</h3>
              </div>
              <span className="text-[10px] text-neutral-500 flex items-center"><Eye size={10} className="mr-1" /> Styles</span>
            </div>

            <div className="space-y-3 flex-1 flex flex-col justify-around">
              {/* Theme Dropdown */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-400 font-medium">Visual Theme</span>
                <select
                  value={theme.id}
                  onChange={(e) => {
                    const selected = TERMINAL_THEMES.find(t => t.id === e.target.value);
                    if (selected) setTheme(selected);
                  }}
                  className="bg-neutral-950 border border-neutral-800 text-neutral-200 text-xs rounded-lg px-2.5 py-1.5 focus:border-indigo-500 outline-none"
                >
                  {TERMINAL_THEMES.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              {/* Font Sizes */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-400 font-medium">Font Family / Size</span>
                <div className="flex items-center space-x-2">
                  <span className="text-[11px] font-mono text-neutral-500">{theme.font}</span>
                  <div className="flex bg-neutral-950 border border-neutral-800 rounded-lg overflow-hidden">
                    <button 
                      onClick={() => setFontSize(Math.max(10, fontSize - 1))}
                      className="px-2 py-1.5 hover:bg-neutral-800 text-neutral-300 font-bold border-r border-neutral-800"
                      title="Smaller"
                    >
                      -
                    </button>
                    <span className="px-2.5 py-1.5 text-neutral-200 font-bold font-mono">{fontSize}px</span>
                    <button 
                      onClick={() => setFontSize(Math.min(22, fontSize + 1))}
                      className="px-2 py-1.5 hover:bg-neutral-800 text-neutral-300 font-bold"
                      title="Larger"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Root Filesystems Manager card */}
          <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col space-y-3 shadow-md" id="roots-manager-card">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <div className="flex items-center space-x-2">
                <Layers size={18} className="text-indigo-400" />
                <h3 className="text-sm font-semibold text-neutral-200">Roots Manager (Multiple Filesystem Environments)</h3>
              </div>
              <span className="text-[10px] bg-emerald-950 text-emerald-400 px-1.5 py-0.5 rounded font-mono">iSH Bootloader</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {rootFilesystems.map((r) => {
                const isActive = r.active;
                const isInstalled = r.status === 'installed';
                const isDownloading = r.status === 'downloading';
                return (
                  <div 
                    key={r.id} 
                    className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 ${isActive ? 'bg-indigo-950/20 border-indigo-500/80' : 'bg-neutral-950/40 border-neutral-800'}`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-neutral-200">{r.name}</span>
                        {isActive && (
                          <span className="text-[9px] bg-indigo-900 text-indigo-200 px-1.5 py-0.5 rounded font-bold">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="flex space-x-2 text-[10px] text-neutral-500 font-mono mt-1">
                        <span>{r.version}</span>
                        <span>•</span>
                        <span>{r.size}</span>
                      </div>
                    </div>

                    <div>
                      {isDownloading ? (
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-[9px] font-semibold text-indigo-400 font-mono">
                            <span>Downloading VFS...</span>
                            <span>{r.progress}%</span>
                          </div>
                          <div className="w-full bg-neutral-800 h-1 rounded-full overflow-hidden">
                            <div className="bg-indigo-500 h-full transition-all duration-300" style={{ width: `${r.progress}%` }}></div>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleSwitchRoot(r.id)}
                          className={`w-full py-1.5 rounded font-semibold text-[10px] transition-colors ${isActive ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 cursor-default' : isInstalled ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200' : 'bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center space-x-1'}`}
                          disabled={isActive}
                        >
                          {!isInstalled && <RefreshCw size={10} className="animate-spin" />}
                          <span>{isActive ? 'Currently Active' : isInstalled ? 'Switch to Environment' : 'Download and Boot'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
