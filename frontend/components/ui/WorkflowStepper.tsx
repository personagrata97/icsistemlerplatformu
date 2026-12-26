'use client';

import React from 'react';
import { Check, X } from 'lucide-react';
import { clsx } from 'clsx';

export interface WorkflowStepItem {
    label: string;
    /** Aşamayı kimin, ne zaman yaptığı ya da kimde beklediği */
    alt?: string | null;
    /** Kaydın olumsuz bittiği aşama (reddedildi, iptal edildi) */
    olumsuz?: boolean;
}

export interface WorkflowStepperProps {
    steps: Array<string | WorkflowStepItem>;
    currentIndex: number;
    /** Son aşama da yapılacak bir iştir (sihirbaz). Kayıtlarda son aşama kaydın bittiğini gösterir ve onay işareti alır. */
    sonAsamaIs?: boolean;
    className?: string;
}

const normalizeStep = (step: string | WorkflowStepItem): WorkflowStepItem =>
    typeof step === 'string' ? { label: step } : step;

export default function WorkflowStepper({
    steps,
    currentIndex,
    sonAsamaIs,
    className = '',
}: WorkflowStepperProps) {
    const normalizedSteps = steps.map(normalizeStep);
    const total = normalizedSteps.length;

    const progressPercent = total > 1 && currentIndex > 0 ? Math.min(100, (currentIndex / (total - 1)) * 100) : 0;

    return (
        <div className={clsx('py-2', className)}>
            <div className="sm:hidden">
                <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-primary">{normalizedSteps[Math.min(Math.max(currentIndex, 0), total - 1)]?.label}</span>
                    <span className="text-xs tabular-nums text-slate-500">{Math.min(currentIndex + 1, total)} / {total}</span>
                </div>
                {normalizedSteps[Math.min(Math.max(currentIndex, 0), total - 1)]?.alt && <p className="mt-0.5 text-xs text-slate-500">{normalizedSteps[Math.min(Math.max(currentIndex, 0), total - 1)].alt}</p>}
                <div className="mt-2 flex gap-1">
                    {normalizedSteps.map((item, index) => <span key={`${item.label}-${index}`} className={clsx('h-1.5 flex-1 rounded-full', index <= currentIndex ? 'bg-primary' : 'bg-slate-200')} />)}
                </div>
            </div>
            <div className="hidden sm:flex justify-between relative">
                {normalizedSteps.map((item, index) => {
                    const isCompleted = index < currentIndex || (!sonAsamaIs && index === currentIndex && index === total - 1);
                    const isCurrent = index === currentIndex;
                    return (
                        <div key={`${item.label}-${index}`} className="flex flex-col items-center flex-1 min-w-0 px-1 relative z-10">
                            <div
                                className={clsx(
                                    'w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold transition-all shrink-0',
                                    item.olumsuz && isCurrent
                                        ? 'bg-red-600 text-white shadow-sm'
                                        : isCompleted
                                        ? 'bg-primary text-white shadow-sm'
                                        : isCurrent
                                        ? 'bg-primary text-white ring-4 ring-primary/15 shadow-sm'
                                        : 'bg-slate-200 text-slate-500'
                                )}
                            >
                                {item.olumsuz && isCurrent ? <X size={16} /> : isCompleted ? <Check size={16} /> : index + 1}
                            </div>
                            <span
                                className={clsx(
                                    'text-2xs mt-1.5 text-center leading-tight break-words',
                                    isCurrent ? (item.olumsuz ? 'text-red-700 font-semibold' : 'text-primary font-semibold') : 'text-slate-500 font-medium'
                                )}
                            >
                                {item.label}
                            </span>
                            {item.alt && <span className="mt-0.5 text-2xs text-center leading-snug text-slate-500 [overflow-wrap:anywhere]">{item.alt}</span>}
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
