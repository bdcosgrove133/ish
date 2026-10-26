import React, { useState } from 'react';
import { PREMADE_WORKFLOWS, Workflow, WorkflowStep } from '../utils/workflows';
import { 
  ShieldAlert, 
  Key, 
  Coins, 
  Terminal as TermIcon, 
  Play, 
  CheckCircle, 
  AlertCircle, 
  Clock, 
  Search, 
  ArrowRight,
  Download,
  Copy,
  ChevronDown,
  ChevronUp,
  Cpu,
  Layers,
  Sparkles
} from 'lucide-react';

interface WorkflowsProps {
  installedPackages: string[];
  setInstalledPackages: React.Dispatch<React.SetStateAction<string[]>>;
  onExecuteCommand: (cmd: string) => void;
}

export default function Workflows({
  installedPackages,
  setInstalledPackages,
  onExecuteCommand
}: WorkflowsProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'hacking' | 'cryptography' | 'cryptocurrency'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedWorkflows, setExpandedWorkflows] = useState<Record<string, boolean>>({
    'crypto-rsa-aes': true,
    'crypto-btc-mining': true,
    'hack-recon-surface': true
  });
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [runningPipelineId, setRunningPipelineId] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedWorkflows(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedCmd(text);
    setTimeout(() => setCopiedCmd(null), 2000);
  };

  const handleInstallMissing = (required: string[]) => {
    const missing = required.filter(p => !installedPackages.includes(p));
    if (missing.length === 0) return;
    const cmd = `apk add ${missing.join(' ')}`;
    onExecuteCommand(cmd);
    setInstalledPackages(prev => Array.from(new Set([...prev, ...missing])));
  };

  const handleRunFullWorkflow = (workflow: Workflow) => {
    setRunningPipelineId(workflow.id);
    
    // First, install missing packages if any
    const missing = workflow.requiredPackages.filter(p => !installedPackages.includes(p));
    let stepDelay = 200;

    if (missing.length > 0) {
      setTimeout(() => {
        onExecuteCommand(`apk add ${missing.join(' ')}`);
        setInstalledPackages(prev => Array.from(new Set([...prev, ...missing])));
      }, stepDelay);
      stepDelay += 1200;
    }

    // Execute each non-apk step sequentially with pacing for realistic terminal output
    workflow.steps.forEach((step, index) => {
      // If step 1 is just `apk add`, we already handled it
      if (step.command.startsWith('apk add') && missing.length === 0) {
        return;
      }
      setTimeout(() => {
        onExecuteCommand(step.command);
        if (index === workflow.steps.length - 1) {
          setTimeout(() => setRunningPipelineId(null), 800);
        }
      }, stepDelay);
      stepDelay += 1400;
    });
  };

  const filteredWorkflows = PREMADE_WORKFLOWS.filter(wf => {
    const matchesCat = selectedCategory === 'all' || wf.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch = !q || 
      wf.title.toLowerCase().includes(q) || 
      wf.description.toLowerCase().includes(q) ||
      wf.objective.toLowerCase().includes(q) ||
      wf.badge.toLowerCase().includes(q) ||
      wf.steps.some(s => s.command.toLowerCase().includes(q) || s.title.toLowerCase().includes(q));
    return matchesCat && matchesSearch;
  });

  const getCategoryMeta = (cat: 'hacking' | 'cryptography' | 'cryptocurrency') => {
    switch (cat) {
      case 'hacking':
        return {
          icon: ShieldAlert,
          color: 'text-rose-400',
          bg: 'bg-rose-950/40 border-rose-800/40',
          badgeBg: 'bg-rose-900/60 text-rose-300 border-rose-700/50',
          buttonBg: 'bg-rose-600 hover:bg-rose-500'
        };
      case 'cryptography':
        return {
          icon: Key,
          color: 'text-indigo-400',
          bg: 'bg-indigo-950/40 border-indigo-800/40',
          badgeBg: 'bg-indigo-900/60 text-indigo-300 border-indigo-700/50',
          buttonBg: 'bg-indigo-600 hover:bg-indigo-500'
        };
      case 'cryptocurrency':
        return {
          icon: Coins,
          color: 'text-amber-400',
          bg: 'bg-amber-950/40 border-amber-800/40',
          badgeBg: 'bg-amber-900/60 text-amber-300 border-amber-700/50',
          buttonBg: 'bg-amber-600 hover:bg-amber-500'
        };
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Top Banner & Filter Controls */}
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-xl p-3.5 space-y-3 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center space-x-2">
              <Sparkles size={16} className="text-amber-400" />
              <h2 className="text-sm font-bold text-neutral-100 uppercase tracking-wide">
                Pre-Made Command Workflows
              </h2>
              <span className="text-[10px] bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded-full font-mono">
                {PREMADE_WORKFLOWS.length} Runbooks
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Multi-step objective runbooks for ethical hacking, modern ciphers, and blockchain networks.
            </p>
          </div>

          {/* Search Box */}
          <div className="relative min-w-[200px] sm:w-64">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search workflows, tools, ciphers..."
              className="w-full bg-neutral-950 border border-neutral-800 text-neutral-200 text-xs rounded-lg pl-8 pr-3 py-1.5 focus:border-indigo-500 outline-none placeholder:text-neutral-600"
            />
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-neutral-800/60">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
              selectedCategory === 'all'
                ? 'bg-neutral-200 text-neutral-950 font-bold shadow'
                : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-neutral-200'
            }`}
          >
            All Workflows ({PREMADE_WORKFLOWS.length})
          </button>
          
          <button
            onClick={() => setSelectedCategory('hacking')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
              selectedCategory === 'hacking'
                ? 'bg-rose-600 text-white font-bold shadow shadow-rose-950/40'
                : 'bg-neutral-950 border border-neutral-800 text-rose-400 hover:bg-rose-950/20'
            }`}
          >
            <ShieldAlert size={13} />
            <span>Hacking & Recon (2)</span>
          </button>

          <button
            onClick={() => setSelectedCategory('cryptography')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
              selectedCategory === 'cryptography'
                ? 'bg-indigo-600 text-white font-bold shadow shadow-indigo-950/40'
                : 'bg-neutral-950 border border-neutral-800 text-indigo-400 hover:bg-indigo-950/20'
            }`}
          >
            <Key size={13} />
            <span>Cryptography & PKI (2)</span>
          </button>

          <button
            onClick={() => setSelectedCategory('cryptocurrency')}
            className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
              selectedCategory === 'cryptocurrency'
                ? 'bg-amber-600 text-white font-bold shadow shadow-amber-950/40'
                : 'bg-neutral-950 border border-neutral-800 text-amber-400 hover:bg-amber-950/20'
            }`}
          >
            <Coins size={13} />
            <span>Cryptocurrency & EVM (2)</span>
          </button>
        </div>
      </div>

      {/* Workflows List */}
      <div className="space-y-4">
        {filteredWorkflows.length === 0 ? (
          <div className="p-8 text-center bg-neutral-900/30 border border-neutral-800 rounded-xl">
            <p className="text-sm text-neutral-400">No workflows found matching "{searchQuery}".</p>
            <button
              onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
              className="mt-2 text-xs text-indigo-400 hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filteredWorkflows.map(wf => {
            const meta = getCategoryMeta(wf.category);
            const Icon = meta.icon;
            const isExpanded = !!expandedWorkflows[wf.id];
            const missingPkgs = wf.requiredPackages.filter(p => !installedPackages.includes(p));
            const allDepsInstalled = missingPkgs.length === 0;
            const isRunning = runningPipelineId === wf.id;

            return (
              <div 
                key={wf.id}
                className="bg-neutral-900/40 border border-neutral-800 rounded-xl overflow-hidden shadow-md transition-all hover:border-neutral-700/80"
              >
                {/* Header Summary */}
                <div className="p-4 flex flex-col space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start space-x-3">
                      <div className={`p-2.5 rounded-xl border ${meta.bg} shrink-0 mt-0.5`}>
                        <Icon size={20} className={meta.color} />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-neutral-100">{wf.title}</h3>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeBg}`}>
                            {wf.badge}
                          </span>
                          <span className="text-[10px] bg-neutral-800 text-neutral-300 font-medium px-2 py-0.5 rounded">
                            {wf.difficulty}
                          </span>
                          <span className="text-[10px] text-neutral-400 flex items-center font-mono">
                            <Clock size={11} className="mr-1 text-neutral-500" />
                            {wf.duration}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                          {wf.tagline}
                        </p>
                      </div>
                    </div>

                    {/* Toggle and Fast Run */}
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        onClick={() => handleRunFullWorkflow(wf)}
                        disabled={isRunning}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all text-white shadow-sm ${
                          isRunning ? 'bg-neutral-700 cursor-wait' : meta.buttonBg
                        }`}
                        title="Executes all workflow steps in order into the terminal"
                      >
                        <Play size={12} className={isRunning ? 'animate-spin' : 'fill-white'} />
                        <span>{isRunning ? 'Running...' : 'Run Pipeline'}</span>
                      </button>

                      <button
                        onClick={() => toggleExpand(wf.id)}
                        className="p-1.5 rounded-lg bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 transition-colors"
                        title={isExpanded ? 'Collapse Steps' : 'Expand Steps'}
                      >
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Objective Callout Box */}
                  <div className="bg-neutral-950/60 border border-neutral-800/80 rounded-lg p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-neutral-300 text-[11px] block uppercase tracking-wider text-indigo-400">
                        Target Objective:
                      </span>
                      <p className="text-neutral-300 mt-0.5">{wf.objective}</p>
                    </div>

                    {/* Required Packages Status */}
                    <div className="flex items-center space-x-2 shrink-0 pt-2 sm:pt-0 sm:border-l sm:border-neutral-800 sm:pl-3">
                      <div className="text-[11px]">
                        <span className="text-neutral-500 block text-[9px] uppercase font-semibold">Dependencies</span>
                        <div className="flex items-center space-x-1 mt-0.5">
                          {wf.requiredPackages.map(pkg => {
                            const isInstalled = installedPackages.includes(pkg);
                            return (
                              <span 
                                key={pkg}
                                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                  isInstalled 
                                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/50' 
                                    : 'bg-amber-950/60 text-amber-300 border-amber-800/50'
                                }`}
                                title={isInstalled ? `${pkg} is installed` : `${pkg} missing`}
                              >
                                {pkg} {isInstalled ? '✓' : '✗'}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {!allDepsInstalled && (
                        <button
                          onClick={() => handleInstallMissing(wf.requiredPackages)}
                          className="px-2 py-1 rounded text-[10px] font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center space-x-1 ml-1"
                          title="Installs missing packages with apk add"
                        >
                          <Download size={10} />
                          <span>Install</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Step-by-Step Runbook */}
                {isExpanded && (
                  <div className="border-t border-neutral-800 bg-neutral-950/40 p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs text-neutral-400 border-b border-neutral-800/60 pb-2">
                      <span className="font-semibold uppercase tracking-wider text-[10px]">
                        Execution Runbook ({wf.steps.length} Steps)
                      </span>
                      <span className="text-[10px] text-neutral-500 font-mono">
                        Click '▶ Run' to execute individual step in terminal
                      </span>
                    </div>

                    <div className="space-y-3">
                      {wf.steps.map(step => {
                        return (
                          <div 
                            key={step.stepNumber}
                            className="bg-neutral-900/60 border border-neutral-800/80 rounded-xl p-3 flex flex-col space-y-2 hover:border-neutral-700 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center space-x-2">
                                <span className="w-5 h-5 rounded-full bg-neutral-800 text-neutral-300 flex items-center justify-center text-[10px] font-bold font-mono shrink-0">
                                  {step.stepNumber}
                                </span>
                                <h4 className="text-xs font-semibold text-neutral-200">
                                  {step.title}
                                </h4>
                              </div>

                              <div className="flex items-center space-x-1.5 shrink-0">
                                <button
                                  onClick={() => handleCopy(step.command)}
                                  className="p-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-neutral-200 transition-colors"
                                  title="Copy command"
                                >
                                  {copiedCmd === step.command ? (
                                    <CheckCircle size={12} className="text-emerald-400" />
                                  ) : (
                                    <Copy size={12} />
                                  )}
                                </button>

                                <button
                                  onClick={() => onExecuteCommand(step.command)}
                                  className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-semibold flex items-center space-x-1 transition-colors shadow-sm"
                                  title="Execute in active shell"
                                >
                                  <Play size={10} className="fill-white" />
                                  <span>Run Step</span>
                                </button>
                              </div>
                            </div>

                            {/* Command Snippet */}
                            <div className="bg-neutral-950 border border-neutral-800/80 rounded-lg p-2 font-mono text-[11px] text-emerald-400 flex items-center justify-between overflow-x-auto">
                              <div className="flex items-center space-x-2">
                                <span className="text-neutral-500 select-none">$</span>
                                <span className="break-all">{step.command}</span>
                              </div>
                            </div>

                            {/* Educational Explanation */}
                            <p className="text-[11px] text-neutral-400 leading-relaxed pl-1">
                              💡 <span className="text-neutral-300 font-medium">{step.explanation}</span>
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
