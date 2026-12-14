import React, { useState } from 'react';
import { APK_BUNDLES } from '../utils/bundles';
import { ApkBundle } from '../types';
import { copyDataToClipboard } from '../utils/clipboard';
import { 
  ShieldAlert, 
  Terminal as TermIcon, 
  Zap, 
  Search, 
  Cpu, 
  Code, 
  Sparkles, 
  Check, 
  Play, 
  Flame,
  Lock,
  Layers,
  Trash2,
  Copy,
  Coins,
  Bitcoin,
  Network
} from 'lucide-react';

interface ApkBundlesProps {
  installedPackages: string[];
  setInstalledPackages: React.Dispatch<React.SetStateAction<string[]>>;
  onExecuteCommand: (cmd: string) => void;
}

export default function ApkBundles({
  installedPackages,
  setInstalledPackages,
  onExecuteCommand
}: ApkBundlesProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'cybersecurity' | 'development' | 'sysadmin' | 'fun'>('cybersecurity');
  const [expandedBundle, setExpandedBundle] = useState<string | null>('cyber-recon');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const handleCopySampleCmd = async (cmd: string) => {
    await copyDataToClipboard(cmd, 'Bundle command');
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(prev => (prev === cmd ? null : prev)), 1500);
  };

  const filteredBundles = selectedCategory === 'all' 
    ? APK_BUNDLES 
    : APK_BUNDLES.filter(b => b.category === selectedCategory);

  const getBundleIcon = (iconName: string) => {
    switch (iconName) {
      case 'ShieldAlert':
        return <ShieldAlert size={18} className="text-rose-400" />;
      case 'Terminal':
        return <TermIcon size={18} className="text-amber-400" />;
      case 'Zap':
        return <Zap size={18} className="text-red-400" />;
      case 'Search':
        return <Search size={18} className="text-cyan-400" />;
      case 'Cpu':
        return <Cpu size={18} className="text-indigo-400" />;
      case 'Code':
        return <Code size={18} className="text-emerald-400" />;
      case 'Sparkles':
        return <Sparkles size={18} className="text-green-400" />;
      case 'Lock':
        return <Lock size={18} className="text-indigo-400" />;
      case 'Coins':
        return <Coins size={18} className="text-amber-400" />;
      case 'Bitcoin':
        return <Bitcoin size={18} className="text-orange-400" />;
      case 'Flame':
        return <Flame size={18} className="text-rose-400" />;
      case 'Network':
        return <Network size={18} className="text-sky-400" />;
      default:
        return <Layers size={18} className="text-indigo-400" />;
    }
  };

  const getCategoryTheme = (category: string, badge?: string) => {
    if (category === 'cybersecurity') {
      if (badge === 'Red Team' || badge === 'Offensive') {
        return {
          cardBorder: 'border-rose-900/40 hover:border-rose-500/50',
          badgeBg: 'bg-rose-950/80 text-rose-300 border-rose-800/40',
          btnBg: 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-950/40',
          accent: 'text-rose-400'
        };
      }
      if (badge === 'Blue Team') {
        return {
          cardBorder: 'border-cyan-900/40 hover:border-cyan-500/50',
          badgeBg: 'bg-cyan-950/80 text-cyan-300 border-cyan-800/40',
          btnBg: 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-950/40',
          accent: 'text-cyan-400'
        };
      }
      if (badge === 'Cryptography') {
        return {
          cardBorder: 'border-indigo-900/40 hover:border-indigo-500/50',
          badgeBg: 'bg-indigo-950/80 text-indigo-300 border-indigo-800/40',
          btnBg: 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-950/40',
          accent: 'text-indigo-400'
        };
      }
      if (badge === 'Crypto Bundle') {
        return {
          cardBorder: 'border-amber-900/40 hover:border-amber-500/50',
          badgeBg: 'bg-amber-950/80 text-amber-300 border-amber-800/40',
          btnBg: 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-950/40',
          accent: 'text-amber-400'
        };
      }
      if (badge === 'Cryptocurrency') {
        return {
          cardBorder: 'border-orange-900/40 hover:border-orange-500/50',
          badgeBg: 'bg-orange-950/80 text-orange-300 border-orange-800/40',
          btnBg: 'bg-orange-600 hover:bg-orange-500 text-white shadow-orange-950/40',
          accent: 'text-orange-400'
        };
      }
      if (badge === 'Networking') {
        return {
          cardBorder: 'border-sky-900/40 hover:border-sky-500/50',
          badgeBg: 'bg-sky-950/80 text-sky-300 border-sky-800/40',
          btnBg: 'bg-sky-600 hover:bg-sky-500 text-white shadow-sky-950/40',
          accent: 'text-sky-400'
        };
      }
      return {
        cardBorder: 'border-amber-900/40 hover:border-amber-500/50',
        badgeBg: 'bg-amber-950/80 text-amber-300 border-amber-800/40',
        btnBg: 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-950/40',
        accent: 'text-amber-400'
      };
    }
    if (category === 'fun') {
      return {
        cardBorder: 'border-emerald-900/40 hover:border-emerald-500/50',
        badgeBg: 'bg-emerald-950/80 text-emerald-300 border-emerald-800/40',
        btnBg: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/40',
        accent: 'text-emerald-400'
      };
    }
    return {
      cardBorder: 'border-indigo-900/40 hover:border-indigo-500/50',
      badgeBg: 'bg-indigo-950/80 text-indigo-300 border-indigo-800/40',
      btnBg: 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-950/40',
      accent: 'text-indigo-400'
    };
  };

  const handleInstallBundle = (bundle: ApkBundle) => {
    const pkgsToInstall = bundle.packages.filter(p => !installedPackages.includes(p));
    if (pkgsToInstall.length === 0) {
      // Reinstall or already installed
      onExecuteCommand(`apk add ${bundle.packages.join(' ')}`);
      return;
    }
    const cmd = `apk add ${pkgsToInstall.join(' ')}`;
    onExecuteCommand(cmd);
    setInstalledPackages(prev => {
      const merged = new Set([...prev, ...pkgsToInstall]);
      return Array.from(merged);
    });
  };

  const handleUninstallBundle = (bundle: ApkBundle) => {
    const pkgsToRemove = bundle.packages.filter(p => p !== 'curl');
    if (pkgsToRemove.length === 0) return;
    const cmd = `apk del ${pkgsToRemove.join(' ')}`;
    onExecuteCommand(cmd);
    setInstalledPackages(prev => prev.filter(p => !pkgsToRemove.includes(p)));
  };

  const handleToggleSinglePackage = (pkgName: string) => {
    if (installedPackages.includes(pkgName)) {
      if (pkgName === 'curl') return; // protect default package
      onExecuteCommand(`apk del ${pkgName}`);
      setInstalledPackages(prev => prev.filter(p => p !== pkgName));
    } else {
      onExecuteCommand(`apk add ${pkgName}`);
      setInstalledPackages(prev => Array.from(new Set([...prev, pkgName])));
    }
  };

  return (
    <div className="flex flex-col space-y-4">
      {/* Category Filter Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 bg-neutral-950/60 p-1.5 rounded-xl border border-neutral-800/80 select-none">
        <button
          type="button"
          onClick={() => setSelectedCategory('cybersecurity')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            selectedCategory === 'cybersecurity'
              ? 'bg-rose-600 text-white shadow-md shadow-rose-900/30'
              : 'text-neutral-400 hover:text-rose-300 hover:bg-rose-950/20'
          }`}
        >
          <ShieldAlert size={14} />
          <span>Cybersecurity & Hacking</span>
          <span className="text-[10px] bg-rose-950/80 text-rose-200 px-1.5 py-0.2 rounded border border-rose-800/50">
            {APK_BUNDLES.filter(b => b.category === 'cybersecurity').length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-neutral-800 text-white'
              : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900'
          }`}
        >
          All Bundles ({APK_BUNDLES.length})
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory('sysadmin')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            selectedCategory === 'sysadmin'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/30'
              : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900'
          }`}
        >
          <Cpu size={13} />
          <span>DevOps & Cloud</span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory('development')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            selectedCategory === 'development'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/30'
              : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900'
          }`}
        >
          <Code size={13} />
          <span>Python Lab</span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedCategory('fun')}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            selectedCategory === 'fun'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/30'
              : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-900'
          }`}
        >
          <Sparkles size={13} />
          <span>Aesthetics</span>
        </button>
      </div>

      {/* Cyber Notice Banner when in Cybersecurity category */}
      {selectedCategory === 'cybersecurity' && (
        <div className="bg-gradient-to-r from-rose-950/30 via-neutral-900/50 to-neutral-950/40 border border-rose-900/30 rounded-xl p-3 flex items-start space-x-3 text-xs">
          <div className="bg-rose-900/30 p-2 rounded-lg text-rose-400 shrink-0 mt-0.5 border border-rose-800/30">
            <Flame size={16} />
          </div>
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="font-bold text-rose-200">Ethical Security & Penetration Testing Toolchains</span>
              <span className="text-[10px] bg-rose-950 text-rose-400 font-mono px-1.5 py-0.2 rounded border border-rose-800/40">Alpine x86</span>
            </div>
            <p className="text-neutral-400 leading-relaxed text-[11px]">
              Simulate Kali/BlackArch style toolchains on Alpine Linux. Install bundles with one click or type meta-commands directly in the shell like <span className="font-mono text-rose-300 bg-neutral-950 px-1 py-0.5 rounded border border-neutral-800">apk add networking</span>, <span className="font-mono text-rose-300 bg-neutral-950 px-1 py-0.5 rounded border border-neutral-800">apk add redteam</span>, <span className="font-mono text-rose-300 bg-neutral-950 px-1 py-0.5 rounded border border-neutral-800">apk add cryptography</span>, or <span className="font-mono text-rose-300 bg-neutral-950 px-1 py-0.5 rounded border border-neutral-800">apk add cryptocurrency</span>.
            </p>
          </div>
        </div>
      )}

      {/* Bundle Cards Grid */}
      <div className="grid grid-cols-1 gap-3.5">
        {filteredBundles.map(bundle => {
          const installedCount = bundle.packages.filter(p => installedPackages.includes(p)).length;
          const totalCount = bundle.packages.length;
          const isComplete = installedCount === totalCount;
          const percentage = Math.round((installedCount / totalCount) * 100);
          const isExpanded = expandedBundle === bundle.id;
          const theme = getCategoryTheme(bundle.category, bundle.badge);

          return (
            <div
              key={bundle.id}
              className={`bg-neutral-900/50 border rounded-xl p-4 transition-all shadow-md flex flex-col space-y-3 ${theme.cardBorder}`}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between">
                <div className="flex items-start space-x-3">
                  <div className="p-2 rounded-xl bg-neutral-950 border border-neutral-800/80 flex items-center justify-center shrink-0">
                    {getBundleIcon(bundle.icon)}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h4 className="font-bold text-sm text-neutral-100">{bundle.name}</h4>
                      {bundle.badge && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${theme.badgeBg}`}>
                          {bundle.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-400 mt-0.5">{bundle.tagline}</p>
                  </div>
                </div>

                {/* Progress / Status Pill */}
                <div className="text-right shrink-0">
                  <span className={`text-[10px] font-mono font-bold px-2 py-1 rounded-lg border ${
                    isComplete 
                      ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800/50 flex items-center space-x-1' 
                      : 'bg-neutral-950 text-neutral-400 border-neutral-800'
                  }`}>
                    {isComplete && <Check size={11} className="mr-0.5 inline" />}
                    <span>{installedCount}/{totalCount} Installed</span>
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1">
                <div className="w-full bg-neutral-950 h-1.5 rounded-full overflow-hidden border border-neutral-800/60">
                  <div 
                    className={`h-full transition-all duration-500 ${
                      isComplete ? 'bg-emerald-500' : 'bg-gradient-to-r from-indigo-500 to-rose-500'
                    }`} 
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>

              {/* Package Chips List */}
              <div className="flex flex-wrap gap-1.5 items-center">
                <span className="text-[10px] text-neutral-500 font-semibold mr-1">Packages:</span>
                {bundle.packages.map(pkg => {
                  const isPkgInstalled = installedPackages.includes(pkg);
                  return (
                    <button
                      key={pkg}
                      type="button"
                      onClick={() => handleToggleSinglePackage(pkg)}
                      title={`Click to ${isPkgInstalled ? 'uninstall' : 'install'} ${pkg}`}
                      className={`text-[11px] font-mono px-2 py-0.5 rounded-md border flex items-center space-x-1 transition-all cursor-pointer ${
                        isPkgInstalled
                          ? 'bg-neutral-950 text-emerald-400 border-emerald-900/60 font-semibold'
                          : 'bg-neutral-950/60 text-neutral-400 border-neutral-800 hover:border-neutral-700'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isPkgInstalled ? 'bg-emerald-400' : 'bg-neutral-600'}`} />
                      <span>{pkg}</span>
                    </button>
                  );
                })}
              </div>

              {/* Action Buttons: Batch Install / Uninstall / Toggle Drawer */}
              <div className="flex items-center justify-between pt-2 border-t border-neutral-800/80">
                <button
                  type="button"
                  onClick={() => setExpandedBundle(isExpanded ? null : bundle.id)}
                  className="text-[11px] text-neutral-400 hover:text-neutral-200 flex items-center space-x-1 cursor-pointer"
                >
                  <TermIcon size={12} className={theme.accent} />
                  <span>{isExpanded ? 'Hide Sample Commands' : 'View Sample Commands'}</span>
                </button>

                <div className="flex items-center space-x-2">
                  {isComplete ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleUninstallBundle(bundle)}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-rose-950/20 text-[10px] border border-neutral-800 flex items-center space-x-1 cursor-pointer"
                        title="Uninstall all tools in this bundle"
                      >
                        <Trash2 size={12} />
                        <span className="hidden sm:inline">Uninstall</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (bundle.sampleCommands[0]) {
                            onExecuteCommand(bundle.sampleCommands[0].cmd);
                          }
                        }}
                        className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer"
                      >
                        <Play size={11} className="text-emerald-400" />
                        <span>Run Demo</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleInstallBundle(bundle)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 shadow transition-all cursor-pointer ${theme.btnBg}`}
                    >
                      <Zap size={13} />
                      <span>Install Bundle ({bundle.packages.length} pkgs)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Expandable Sample Commands Drawer */}
              {isExpanded && (
                <div className="bg-neutral-950/80 rounded-xl p-3 border border-neutral-800/80 space-y-2 mt-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-300 border-b border-neutral-900 pb-1.5">
                    <span className="flex items-center space-x-1">
                      <TermIcon size={12} className={theme.accent} />
                      <span>Signature Commands for {bundle.name}</span>
                    </span>
                    <span className="text-[10px] text-neutral-500 font-normal">Click to pipe to terminal</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {bundle.sampleCommands.map((cmdObj, idx) => (
                      <div
                        key={idx}
                        onClick={() => onExecuteCommand(cmdObj.cmd)}
                        className="p-2 rounded-lg bg-neutral-900/60 hover:bg-neutral-800/80 border border-neutral-800 hover:border-neutral-700 text-left flex flex-col justify-between transition-colors group cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] text-neutral-400 font-medium truncate">{cmdObj.desc}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopySampleCmd(cmdObj.cmd);
                            }}
                            className="p-1 rounded bg-neutral-950/70 hover:bg-neutral-700 text-neutral-400 hover:text-emerald-300 shrink-0 cursor-pointer"
                            title="Copy command to clipboard"
                          >
                            {copiedCmd === cmdObj.cmd ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} />}
                          </button>
                        </div>
                        <div className="flex items-center justify-between w-full mt-1 font-mono text-[11px] text-neutral-200">
                          <span className="text-indigo-400 group-hover:text-indigo-300 truncate">$ {cmdObj.cmd}</span>
                          <Play size={10} className="text-neutral-500 group-hover:text-neutral-200 ml-1 shrink-0" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
