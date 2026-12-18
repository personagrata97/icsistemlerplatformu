'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { clsx } from 'clsx';

export interface WorkflowStepItem {
    label: string;
    detail?: React.ReactNode;
}

export interface WorkflowStepperProps {
    steps: Array<string | WorkflowStepItem>;
    currentIndex: number;
    variant?: 'line' | 'cards';
    title?: string;
    className?: string;
}

const normalizeStep = (step: string | WorkflowStepItem): WorkflowStepItem =>
    typeof step === 'string' ? { label: step } : step;

export default function WorkflowStepper({
    steps,
    currentIndex,
    variant = 'line',
    title,
    className = '',
}: WorkflowStepperProps) {
    const normalizedSteps = steps.map(normalizeStep);
    const total = normalizedSteps.length;

    if (variant === 'cards') {
        const gridCols =
            total >= 6
                ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-6'
                : total === 5
                ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'
                : 'grid-cols-2 sm:grid-cols-4';

        return (
            <div className={clsx('bg-slate-50 p-4 rounded-xl border border-slate-200', className)}>
                {title && <h4 className="text-xs font-bold text-slate-700 mb-3">{title}</h4>}
                <div className={clsx('grid gap-2 text-center text-[11px]', gridCols)}>
                    {normalizedSteps.map((item, idx) => {
                        const isDone = currentIndex >= idx;
                        const isCurrent = currentIndex === idx;
                        return (
                            <div
                                key={`${item.label}-${idx}`}
                                className={clsx(
                                    'p-2.5 rounded-lg border transition-colors',
                                    isCurrent
                                        ? 'bg-primary/10 border-primary/40 text-primary font-bold'
                                        : isDone
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                        : 'bg-white border-slate-200 text-slate-400'
                                )}
                            >
                                <div className="text-[10px] font-semibold leading-tight">{item.label}</div>
                                {item.detail !== undefined && item.detail !== null && (
                                    <div className="mt-1 tabular-nums text-[10px]">{item.detail}</div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    const progressPercent = total > 1 && currentIndex > 0 ? Math.min(100, (currentIndex / (total - 1)) * 100) : 0;

    return (
        <div className={clsx('overflow-x-auto py-2 px-1 -mx-1', className)}>
            <div className="flex justify-between relative min-w-[600px]">
                {normalizedSteps.map((item, index) => {
                    const isCompleted = index < currentIndex;
                    const isCurrent = index === currentIndex;
                    return (
                        <div key={`${item.label}-${index}`} className="flex flex-col items-center flex-1 min-w-0 px-1 relative z-10">
                            <div
                                className={clsx(
                                    'w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold transition-all shrink-0',
                                    isCompleted
                                        ? 'bg-primary text-white shadow-sm'
                                        : isCurrent
                                        ? 'bg-primary text-white ring-4 ring-primary/15 shadow-sm'
                                        : 'bg-slate-200 text-slate-500'
                                )}
                            >
                                {isCompleted ? <Check size={16} /> : index + 1}
                            </div>
                            <span
                                className={clsx(
                                    'text-[11px] mt-1.5 text-center leading-tight break-words',
                                    isCurrent ? 'text-primary font-semibold' : 'text-slate-500 font-medium'
                                )}
                            >
                                {item.label}
                            </span>
                        </div>
                    );
                })}
                {total > 1 && (
                    <div
                        className="absolute top-[18px] h-0.5 bg-slate-200 -z-0"
                        style={{ left: `${50 / total}%`, right: `${50 / total}%` }}
                    >
                        <div className="h-full bg-primary transition-all duration-500 ease-out" style={{ width: `${progressPercent}%` }} />
                    </div>
                )}
            </div>
        </div>
    );
}
