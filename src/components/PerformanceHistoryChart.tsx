import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine
} from 'recharts';
import { SystemPerformanceMetrics, formatUptimeString } from '../utils/systemMetrics';
import { Activity, Cpu, HardDrive, Flame, Play } from 'lucide-react';

interface PerformanceHistoryChartProps {
  metrics?: SystemPerformanceMetrics;
  fallbackCpu: number;
  fallbackRamMb: number;
  fallbackRamTotalMb: number;
  onExecuteCommand: (cmd: string) => void;
}

interface ChartPoint {
  timeLabel: string;
  cpu: number;
  memoryPercent: number;
  memoryUsedMb: number;
  activeTask: string;
}

export default function PerformanceHistoryChart({
  metrics,
  fallbackCpu,
  fallbackRamMb,
  fallbackRamTotalMb,
  onExecuteCommand
}: PerformanceHistoryChartProps) {
  const [showCpu, setShowCpu] = useState(true);
  const [showMemory, setShowMemory] = useState(true);

  const chartData: ChartPoint[] = useMemo(() => {
    if (metrics?.performanceHistory && metrics.performanceHistory.length > 0) {
      return metrics.performanceHistory;
    }
    const now = Date.now();
    const fallbackPct = Number(((fallbackRamMb / Math.max(1, fallbackRamTotalMb)) * 100).toFixed(1));
    return Array.from({ length: 60 }, (_, idx) => {
      const ts = now - (59 - idx) * 1000;
      return {
        timeLabel: new Date(ts).toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }),
        cpu: fallbackCpu,
        memoryPercent: fallbackPct,
        memoryUsedMb: fallbackRamMb,
        activeTask: 'ash (idle)'
      };
    });
  }, [metrics?.performanceHistory, fallbackCpu, fallbackRamMb, fallbackRamTotalMb]);

  const stats = useMemo(() => {
    const latest = chartData[chartData.length - 1];
    let peakCpu = 0;
    let peakMemPct = 0;
    let spikeCount = 0;

    for (const point of chartData) {
      if (point.cpu > peakCpu) peakCpu = point.cpu;
      if (point.memoryPercent > peakMemPct) peakMemPct = point.memoryPercent;
      if (point.cpu >= 25) spikeCount += 1;
    }

    const avgCpu =
      chartData.reduce((acc, p) => acc + p.cpu, 0) / Math.max(1, chartData.length);

    return {
      currentCpu: latest?.cpu ?? fallbackCpu,
      currentMemPct: latest?.memoryPercent ?? 0,
      currentMemMb: latest?.memoryUsedMb ?? fallbackRamMb,
      peakCpu: Number(peakCpu.toFixed(1)),
      peakMemPct: Number(peakMemPct.toFixed(1)),
      avgCpu: Number(avgCpu.toFixed(1)),
      spikeCount
    };
  }, [chartData, fallbackCpu, fallbackRamMb]);

  const memTotalMb = metrics?.memoryTotalMb ?? fallbackRamTotalMb;

  return (
    <div
      className="bg-neutral-900/40 border border-neutral-800/80 rounded-xl p-4 flex flex-col space-y-3.5 shadow-md"
      id="roots-performance-history-widget"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Activity size={18} className="text-emerald-400" />
          <h3 className="text-sm font-semibold text-neutral-200">
            Performance History (Last 60s)
          </h3>
          <span className="text-[10px] font-mono tabular-nums bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 px-1.5 py-0.5 rounded inline-flex items-center space-x-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>1s sample</span>
          </span>
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            id="perf-toggle-cpu-btn"
            onClick={() => setShowCpu(prev => (prev && !showMemory ? true : !prev))}
            className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer flex items-center space-x-1.5 ${
              showCpu
                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600/70'
                : 'bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-neutral-300'
            }`}
            title="Toggle CPU % line"
          >
            <span className="w-2 h-0.5 bg-emerald-400 rounded-full" />
            <span>CPU %</span>
          </button>
          <button
            type="button"
            id="perf-toggle-mem-btn"
            onClick={() => setShowMemory(prev => (prev && !showCpu ? true : !prev))}
            className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer flex items-center space-x-1.5 ${
              showMemory
                ? 'bg-indigo-950/80 text-indigo-300 border-indigo-600/70'
                : 'bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-neutral-300'
            }`}
            title="Toggle Memory % line"
          >
            <span className="w-2 h-0.5 bg-indigo-400 rounded-full" />
            <span>MEM %</span>
          </button>
          <button
            type="button"
            id="perf-test-spike-btn"
            onClick={() => onExecuteCommand('openssl rand -hex 16')}
            className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-neutral-700 text-[10px] font-semibold flex items-center space-x-1 cursor-pointer"
            title="Execute a command in the terminal to observe a live CPU/Memory spike"
          >
            <Play size={10} />
            <span>Test Spike</span>
          </button>
        </div>
      </div>

      {/* Live Telemetry Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-neutral-950/70 border border-neutral-800/80 rounded-xl px-3 py-2">
          <div className="flex items-center justify-between text-[10px] text-neutral-400">
            <span>Current CPU</span>
            <Cpu size={12} className="text-emerald-400" />
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
            {stats.currentCpu.toFixed(1)}%
          </div>
          <div className="text-[10px] font-mono text-neutral-500 tabular-nums">
            60s avg: {stats.avgCpu}%
          </div>
        </div>

        <div className="bg-neutral-950/70 border border-neutral-800/80 rounded-xl px-3 py-2">
          <div className="flex items-center justify-between text-[10px] text-neutral-400">
            <span>Current Memory</span>
            <HardDrive size={12} className="text-indigo-400" />
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-indigo-300 mt-0.5">
            {stats.currentMemPct.toFixed(1)}%
          </div>
          <div className="text-[10px] font-mono text-neutral-500 tabular-nums">
            {Math.round(stats.currentMemMb)} / {memTotalMb} MB
          </div>
        </div>

        <div className="bg-neutral-950/70 border border-neutral-800/80 rounded-xl px-3 py-2">
          <div className="flex items-center justify-between text-[10px] text-neutral-400">
            <span>Peak CPU (60s)</span>
            <Flame size={12} className="text-amber-400" />
          </div>
          <div
            className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
              stats.peakCpu >= 50
                ? 'text-rose-400'
                : stats.peakCpu >= 25
                ? 'text-amber-300'
                : 'text-neutral-100'
            }`}
          >
            {stats.peakCpu.toFixed(1)}%
          </div>
          <div className="text-[10px] font-mono text-neutral-500 tabular-nums">
            Peak MEM: {stats.peakMemPct.toFixed(1)}%
          </div>
        </div>

        <div className="bg-neutral-950/70 border border-neutral-800/80 rounded-xl px-3 py-2">
          <div className="flex items-center justify-between text-[10px] text-neutral-400">
            <span>Spikes (&ge;25%)</span>
            <Activity size={12} className="text-rose-400" />
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-neutral-100 mt-0.5">
            {stats.spikeCount}
            <span className="text-[11px] font-normal text-neutral-500 ml-1">samples</span>
          </div>
          <div className="text-[10px] font-mono text-neutral-500 truncate">
            Task: {metrics?.activeTask || 'ash (idle)'}
          </div>
        </div>
      </div>

      {/* Recharts 60-Second Line Chart */}
      <div
        className="w-full h-[260px] sm:h-[290px] min-w-0 bg-neutral-950/80 border border-neutral-800/90 rounded-xl p-2.5 sm:p-3"
        id="performance-history-line-chart"
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 2 }}>
            <CartesianGrid stroke="#262626" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="timeLabel"
              stroke="#737373"
              tick={{ fill: '#737373', fontSize: 10, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={{ stroke: '#262626' }}
              minTickGap={28}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              stroke="#737373"
              tick={{ fill: '#737373', fontSize: 10, fontFamily: 'monospace' }}
              tickLine={false}
              axisLine={false}
              unit="%"
            />
            <ReferenceLine
              y={75}
              stroke="#f59e0b"
              strokeDasharray="4 4"
              strokeOpacity={0.45}
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload || payload.length === 0) return null;
                const point = payload[0]?.payload as ChartPoint | undefined;
                return (
                  <div className="bg-neutral-950/95 border border-neutral-700 rounded-xl px-3 py-2 shadow-xl text-[11px] font-mono space-y-1">
                    <div className="text-neutral-300 font-bold border-b border-neutral-800 pb-1">
                      {label}
                    </div>
                    {point && (
                      <>
                        {showCpu && (
                          <div className="flex items-center justify-between gap-4 text-emerald-300">
                            <span>CPU Load:</span>
                            <span className="font-bold tabular-nums">{point.cpu.toFixed(1)}%</span>
                          </div>
                        )}
                        {showMemory && (
                          <div className="flex items-center justify-between gap-4 text-indigo-300">
                            <span>Memory:</span>
                            <span className="font-bold tabular-nums">
                              {point.memoryPercent.toFixed(1)}% ({Math.round(point.memoryUsedMb)} MB)
                            </span>
                          </div>
                        )}
                        <div className="text-[10px] text-neutral-400 pt-0.5 border-t border-neutral-800/80">
                          Task: <span className="text-amber-300">{point.activeTask}</span>
                        </div>
                      </>
                    )}
                  </div>
                );
              }}
            />
            {showCpu && (
              <Line
                type="monotone"
                dataKey="cpu"
                name="CPU %"
                stroke="#34d399"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: '#34d399', stroke: '#052e16', strokeWidth: 1.5 }}
                isAnimationActive={false}
              />
            )}
            {showMemory && (
              <Line
                type="monotone"
                dataKey="memoryPercent"
                name="Memory %"
                stroke="#818cf8"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: '#818cf8', stroke: '#1e1b4b', strokeWidth: 1.5 }}
                isAnimationActive={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Footer Info Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-400 px-0.5">
        <span>
          Window: <strong className="text-neutral-200">{chartData.length}s</strong> rolling buffer
        </span>
        {metrics && (
          <span>
            Load avg:{' '}
            <strong className="text-neutral-200">
              {metrics.loadAvg.map(n => n.toFixed(2)).join(' ')}
            </strong>{' '}
            · Uptime:{' '}
            <strong className="text-neutral-200">{formatUptimeString(metrics.uptimeSeconds)}</strong>
          </span>
        )}
      </div>
    </div>
  );
}
