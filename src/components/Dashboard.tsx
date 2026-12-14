import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Package, RootFS, TerminalTheme, VFileSystem } from '../types';
import { savePersistedFS } from '../utils/fs';
import { INITIAL_PACKAGES, parseAndExecuteCommand } from '../utils/shell';
import { SystemPerformanceMetrics, formatUptimeString } from '../utils/systemMetrics';
import { ConnectedWalletState } from '../utils/walletConnector';
import {
  parsePsOutput,
  ParsedPsRow,
  resetDefaultProcesses,
  tickSystemProcesses,
  getProcessStatusMeta
} from '../utils/processes';
import {
  getTerminalAudioEnabled,
  setTerminalAudioEnabled,
  playRetroCommandSound
} from '../utils/terminalAudio';
import {
  getTerminalHistoryStats,
  clearPersistedTerminalHistory,
  TerminalHistoryStats
} from '../utils/terminalHistory';
import {
  exportSessionLogFromVfs,
  SESSION_LOG_VFS_PATH
} from '../utils/sessionLog';
import ApkBundles from './ApkBundles';
import Workflows from './Workflows';
import PerformanceHistoryChart from './PerformanceHistoryChart';
import { 
  Cpu, 
  HardDrive, 
  Terminal as TermIcon, 
  Sliders, 
  Play, 
  Cpu as CpuIcon, 
  Layers, 
  Eye, 
  RefreshCw, 
  Search,
  X,
  Volume2,
  VolumeX,
  Activity,
  Skull,
  RotateCcw,
  Trash2,
  History,
  TrendingUp,
  Download,
  Info,
  AlertTriangle
} from 'lucide-react';

type RootOsId = 'alpine319' | 'alpine314' | 'debian12';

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
  initialSubTab?: 'workflows' | 'bundles' | 'metrics' | 'roots' | 'settings';
  onSubTabChange?: (tab: 'workflows' | 'bundles' | 'metrics' | 'roots' | 'settings') => void;
  activeRootId?: RootOsId;
  onRootChange?: (rootId: RootOsId) => void;
  onRequestFormatVfs?: () => void;
  onOpenAbout?: () => void;
  systemMetrics?: SystemPerformanceMetrics;
  connectedWallet?: ConnectedWalletState | null;
  onOpenWalletModal?: () => void;
  onOpenTransferModal?: (prefillDestAddress?: string) => void;
  onOpenSeedVault?: () => void;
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
  onExecuteCommand,
  initialSubTab,
  onSubTabChange,
  activeRootId = 'alpine319',
  onRootChange,
  onRequestFormatVfs,
  onOpenAbout,
  systemMetrics,
  connectedWallet,
  onOpenWalletModal,
  onOpenTransferModal,
  onOpenSeedVault
}: DashboardProps) {
  // GUI Package list synced with installedPackages
  const [packages, setPackages] = useState<Package[]>(INITIAL_PACKAGES);
  const [pkgSearchQuery, setPkgSearchQuery] = useState('');
  const [pkgFilterMode, setPkgFilterMode] = useState<'all' | 'installed'>('all');
  const [rootFilesystems, setRootFilesystems] = useState<RootFS[]>([
    { id: 'alpine319', name: 'Alpine Linux 3.19.1', version: 'v3.19', active: activeRootId === 'alpine319', size: '5.2 MB', status: 'installed' },
    { id: 'alpine314', name: 'Alpine Linux 3.14.8', version: 'v3.14', active: activeRootId === 'alpine314', size: '4.8 MB', status: 'not-installed' },
    { id: 'debian12', name: 'Debian 12 Minimal (VFS)', version: 'v12', active: activeRootId === 'debian12', size: '24.1 MB', status: 'not-installed' }
  ]);
  const [sysCpu, setSysCpu] = useState(4.5);
  const [sysRam, setSysRam] = useState(132.8);
  const [sysUptime, setSysUptime] = useState(0);
  const rootDownloadIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    setRootFilesystems((prev) =>
      prev.map((r) => ({
        ...r,
        status: r.id === activeRootId ? 'installed' : r.status,
        active: r.id === activeRootId
      }))
    );
  }, [activeRootId]);

  useEffect(() => {
    return () => {
      if (rootDownloadIntervalRef.current !== null) {
        window.clearInterval(rootDownloadIntervalRef.current);
      }
    };
  }, []);

  // Sync package states when changed via CLI/shell
  useEffect(() => {
    setPackages(prev => 
      prev.map(p => ({
        ...p,
        installed: installedPackages.includes(p.name) || p.name === 'curl'
      }))
    );
  }, [installedPackages]);

  // System statistics fallback simulator when standalone
  useEffect(() => {
    if (systemMetrics) return;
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
  }, [systemMetrics]);

  const activeCpu = systemMetrics ? systemMetrics.cpu : sysCpu;
  const activeRam = systemMetrics ? systemMetrics.memoryUsedMb : sysRam;
  const activeRamTotal = systemMetrics ? systemMetrics.memoryTotalMb : 512;

  const handleInstallPackage = (pkg: Package) => {
    if (pkg.installed) {
      if (pkg.name === 'curl') return;
      onExecuteCommand(`apk del ${pkg.name}`);
      setInstalledPackages(prev => prev.filter(p => p !== pkg.name));
    } else {
      onExecuteCommand(`apk add ${pkg.name}`);
      setInstalledPackages(prev => Array.from(new Set([...prev, pkg.name])));
    }
  };

  const applyRootEnvironmentSwitch = (rootId: RootOsId, targetName: string) => {
    const nowIso = new Date().toISOString();
    const releaseText =
      rootId === 'debian12'
        ? 'Debian GNU/Linux 12 (bookworm)\n'
        : rootId === 'alpine314'
        ? '3.14.8\n'
        : '3.19.1\n';
    const hostText = rootId === 'debian12' ? 'ish-debian\n' : 'ish-alpine\n';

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
      savePersistedFS(updatedFs);
      return updatedFs;
    });

    onRootChange?.(rootId);
    setRootFilesystems((prev) =>
      prev.map((r) => ({ ...r, status: r.id === rootId ? 'installed' : r.status, active: r.id === rootId }))
    );
    onExecuteCommand(
      rootId === 'debian12'
        ? 'echo "Switched active rootfs to Debian 12 Bookworm (your files & packages were preserved)" && uname -a'
        : `echo "Booted into ${targetName} (your files & packages were preserved)" && cat /etc/alpine-release`
    );
  };

  const handleSwitchRoot = (rootId: string) => {
    const typedRootId = rootId as RootOsId;
    const targetRoot = rootFilesystems.find(r => r.id === rootId);
    if (!targetRoot) return;

    if (targetRoot.status === 'not-installed') {
      if (rootDownloadIntervalRef.current !== null) {
        window.clearInterval(rootDownloadIntervalRef.current);
      }
      setRootFilesystems(prev => prev.map(r => r.id === rootId ? { ...r, status: 'downloading', progress: 0 } : r));
      onExecuteCommand(`echo "Fetching root filesystem meta archive for ${targetRoot.name}..."`);
      
      let prog = 0;
      rootDownloadIntervalRef.current = window.setInterval(() => {
        prog += 25;
        setRootFilesystems(prev => prev.map(r => r.id === rootId ? { ...r, progress: prog } : r));

        if (prog >= 100) {
          if (rootDownloadIntervalRef.current !== null) {
            window.clearInterval(rootDownloadIntervalRef.current);
            rootDownloadIntervalRef.current = null;
          }
          applyRootEnvironmentSwitch(typedRootId, targetRoot.name);
        }
      }, 280);
      return;
    }

    applyRootEnvironmentSwitch(typedRootId, targetRoot.name);
  };

  const getUptimeString = () => {
    if (systemMetrics) {
      return formatUptimeString(systemMetrics.uptimeSeconds);
    }
    const hrs = Math.floor(sysUptime / 3600);
    const mins = Math.floor((sysUptime % 3600) / 60);
    const secs = sysUptime % 60;
    return `${hrs}h ${mins}m ${secs}s`;
  };

  const [subTab, setSubTabState] = useState<'workflows' | 'bundles' | 'metrics' | 'roots' | 'settings'>(
    initialSubTab || 'workflows'
  );
  const [rootsSubTab, setRootsSubTab] = useState<'overview' | 'performance'>('overview');
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => getTerminalAudioEnabled());
  const [parsedProcesses, setParsedProcesses] = useState<ParsedPsRow[]>([]);
  const [processSearchQuery, setProcessSearchQuery] = useState('');
  const [processNotice, setProcessNotice] = useState<string | null>(null);
  const [lastPolledAt, setLastPolledAt] = useState<string>(() => new Date().toLocaleTimeString());
  const systemMetricsRef = useRef<SystemPerformanceMetrics | undefined>(systemMetrics);
  systemMetricsRef.current = systemMetrics;

  const [historyStats, setHistoryStats] = useState<TerminalHistoryStats>(() =>
    getTerminalHistoryStats()
  );
  const [clearRecallToo, setClearRecallToo] = useState<boolean>(false);
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialSubTab && initialSubTab !== subTab) {
      setSubTabState(initialSubTab);
    }
  }, [initialSubTab, subTab]);

  // Keep onSubTabChange referenced if parent expects synchronization from nested actions
  void onSubTabChange;

  useEffect(() => {
    const syncAudio = () => setSoundEnabledState(getTerminalAudioEnabled());
    window.addEventListener('ish:sound-setting-changed', syncAudio);
    return () => window.removeEventListener('ish:sound-setting-changed', syncAudio);
  }, []);

  useEffect(() => {
    const syncHistoryStats = () => setHistoryStats(getTerminalHistoryStats());
    window.addEventListener('ish:terminal-history-updated', syncHistoryStats);
    window.addEventListener('ish:terminal-history-cleared', syncHistoryStats);
    return () => {
      window.removeEventListener('ish:terminal-history-updated', syncHistoryStats);
      window.removeEventListener('ish:terminal-history-cleared', syncHistoryStats);
    };
  }, []);

  const refreshProcessesFromPs = useCallback(() => {
    const res = parseAndExecuteCommand(
      'ps',
      cwd,
      fs,
      installedPackages,
      systemMetricsRef.current
    );
    setParsedProcesses(parsePsOutput(res.output));
  }, [cwd, fs, installedPackages]);

  const refreshProcessesRef = useRef(refreshProcessesFromPs);
  refreshProcessesRef.current = refreshProcessesFromPs;

  useEffect(() => {
    refreshProcessesFromPs();
  }, [refreshProcessesFromPs]);

  useEffect(() => {
    const onProcsUpdated = () => {
      refreshProcessesRef.current();
      setLastPolledAt(new Date().toLocaleTimeString());
    };
    window.addEventListener('ish:processes-updated', onProcsUpdated);
    return () => window.removeEventListener('ish:processes-updated', onProcsUpdated);
  }, []);

  // Poll system process state every 3 seconds while viewing Roots & OS
  useEffect(() => {
    if (subTab !== 'roots') return;

    const pollNow = () => {
      tickSystemProcesses(systemMetricsRef.current);
      refreshProcessesRef.current();
      setLastPolledAt(new Date().toLocaleTimeString());
    };

    pollNow();
    const intervalId = window.setInterval(pollNow, 3000);
    return () => window.clearInterval(intervalId);
  }, [subTab]);

  const handleToggleAudioFeedback = (nextVal: boolean) => {
    setTerminalAudioEnabled(nextVal);
    setSoundEnabledState(nextVal);
    if (nextVal) {
      playRetroCommandSound('exec', true);
    }
  };

  const handleClearTerminalSessionHistory = () => {
    clearPersistedTerminalHistory({ clearCommandRecall: clearRecallToo });
    setHistoryStats(getTerminalHistoryStats());
    setHistoryNotice(
      clearRecallToo
        ? 'Cleared saved terminal session history and command recall from localStorage.'
        : 'Cleared saved terminal session history (JSON array) from localStorage.'
    );
    setTimeout(() => setHistoryNotice(null), 2800);
  };

  const handleDownloadSessionLog = () => {
    const result = exportSessionLogFromVfs(fs);
    if (result.ok) {
      const sizeLabel =
        result.bytes >= 1024
          ? `${(result.bytes / 1024).toFixed(1)} KB`
          : `${result.bytes} B`;
      setHistoryNotice(
        `Exported ${result.sourcePath} (${sizeLabel}) as ${result.filename}.`
      );
    } else {
      setHistoryNotice(
        `Export failed for ${result.sourcePath}: ${result.error || 'unknown error'}`
      );
    }
    setTimeout(() => setHistoryNotice(null), 3200);
  };

  const handleKillPid = (proc: ParsedPsRow) => {
    const killCmd = `kill ${proc.pid}`;
    onExecuteCommand(killCmd);
    setProcessNotice(`Sent \`${killCmd}\` to terminal shell (${proc.command})`);
    setTimeout(() => setProcessNotice(null), 2400);
    refreshProcessesFromPs();
  };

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
    <div className="flex flex-col h-full" id="ish-dashboard-container">
      {/* Tab Contents (single unified navigation controlled at panel top) */}
      <div className="flex-1 overflow-y-auto pr-0.5">
        {subTab === 'workflows' && (
          <Workflows
            installedPackages={installedPackages}
            setInstalledPackages={setInstalledPackages}
            onExecuteCommand={onExecuteCommand}
            connectedWallet={connectedWallet}
            onOpenWalletModal={onOpenWalletModal}
            onOpenTransferModal={onOpenTransferModal}
            onOpenSeedVault={onOpenSeedVault}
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
          <div className="space-y-4">
            {/* Package Manager GUI card with Live Search & Installed Filter */}
            <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col space-y-3" id="gui-apk-packages">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-2.5">
                <div className="flex items-center space-x-2">
                  <Sliders size={16} className="text-indigo-400" />
                  <h3 className="text-sm font-semibold text-neutral-100">apk Package Manager</h3>
                  <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-indigo-950/70 text-indigo-300 border border-indigo-800/60">
                    {installedPackages.length} installed
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {(['all', 'installed'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPkgFilterMode(mode)}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                        pkgFilterMode === mode
                          ? 'bg-indigo-600 text-white border-indigo-400'
                          : 'bg-neutral-950 text-neutral-400 hover:text-neutral-200 border-neutral-800'
                      }`}
                    >
                      {mode === 'all' ? `All (${packages.length})` : `Installed (${packages.filter(p => p.installed).length})`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                <input
                  id="apk-packages-search-input"
                  type="text"
                  value={pkgSearchQuery}
                  onChange={(e) => setPkgSearchQuery(e.target.value)}
                  placeholder="Search apk packages (e.g. nmap, openssl, sqlmap, jq)..."
                  className="w-full bg-neutral-950 border border-neutral-800 focus:border-indigo-500 rounded-lg pl-8 pr-8 py-1.5 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                />
                {pkgSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setPkgSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                    aria-label="Clear package filter"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <div className="overflow-y-auto max-h-[300px] space-y-1.5 pr-1">
                {(() => {
                  const q = pkgSearchQuery.trim().toLowerCase();
                  const visiblePackages = packages.filter((pkg) => {
                    if (pkgFilterMode === 'installed' && !pkg.installed) return false;
                    if (!q) return true;
                    return (
                      pkg.name.toLowerCase().includes(q) ||
                      pkg.description.toLowerCase().includes(q) ||
                      pkg.category.toLowerCase().includes(q)
                    );
                  });

                  if (visiblePackages.length === 0) {
                    return (
                      <div className="py-6 text-center text-xs text-neutral-400 bg-neutral-950/40 border border-dashed border-neutral-800 rounded-lg">
                        No packages match your filter.
                      </div>
                    );
                  }

                  return visiblePackages.map((pkg) => (
                    <div
                      key={pkg.name}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-neutral-950/50 border border-neutral-800/70 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1.5">
                          <span className="font-semibold font-mono text-neutral-100">{pkg.name}</span>
                          <span className="text-[10px] text-neutral-500 font-mono">{pkg.version}</span>
                        </div>
                        <p className="text-[11px] text-neutral-400 truncate">{pkg.description}</p>
                      </div>
                      <div className="flex items-center space-x-2 shrink-0">
                        <span className="text-[10px] text-neutral-500 font-mono tabular-nums">{pkg.size}</span>
                        <button
                          type="button"
                          onClick={() => handleInstallPackage(pkg)}
                          disabled={pkg.name === 'curl' && pkg.installed}
                          className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            pkg.installed
                              ? 'bg-neutral-800 hover:bg-rose-950/80 text-neutral-200 hover:text-rose-200 border border-neutral-700'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          }`}
                        >
                          {pkg.name === 'curl' && pkg.installed ? 'Core' : pkg.installed ? 'Remove' : 'Install'}
                        </button>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>

            {/* Simulated Kernel Metrics & Quick Recipes */}
            <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
              {/* Metrics Dial / System Status card */}
              <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col justify-between space-y-3">
                <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                  <div className="flex items-center space-x-2">
                    <Cpu size={16} className="text-indigo-400" />
                    <h3 className="text-sm font-semibold text-neutral-100">Kernel &amp; Runtime Metrics</h3>
                  </div>
                  <span className="text-[10px] bg-indigo-950/70 text-indigo-300 px-2 py-0.5 rounded border border-indigo-800/50 font-mono">
                    iSH-JIT x86
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 items-center">
                  <div className="bg-neutral-950/50 border border-neutral-800/60 rounded-xl p-3 text-center flex flex-col items-center justify-center space-y-1">
                    <CpuIcon size={16} className="text-indigo-400" />
                    <span className="text-[10px] text-neutral-400">Virtual CPU</span>
                    <span className="text-lg font-bold font-mono tabular-nums text-neutral-100">{activeCpu.toFixed(1)}%</span>
                    <div className="w-full bg-neutral-800 h-1.5 rounded-full overflow-hidden mt-1">
                      <div className="bg-indigo-500 h-full transition-all duration-500" style={{ width: `${activeCpu}%` }} />
                    </div>
                  </div>

                  <div className="bg-neutral-950/50 border border-neutral-800/60 rounded-xl p-3 text-center flex flex-col items-center justify-center space-y-1">
                    <HardDrive size={16} className="text-indigo-400" />
                    <span className="text-[10px] text-neutral-400">Allocated Memory</span>
                    <span className="text-lg font-bold font-mono tabular-nums text-neutral-100">{activeRam.toFixed(0)}/{activeRamTotal} MB</span>
                    <div className="w-full bg-neutral-800 h-1.5 rounded-full overflow-hidden mt-1">
                      <div className="bg-indigo-500 h-full transition-all duration-500" style={{ width: `${(activeRam / activeRamTotal) * 100}%` }} />
                    </div>
                  </div>
                </div>

                <div className="border-t border-neutral-800/60 pt-2 flex justify-between items-center text-xs text-neutral-400">
                  <span>Uptime: <span className="font-mono tabular-nums text-neutral-200">{getUptimeString()}</span></span>
                  <span className="flex items-center text-[10px] text-emerald-400 font-mono">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5" />
                    ACTIVE
                  </span>
                </div>
              </div>

              {/* Quick recipes recipe list */}
              <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col justify-between space-y-3">
                <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                  <div className="flex items-center space-x-2">
                    <TermIcon size={16} className="text-indigo-400" />
                    <h3 className="text-sm font-semibold text-neutral-100">Quick Shell Recipes</h3>
                  </div>
                  <span className="text-[10px] text-neutral-500">Click to run</span>
                </div>

                <div className="overflow-y-auto max-h-[260px] grid grid-cols-2 gap-1.5">
                  {recipes.map((recipe, idx) => {
                    const isMissingDep = recipe.requires && !installedPackages.includes(recipe.requires);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onExecuteCommand(recipe.cmd)}
                        className={`p-2 rounded-lg border text-left text-[11px] transition-colors flex flex-col justify-between cursor-pointer ${
                          isMissingDep
                            ? 'border-dashed border-neutral-800 bg-neutral-950/30 text-neutral-400 hover:border-indigo-700/60 hover:text-neutral-200'
                            : 'border-neutral-800 bg-neutral-950/50 text-neutral-200 hover:border-indigo-500/60 hover:bg-indigo-950/20'
                        }`}
                      >
                        <div className="font-semibold truncate">{recipe.label}</div>
                        <div className="font-mono text-[10px] text-indigo-400 mt-1 flex items-center justify-between w-full">
                          <span className="truncate">$ {recipe.cmd}</span>
                          <Play size={9} className="text-indigo-400 ml-1 shrink-0" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

      {subTab === 'roots' && (
        <div className="space-y-4">
          {/* Sub-tabs within Roots & OS panel */}
          <div
            className="grid grid-cols-2 gap-1.5 bg-neutral-950 p-1.5 rounded-xl border border-neutral-800 select-none shadow-sm"
            id="roots-subtabs-nav"
          >
            <button
              type="button"
              id="roots-subtab-overview"
              onClick={() => setRootsSubTab('overview')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
                rootsSubTab === 'overview'
                  ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-400/50'
                  : 'bg-neutral-900 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-neutral-800'
              }`}
            >
              <Activity size={14} className={rootsSubTab === 'overview' ? 'text-white' : 'text-emerald-400'} />
              <span>Processes &amp; Roots</span>
            </button>
            <button
              type="button"
              id="roots-subtab-performance"
              onClick={() => setRootsSubTab('performance')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
                rootsSubTab === 'performance'
                  ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-400/50'
                  : 'bg-neutral-900 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-neutral-800'
              }`}
            >
              <TrendingUp size={14} className={rootsSubTab === 'performance' ? 'text-white' : 'text-emerald-400'} />
              <span>Performance History</span>
              <span
                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded border ${
                  rootsSubTab === 'performance'
                    ? 'bg-emerald-900/90 text-emerald-100 border-emerald-400/60'
                    : 'bg-neutral-950 text-emerald-300 border-emerald-800/60'
                }`}
              >
                60s
              </span>
            </button>
          </div>

          {rootsSubTab === 'performance' ? (
            <PerformanceHistoryChart
              metrics={systemMetrics}
              fallbackCpu={activeCpu}
              fallbackRamMb={activeRam}
              fallbackRamTotalMb={activeRamTotal}
              onExecuteCommand={onExecuteCommand}
            />
          ) : (
            <div className="space-y-4">
          {/* System Processes View (PID, Name, CPU, RAM, Status + Kill command trigger) */}
          <div
            className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col space-y-3 shadow-md"
            id="roots-system-processes-widget"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Activity size={18} className="text-emerald-400" />
                <h3 className="text-sm font-semibold text-neutral-200">System Processes</h3>
                <span className="text-[10px] font-mono tabular-nums bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 px-1.5 py-0.5 rounded">
                  {parsedProcesses.filter(p => getProcessStatusMeta(p.stat).tone === 'running').length} running / {parsedProcesses.length} total
                </span>
                <span
                  id="roots-processes-poll-indicator"
                  className="text-[10px] font-mono tabular-nums bg-neutral-950 text-neutral-300 border border-neutral-800 px-2 py-0.5 rounded inline-flex items-center space-x-1.5"
                  title="System process state refreshes automatically every 3 seconds"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Live 3s • {lastPolledAt}</span>
                </span>
              </div>

              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => {
                    resetDefaultProcesses();
                    refreshProcessesFromPs();
                    setLastPolledAt(new Date().toLocaleTimeString());
                    setProcessNotice('Restored default Alpine daemon tasks');
                    setTimeout(() => setProcessNotice(null), 2000);
                  }}
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white text-[10px] font-semibold flex items-center space-x-1 border border-neutral-700 cursor-pointer"
                  title="Restore default background daemons"
                >
                  <RotateCcw size={11} />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => onExecuteCommand('ps')}
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[10px] font-mono font-semibold border border-neutral-700 cursor-pointer"
                  title="Print raw ps output in terminal"
                >
                  $ ps
                </button>
                <button
                  type="button"
                  id="running-processes-refresh-btn"
                  onClick={() => {
                    tickSystemProcesses(systemMetricsRef.current);
                    refreshProcessesFromPs();
                    setLastPolledAt(new Date().toLocaleTimeString());
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 border border-emerald-700/60 text-[10px] font-bold flex items-center space-x-1 cursor-pointer"
                  title="Poll live system process state now"
                >
                  <RefreshCw size={11} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {processNotice && (
              <div className="text-[11px] font-mono px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-amber-700/50 text-amber-300">
                {processNotice}
              </div>
            )}

            {/* Real-time Process Search Input */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
                />
                <input
                  id="roots-processes-search-input"
                  type="text"
                  value={processSearchQuery}
                  onChange={(e) => setProcessSearchQuery(e.target.value)}
                  placeholder="Filter processes by name (e.g. sshd, ash, jit, syslogd)..."
                  aria-label="Filter processes by name"
                  className="w-full bg-neutral-950 border border-neutral-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 rounded-lg pl-9 pr-8 py-1.5 text-xs font-mono text-neutral-100 placeholder-neutral-500 outline-none"
                />
                {processSearchQuery && (
                  <button
                    type="button"
                    id="roots-processes-search-clear-btn"
                    onClick={() => setProcessSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                    title="Clear process filter"
                    aria-label="Clear process filter"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              {processSearchQuery.trim() && (
                <span className="text-[10px] font-mono tabular-nums text-neutral-400 shrink-0">
                  {
                    parsedProcesses.filter((proc) => {
                      const q = processSearchQuery.trim().toLowerCase();
                      const binaryToken = proc.command.split(/\s+/)[0] || proc.command;
                      const processName = (binaryToken.split('/').pop() || binaryToken).toLowerCase();
                      return (
                        processName.includes(q) ||
                        proc.command.toLowerCase().includes(q)
                      );
                    }).length
                  }{' '}
                  / {parsedProcesses.length}
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-neutral-800/80 bg-neutral-950/60">
              <table className="w-full text-left font-mono text-[11px] tabular-nums">
                <thead>
                  <tr className="bg-neutral-900/90 text-neutral-400 border-b border-neutral-800 text-[10px] uppercase">
                    <th className="px-3 py-2">PID</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-2.5 py-2">CPU</th>
                    <th className="px-2.5 py-2">RAM</th>
                    <th className="px-2.5 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-900">
                  {(() => {
                    const normalizedQuery = processSearchQuery.trim().toLowerCase();
                    const filteredProcesses = normalizedQuery
                      ? parsedProcesses.filter((proc) => {
                          const binaryToken = proc.command.split(/\s+/)[0] || proc.command;
                          const processName = (
                            binaryToken.split('/').pop() || binaryToken
                          ).toLowerCase();
                          return (
                            processName.includes(normalizedQuery) ||
                            proc.command.toLowerCase().includes(normalizedQuery)
                          );
                        })
                      : parsedProcesses;

                    if (filteredProcesses.length === 0) {
                      return (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-3 py-6 text-center text-neutral-400 text-xs font-sans"
                          >
                            No running processes match &ldquo;
                            <span className="font-mono text-neutral-200">
                              {processSearchQuery.trim()}
                            </span>
                            &rdquo;.{' '}
                            <button
                              type="button"
                              onClick={() => setProcessSearchQuery('')}
                              className="text-emerald-400 hover:text-emerald-300 underline ml-1 cursor-pointer"
                            >
                              Clear filter
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return filteredProcesses.map((proc) => {
                      const binaryToken = proc.command.split(/\s+/)[0] || proc.command;
                      const processName = binaryToken.split('/').pop() || binaryToken;
                      const rssKb = Number(proc.rss);
                      const ramDisplay =
                        Number.isFinite(rssKb) && rssKb > 0
                          ? `${(rssKb / 1024).toFixed(1)} MB (${proc.mem}%)`
                          : `${proc.mem}%`;
                      const isProtected = proc.pid === 1 || proc.command === '-ash';
                      const statusMeta = getProcessStatusMeta(proc.stat);
                      const cpuNum = Number(proc.cpu);
                      return (
                        <tr
                          key={proc.pid}
                          className="hover:bg-neutral-900/60 transition-colors"
                        >
                          <td className="px-3 py-2 font-bold text-indigo-300 whitespace-nowrap">
                            {proc.pid}
                          </td>
                          <td className="px-3 py-2 max-w-[200px]" title={proc.command}>
                            <div className="flex items-center space-x-1.5 min-w-0">
                              <span className="font-semibold text-neutral-100 truncate">
                                {processName}
                              </span>
                              {isProtected && (
                                <span className="text-[9px] px-1 py-[1px] rounded bg-neutral-800 text-neutral-400 border border-neutral-700 shrink-0">
                                  core
                                </span>
                              )}
                            </div>
                            {proc.command !== processName && (
                              <div className="text-[10px] text-neutral-500 truncate">
                                {proc.command}
                              </div>
                            )}
                          </td>
                          <td
                            className={`px-2.5 py-2 whitespace-nowrap font-semibold ${
                              cpuNum >= 10
                                ? 'text-amber-300'
                                : statusMeta.tone === 'running'
                                ? 'text-emerald-300'
                                : 'text-neutral-300'
                            }`}
                          >
                            {proc.cpu}%
                          </td>
                          <td className="px-2.5 py-2 text-neutral-200 whitespace-nowrap">
                            {ramDisplay}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center space-x-1.5 px-1.5 py-0.5 rounded border text-[10px] font-sans font-semibold ${
                                statusMeta.tone === 'running'
                                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60'
                                  : statusMeta.tone === 'waiting'
                                  ? 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                                  : statusMeta.tone === 'stopped' || statusMeta.tone === 'zombie'
                                  ? 'bg-rose-950/70 text-rose-300 border-rose-700/60'
                                  : 'bg-neutral-900 text-neutral-300 border-neutral-700/70'
                              }`}
                              title={`POSIX state: ${proc.stat} • CPU time: ${proc.time}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  statusMeta.tone === 'running'
                                    ? 'bg-emerald-400 animate-pulse'
                                    : statusMeta.tone === 'waiting'
                                    ? 'bg-amber-400'
                                    : statusMeta.tone === 'stopped' || statusMeta.tone === 'zombie'
                                    ? 'bg-rose-400'
                                    : 'bg-neutral-500'
                                }`}
                              />
                              <span>{statusMeta.label}</span>
                              <span className="font-mono text-[9px] opacity-75">
                                {proc.stat}
                              </span>
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <button
                              type="button"
                              id={`kill-process-btn-${proc.pid}`}
                              onClick={() => handleKillPid(proc)}
                              className="px-2.5 py-1 rounded text-[10px] font-sans font-bold inline-flex items-center space-x-1 border transition-colors bg-rose-950/80 hover:bg-rose-700 text-rose-200 hover:text-white border-rose-700/70 cursor-pointer"
                              title={`Run "kill ${proc.pid}" in terminal shell`}
                            >
                              <Skull size={10} />
                              <span>Kill</span>
                            </button>
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>

          {/* Terminal Session History Persistence Card (localStorage JSON array) */}
          <div
            className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col space-y-3 shadow-md"
            id="roots-terminal-history-widget"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-2.5">
              <div className="flex items-center space-x-2">
                <History size={18} className="text-indigo-400" />
                <h3 className="text-sm font-semibold text-neutral-200">
                  Terminal Session History
                </h3>
                <span className="text-[10px] font-mono tabular-nums bg-indigo-950/80 text-indigo-300 border border-indigo-700/60 px-1.5 py-0.5 rounded">
                  {historyStats.entryCount} {historyStats.entryCount === 1 ? 'entry' : 'entries'}
                </span>
              </div>
              <span className="text-[10px] font-mono text-neutral-400">
                localStorage • JSON Array
              </span>
            </div>

            {historyNotice && (
              <div className="text-[11px] font-mono px-2.5 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-700/60 text-emerald-300">
                {historyNotice}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-950/60 border border-neutral-800/80 rounded-xl p-3">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-neutral-200">
                  Auto-saved across refreshes in{' '}
                  <code className="font-mono text-indigo-300 bg-neutral-900 px-1.5 py-0.5 rounded border border-neutral-800">
                    {historyStats.storageKey}
                  </code>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-neutral-400 font-mono tabular-nums">
                  <span>
                    Size:{' '}
                    <strong className="text-neutral-200">
                      {historyStats.storageBytes >= 1024
                        ? `${(historyStats.storageBytes / 1024).toFixed(1)} KB`
                        : `${historyStats.storageBytes} B`}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Recall commands:{' '}
                    <strong className="text-neutral-200">{historyStats.commandRecallCount}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Log file:{' '}
                    <strong className="text-indigo-300">{SESSION_LOG_VFS_PATH}</strong>
                    {fs[SESSION_LOG_VFS_PATH]?.type === 'file' && (
                      <span className="text-neutral-400">
                        {' '}
                        (
                        {fs[SESSION_LOG_VFS_PATH].size >= 1024
                          ? `${(fs[SESSION_LOG_VFS_PATH].size / 1024).toFixed(1)} KB`
                          : `${fs[SESSION_LOG_VFS_PATH].size} B`}
                        )
                      </span>
                    )}
                  </span>
                </div>
                <label className="inline-flex items-center space-x-2 text-[11px] text-neutral-300 pt-0.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    id="roots-clear-recall-checkbox"
                    checked={clearRecallToo}
                    onChange={(e) => setClearRecallToo(e.target.checked)}
                    className="rounded border-neutral-700 bg-neutral-900 text-rose-500 focus:ring-rose-500 cursor-pointer"
                  />
                  <span>Also clear ↑/↓ &amp; Ctrl+R command recall list</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  id="roots-download-log-btn"
                  onClick={handleDownloadSessionLog}
                  className="px-3.5 py-2 rounded-lg bg-indigo-950/80 hover:bg-indigo-700 text-indigo-200 hover:text-white border border-indigo-700/70 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer shrink-0"
                  title={`Download ${SESSION_LOG_VFS_PATH} as a .txt file`}
                >
                  <Download size={13} />
                  <span>Download Log</span>
                </button>
                <button
                  type="button"
                  id="roots-clear-terminal-history-btn"
                  onClick={handleClearTerminalSessionHistory}
                  className="px-3.5 py-2 rounded-lg bg-rose-950/80 hover:bg-rose-700 text-rose-200 hover:text-white border border-rose-700/70 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer shrink-0"
                  title="Clear persisted terminal session history JSON array from localStorage"
                >
                  <Trash2 size={13} />
                  <span>Clear Terminal History</span>
                </button>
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
                          className={`w-full py-1.5 rounded font-semibold text-[10px] transition-colors cursor-pointer flex items-center justify-center space-x-1 ${
                            isActive 
                              ? 'bg-indigo-950/80 hover:bg-indigo-900 text-indigo-300 border border-indigo-500/60 shadow-sm' 
                              : isInstalled 
                              ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200' 
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          }`}
                        >
                          {!isInstalled && <Download size={10} className="mr-1" />}
                          <span>{isActive ? 'Active (Reboot)' : isInstalled ? 'Switch Environment' : 'Download & Boot'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-neutral-400">
              Switching OS environments updates release metadata while preserving your files and installed apk packages.
            </p>
          </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'settings' && (
        <div className="space-y-4">
          {/* Retro Terminal Audio Feedback Settings Card */}
          <div
            className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col space-y-3 shadow-md"
            id="settings-audio-feedback-card"
          >
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <div className="flex items-center space-x-2">
                {soundEnabled ? (
                  <Volume2 size={18} className="text-emerald-400" />
                ) : (
                  <VolumeX size={18} className="text-neutral-400" />
                )}
                <h3 className="text-sm font-semibold text-neutral-200">Retro Terminal Audio Feedback</h3>
              </div>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                  soundEnabled
                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-700'
                }`}
              >
                {soundEnabled ? 'ENABLED' : 'MUTED'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-950/60 border border-neutral-800/80 rounded-xl p-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-neutral-100">
                  Play subtle retro chime on command execution
                </div>
                <p className="text-[11px] text-neutral-400">
                  Synthesizes a soft CRT terminal chirp when commands run or return errors.
                </p>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => playRetroCommandSound('exec', true)}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-semibold border border-neutral-700 cursor-pointer"
                  title="Preview retro terminal command sound"
                >
                  Test Sound
                </button>
                <button
                  type="button"
                  id="settings-audio-toggle-btn"
                  role="switch"
                  aria-checked={soundEnabled}
                  onClick={() => handleToggleAudioFeedback(!soundEnabled)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                    soundEnabled ? 'bg-emerald-600' : 'bg-neutral-700'
                  }`}
                  title={soundEnabled ? 'Disable audio feedback' : 'Enable audio feedback'}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      soundEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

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
                      className="px-2 py-1.5 hover:bg-neutral-800 text-neutral-300 font-bold border-r border-neutral-800 cursor-pointer"
                      title="Smaller"
                    >
                      -
                    </button>
                    <span className="px-2.5 py-1.5 text-neutral-200 font-bold font-mono tabular-nums">{fontSize}px</span>
                    <button 
                      onClick={() => setFontSize(Math.min(22, fontSize + 1))}
                      className="px-2 py-1.5 hover:bg-neutral-800 text-neutral-300 font-bold cursor-pointer"
                      title="Larger"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Workspace Maintenance & Danger Zone */}
          <div className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col space-y-3" id="settings-workspace-card">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <div className="flex items-center space-x-2">
                <AlertTriangle size={16} className="text-amber-400" />
                <h3 className="text-sm font-semibold text-neutral-200">Workspace &amp; Reset</h3>
              </div>
              {onOpenAbout && (
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center space-x-1 cursor-pointer"
                >
                  <Info size={12} />
                  <span>About iSH</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-neutral-950/60 border border-neutral-800/80 rounded-xl p-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-neutral-100">Format Root Filesystem</div>
                <p className="text-[11px] text-neutral-400">
                  Reset VFS files and installed packages back to default Alpine v3.19.
                </p>
              </div>
              {onRequestFormatVfs && (
                <button
                  type="button"
                  id="settings-format-vfs-btn"
                  onClick={onRequestFormatVfs}
                  className="px-3 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-700 text-rose-200 hover:text-white border border-rose-700/70 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 size={13} />
                  <span>Format VFS</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
