'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Clock, Layers, X, XCircle } from 'lucide-react';
import { useBackgroundTasks } from '@/context/BackgroundTaskContext';

function formatDurationSeconds(sec: number): string {
    const safe = Math.max(0, Math.round(sec));
    if (safe < 60) return `${safe} sn`;
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    return rem > 0 ? `${mins} dk ${rem} sn` : `${mins} dk`;
}

export default function BackgroundTaskTray() {
    const { tasks, dismissTask } = useBackgroundTasks();
    const [collapsed, setCollapsed] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());

    const hasRunning = tasks.some((t) => t.status === 'running');

    useEffect(() => {
        if (!hasRunning) return;
        const interval = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(interval);
    }, [hasRunning]);

    if (tasks.length === 0) return null;

    const runningCount = tasks.filter((t) => t.status === 'running').length;

    return (
        <div
            className="fixed bottom-5 right-5 z-[100000] w-[360px] max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
            role="status"
            aria-live="polite"
        >
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                <div className="flex items-center gap-2 min-w-0">
                    <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                            runningCount > 0 ? 'bg-primary animate-pulse' : 'bg-emerald-500'
                        }`}
                    />
                    <Layers size={15} className="text-slate-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 truncate">
                        {runningCount > 0
                            ? `Devam Eden İşlemler (${runningCount})`
                            : 'İşlem Durumu'}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => setCollapsed((prev) => !prev)}
                    className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors"
                    aria-label={collapsed ? 'Genişlet' : 'Daralt'}
                >
                    {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>
            </div>

            {!collapsed && (
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {tasks.map((task) => {
                        const elapsedSec = Math.max(0, Math.floor((nowMs - task.startedAt) / 1000));
                        const barColor =
                            task.status === 'failed'
                                ? 'bg-rose-500'
                                : task.status === 'completed'
                                  ? 'bg-emerald-500'
                                  : 'bg-primary';

                        return (
                            <div key={task.jobId} className="p-3.5 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        {task.status === 'completed' ? (
                                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                                        ) : task.status === 'failed' ? (
                                            <XCircle size={15} className="text-rose-600 shrink-0" />
                                        ) : (
                                            <Clock size={15} className="text-primary shrink-0" />
                                        )}
                                        <span className="text-xs font-bold text-slate-900 truncate">
                                            {task.title}
                                        </span>
                                    </div>
                                    {task.status !== 'running' && (
                                        <button
                                            type="button"
                                            onClick={() => dismissTask(task.jobId)}
                                            className="p-0.5 text-slate-400 hover:text-rose-600 rounded transition-colors shrink-0"
                                            aria-label="Kapat"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>

                                <p className="text-[11px] text-slate-600 leading-snug break-words">
                                    {task.status === 'failed' && task.error ? task.error : task.stage}
                                </p>

                                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                        style={{ width: `${Math.max(4, Math.min(100, task.percent))}%` }}
                                    />
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                                    <span className="font-semibold text-slate-700">
                                        %{task.percent}
                                        {typeof task.totalItems === 'number' && task.totalItems > 0
                                            ? ` • ${(task.processedItems || 0).toLocaleString('tr-TR')} / ${task.totalItems.toLocaleString('tr-TR')}`
                                            : ''}
                                    </span>
                                    <span>
                                        {task.status === 'running'
                                            ? task.etaSeconds !== null
                                                ? `Tahmini kalan: ~${formatDurationSeconds(task.etaSeconds)}`
                                                : `Geçen: ${formatDurationSeconds(elapsedSec)}`
                                            : task.status === 'completed'
                                              ? 'Tamamlandı'
                                              : 'Başarısız'}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
