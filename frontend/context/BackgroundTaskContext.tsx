'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '@/lib/config';
import { useToast } from '@/components/Toast';

export type BackgroundTaskStatus = 'running' | 'completed' | 'failed';

export interface BackgroundTaskItem {
    jobId: string;
    title: string;
    stage: string;
    status: BackgroundTaskStatus;
    percent: number;
    processedItems?: number;
    totalItems?: number;
    startedAt: number;
    etaSeconds: number | null;
    message?: string;
    error?: string;
}

export interface TrackedJobHelpers {
    setLocalProgress: (patch: {
        percent?: number;
        stage?: string;
        processedItems?: number;
        totalItems?: number;
    }) => void;
}

export interface RunTrackedJobOptions<T> {
    title: string;
    initialStage?: string;
    execute: (jobId: string, helpers: TrackedJobHelpers) => Promise<T>;
    onSuccess?: (result: T) => void | Promise<void>;
    onError?: (error: Error) => void;
    suppressAutoToast?: boolean;
}

interface BackgroundTaskContextType {
    tasks: BackgroundTaskItem[];
    dismissTask: (jobId: string) => void;
    getTask: (jobId: string) => BackgroundTaskItem | undefined;
    runTrackedJob: <T>(options: RunTrackedJobOptions<T>) => Promise<{ jobId: string; result?: T }>;
}

const BackgroundTaskContext = createContext<BackgroundTaskContextType | undefined>(undefined);

function generateJobId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `job_${crypto.randomUUID()}`;
    }
    return `job_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getAuthToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('access_token') || localStorage.getItem('token');
}

export function BackgroundTaskProvider({ children }: { children: React.ReactNode }) {
    const { showToast } = useToast();
    const [tasks, setTasks] = useState<BackgroundTaskItem[]>([]);
    const pollTimers = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map());

    const clearPoller = useCallback((jobId: string) => {
        const timer = pollTimers.current.get(jobId);
        if (timer) {
            clearInterval(timer);
            pollTimers.current.delete(jobId);
        }
    }, []);

    useEffect(() => {
        return () => {
            for (const timer of pollTimers.current.values()) {
                clearInterval(timer);
            }
            pollTimers.current.clear();
        };
    }, []);

    const dismissTask = useCallback((jobId: string) => {
        clearPoller(jobId);
        setTasks((prev) => prev.filter((t) => t.jobId !== jobId));
    }, [clearPoller]);

    const getTask = useCallback(
        (jobId: string) => tasks.find((t) => t.jobId === jobId),
        [tasks],
    );

    const runTrackedJob = useCallback(
        async <T,>(options: RunTrackedJobOptions<T>): Promise<{ jobId: string; result?: T }> => {
            const jobId = generateJobId();
            const now = Date.now();

            setTasks((prev) => [
                ...prev.filter((t) => t.status === 'running' || now - t.startedAt < 10000),
                {
                    jobId,
                    title: options.title,
                    stage: options.initialStage || 'Başlatılıyor...',
                    status: 'running',
                    percent: 1,
                    startedAt: now,
                    etaSeconds: null,
                },
            ]);

            const updateLocal = (patch: Partial<BackgroundTaskItem>) => {
                setTasks((prev) =>
                    prev.map((t) => {
                        if (t.jobId !== jobId || t.status !== 'running') return t;
                        const nextPct =
                            typeof patch.percent === 'number'
                                ? Math.max(t.percent, Math.min(99, Math.round(patch.percent)))
                                : t.percent;
                        return {
                            ...t,
                            ...patch,
                            percent: nextPct,
                        };
                    }),
                );
            };

            const poller = setInterval(async () => {
                try {
                    const token = getAuthToken();
                    const res = await fetch(`${API_BASE_URL}/jobs/${encodeURIComponent(jobId)}`, {
                        headers: token ? { Authorization: `Bearer ${token}` } : {},
                    });
                    if (!res.ok) return;
                    const data = await res.json();
                    if (!data || data.status === 'pending') return;

                    setTasks((prev) =>
                        prev.map((t) => {
                            if (t.jobId !== jobId || t.status !== 'running') return t;
                            const nextPct =
                                typeof data.percent === 'number'
                                    ? Math.max(t.percent, Math.min(99, data.percent))
                                    : t.percent;
                            return {
                                ...t,
                                stage: data.stage || t.stage,
                                percent: nextPct,
                                processedItems: data.processedItems ?? t.processedItems,
                                totalItems: data.totalItems ?? t.totalItems,
                                etaSeconds: typeof data.etaSeconds === 'number' ? data.etaSeconds : t.etaSeconds,
                            };
                        }),
                    );
                } catch {
                    // Geçici ağ gecikmelerinde sonraki döngüde yeniden denenecek
                }
            }, 900);
            pollTimers.current.set(jobId, poller);

            try {
                const result = await options.execute(jobId, {
                    setLocalProgress: (patch) => updateLocal(patch),
                });

                clearPoller(jobId);
                setTasks((prev) =>
                    prev.map((t) =>
                        t.jobId === jobId
                            ? {
                                  ...t,
                                  status: 'completed',
                                  percent: 100,
                                  etaSeconds: 0,
                                  stage: 'Tamamlandı',
                              }
                            : t,
                    ),
                );

                if (options.onSuccess) {
                    await options.onSuccess(result);
                }

                setTimeout(() => {
                    setTasks((prev) => prev.filter((t) => t.jobId !== jobId || t.status !== 'completed'));
                }, 8000);

                return { jobId, result };
            } catch (err: any) {
                clearPoller(jobId);
                const message = err?.message || 'İşlem sırasında beklenmeyen bir hata oluştu.';
                setTasks((prev) =>
                    prev.map((t) =>
                        t.jobId === jobId
                            ? {
                                  ...t,
                                  status: 'failed',
                                  stage: 'İşlem tamamlanamadı',
                                  etaSeconds: null,
                                  error: message,
                              }
                            : t,
                    ),
                );
                if (!options.suppressAutoToast) {
                    showToast(message, 'error');
                }
                if (options.onError) {
                    options.onError(err instanceof Error ? err : new Error(message));
                }
                return { jobId };
            }
        },
        [clearPoller, showToast],
    );

    return (
        <BackgroundTaskContext.Provider value={{ tasks, dismissTask, getTask, runTrackedJob }}>
            {children}
        </BackgroundTaskContext.Provider>
    );
}

export function useBackgroundTasks() {
    const context = useContext(BackgroundTaskContext);
    if (!context) {
        throw new Error('useBackgroundTasks must be used within a BackgroundTaskProvider');
    }
    return context;
}
