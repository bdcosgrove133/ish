import { useState, useEffect, useRef } from 'react';
import { SystemPerformanceMetrics, formatUptimeString } from '../utils/systemMetrics';
import { Cpu, HardDrive, Activity, ChevronUp, X, Gauge } from 'lucide-react';

interface FooterSystemMonitorProps {
  metrics: SystemPerformanceMetrics;
  onRunCommand: (cmd: string) => void;
  onOpenMetrics?: () => void;
}

function getCpuTone(cpu: number) {
  if (cpu >= 80) {
    return {
      text: 'text-rose-400',
      bar: 'bg-rose-500',
      stroke: '#fb7185',
      fill: 'rgba(244, 63, 94, 0.18)'
    };
  }
  if (cpu >= 45) {
    return {
      text: 'text-amber-300',
      bar: 'bg-amber-400',
      stroke: '#fbbf24',
      fill: 'rgba(251, 191, 36, 0.18)'
    };
  }
  return {
    text: 'text-emerald-400',
    bar: 'bg-emerald-400',
    stroke: '#34d399',
    fill: 'rgba(52, 211, 153, 0.16)'
  };
}

function getMemTone(memPct: number) {
  if (memPct >= 85) {
    return {
      text: 'text-rose-400',
      bar: 'bg-rose-500',
      stroke: '#fb7185',
      fill: 'rgba(244, 63, 94, 0.18)'
    };
  }
  if (memPct >= 65) {
    return {
      text: 'text-amber-300',
      bar: 'bg-amber-400',
      stroke: '#fbbf24',
      fill: 'rgba(251, 191, 36, 0.18)'
    };
  }
  return {
    text: 'text-indigo-300',
    bar: 'bg-indigo-400',
    stroke: '#818cf8',
    fill: 'rgba(129, 140, 248, 0.18)'
  };
}

function MiniSparkline({
  values,
  stroke,
  fill,
  width = 44,
  height = 16
}: {
  values: number[];
  stroke: string;
  fill?: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const stepX = width / (values.length - 1);
  const points = values.map((val, idx) => {
    const x = idx * stepX;
    const clamped = Math.max(0, Math.min(100, val));
    const y = height - (clamped / 100) * (height - 2) - 1;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const linePath = `M ${points.join(' L ')}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      {fill && <path d={areaPath} fill={fill} />}
      <path d={linePath} fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function FooterSystemMonitor({
  metrics,
  onRunCommand,
  onOpenMetrics
}: FooterSystemMonitorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const cpuTone = getCpuTone(metrics.cpu);
  const memTone = getMemTone(metrics.memoryPercent);

  return (
    <div className="relative" ref={containerRef}>
      {/* Compact Live Footer Telemetry Bar */}
      <button
        type="button"
        id="footer-cpu-mem-monitor"
        onClick={() => setIsOpen(prev => !prev)}
        className={`flex items-center gap-2 sm:gap-2.5 px-2.5 py-1 rounded-lg border font-mono text-xs transition-all cursor-pointer select-none ${
          isOpen
            ? 'bg-neutral-900 border-indigo-500/80 ring-1 ring-indigo-500/30 shadow-md'
            : 'bg-neutral-900/90 hover:bg-neutral-900 border-neutral-700/80 hover:border-neutral-600'
        }`}
        title={`Live iSH System Monitor — Task: ${metrics.activeTask} · Load: ${metrics.loadAvg.join(', ')} (click for details)`}
        aria-expanded={isOpen}
      >
        {/* Live Activity Dot */}
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          {metrics.isBusy && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80" />
          )}
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              metrics.isBusy ? 'bg-amber-400' : 'bg-emerald-400'
            }`}
          />
        </span>

        {/* CPU Utilization */}
        <div className="flex items-center space-x-1.5" id="footer-cpu-readout">
          <Cpu size={13} className={cpuTone.text} />
          <span className="text-[11px] font-sans font-semibold text-neutral-400">CPU</span>
          <span className={`font-bold tabular-nums text-xs ${cpuTone.text}`}>
            {metrics.cpu.toFixed(1)}%
          </span>
          <div className="hidden sm:block w-10 h-1.5 bg-neutral-800 rounded-full overflow-hidden border border-neutral-700/60">
            <div
              className={`h-full transition-all duration-500 ${cpuTone.bar}`}
              style={{ width: `${Math.min(100, metrics.cpu)}%` }}
            />
          </div>
        </div>

        {/* Live Sparkline on larger screens */}
        <div className="hidden lg:flex items-center px-0.5">
          <MiniSparkline values={metrics.cpuHistory.slice(-18)} stroke={cpuTone.stroke} fill={cpuTone.fill} width={40} height={15} />
        </div>

        <span className="text-neutral-700">|</span>

        {/* Memory Utilization */}
        <div className="flex items-center space-x-1.5" id="footer-mem-readout">
          <HardDrive size={13} className={memTone.text} />
          <span className="text-[11px] font-sans font-semibold text-neutral-400">MEM</span>
          <span className={`font-bold tabular-nums text-xs ${memTone.text}`}>
            {Math.round(metrics.memoryUsedMb)}
            <span className="hidden sm:inline text-neutral-400 font-normal">/{metrics.memoryTotalMb}M</span>
            <span className="sm:hidden">M</span>
          </span>
          <span className="hidden md:inline text-[11px] text-neutral-400 tabular-nums">
            ({Math.round(metrics.memoryPercent)}%)
          </span>
          <div className="hidden sm:block w-10 h-1.5 bg-neutral-800 rounded-full overflow-hidden border border-neutral-700/60">
            <div
              className={`h-full transition-all duration-500 ${memTone.bar}`}
              style={{ width: `${Math.min(100, metrics.memoryPercent)}%` }}
            />
          </div>
        </div>

        <ChevronUp
          size={13}
          className={`text-neutral-500 transition-transform duration-200 hidden xs:inline ${
            isOpen ? 'rotate-180 text-indigo-400' : ''
          }`}
        />
      </button>

      {/* Upward Detailed Live Telemetry Popover */}
      {isOpen && (
        <div
          id="footer-system-monitor-popover"
          className="fixed sm:absolute bottom-24 sm:bottom-full left-2 right-2 sm:left-0 sm:right-auto sm:mb-2 sm:w-[370px] bg-neutral-950 border border-neutral-700 rounded-2xl shadow-2xl p-4 z-50 space-y-3.5 text-xs font-sans"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 rounded-lg bg-indigo-950/80 border border-indigo-700/60 text-indigo-300">
                <Activity size={15} />
              </div>
              <div>
                <h4 className="font-bold text-neutral-100 text-xs sm:text-sm">
                  Alpine System Utilization
                </h4>
                <p className="text-[11px] font-mono text-neutral-400">
                  iSH-JIT x86 · Task: <span className="text-emerald-300">{metrics.activeTask}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              title="Close monitor"
            >
              <X size={15} />
            </button>
          </div>

          {/* CPU Card */}
          <div className="bg-neutral-900/70 border border-neutral-800 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1.5">
                <Cpu size={14} className={cpuTone.text} />
                <span className="font-bold text-neutral-200">CPU Load (x86 JIT)</span>
              </div>
              <span className={`font-mono font-bold text-sm tabular-nums ${cpuTone.text}`}>
                {metrics.cpu.toFixed(1)}%
              </span>
            </div>

            <div className="w-full h-2 bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
              <div
                className={`h-full transition-all duration-500 ${cpuTone.bar}`}
                style={{ width: `${Math.min(100, metrics.cpu)}%` }}
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <MiniSparkline
                values={metrics.cpuHistory.slice(-24)}
                stroke={cpuTone.stroke}
                fill={cpuTone.fill}
                width={185}
                height={26}
              />
              <div className="text-right font-mono text-[11px] text-neutral-400 tabular-nums">
                <div>load avg</div>
                <div className="text-neutral-200 font-semibold">
                  {metrics.loadAvg.map(n => n.toFixed(2)).join(' ')}
                </div>
              </div>
            </div>
          </div>

          {/* Memory Card */}
          <div className="bg-neutral-900/70 border border-neutral-800 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1.5">
                <HardDrive size={14} className={memTone.text} />
                <span className="font-bold text-neutral-200">Memory Usage</span>
              </div>
              <span className={`font-mono font-bold text-sm tabular-nums ${memTone.text}`}>
                {metrics.memoryUsedMb.toFixed(1)} / {metrics.memoryTotalMb} MB
              </span>
            </div>

            <div className="w-full h-2 bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
              <div
                className={`h-full transition-all duration-500 ${memTone.bar}`}
                style={{ width: `${Math.min(100, metrics.memoryPercent)}%` }}
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <MiniSparkline
                values={metrics.memoryHistory.slice(-24)}
                stroke={memTone.stroke}
                fill={memTone.fill}
                width={185}
                height={26}
              />
              <div className="text-right font-mono text-[11px] text-neutral-400 tabular-nums">
                <div>mem: {metrics.memoryPercent.toFixed(1)}%</div>
                <div className="text-neutral-300">
                  swap: {metrics.swapUsedMb.toFixed(1)}/{metrics.swapTotalMb}M
                </div>
              </div>
            </div>
          </div>

          {/* Runtime Metadata & Actions */}
          <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400 px-0.5 tabular-nums">
            <span>Procs: <strong className="text-neutral-200">{metrics.processCount}</strong></span>
            <span>Uptime: <strong className="text-neutral-200">{formatUptimeString(metrics.uptimeSeconds)}</strong></span>
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-neutral-800">
            <button
              type="button"
              onClick={() => {
                onRunCommand('free -m');
                setIsOpen(false);
              }}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 font-mono font-semibold text-xs border border-neutral-700 cursor-pointer transition-colors"
            >
              $ free -m
            </button>
            <button
              type="button"
              onClick={() => {
                onRunCommand('ps aux');
                setIsOpen(false);
              }}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 font-mono font-semibold text-xs border border-neutral-700 cursor-pointer transition-colors"
            >
              $ ps aux
            </button>
            {onOpenMetrics && (
              <button
                type="button"
                onClick={() => {
                  onOpenMetrics();
                  setIsOpen(false);
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center justify-center space-x-1 cursor-pointer transition-colors"
              >
                <Gauge size={13} />
                <span>Full View</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
