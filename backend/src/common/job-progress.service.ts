import { Injectable, ForbiddenException } from '@nestjs/common';

export type JobStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface JobProgressState {
    jobId: string;
    ownerId: string;
    title: string;
    stage: string;
    status: JobStatus;
    percent: number;
    processedItems?: number;
    totalItems?: number;
    startedAt: number;
    updatedAt: number;
    etaSeconds: number | null;
    message?: string;
    result?: any;
    error?: string;
}

@Injectable()
export class JobProgressService {
    private readonly jobs = new Map<string, JobProgressState>();
    private readonly ttlMs = 15 * 60 * 1000;

    private pruneExpired(now = Date.now()) {
        for (const [id, state] of this.jobs.entries()) {
            if (state.status !== 'running' && now - state.updatedAt > this.ttlMs) {
                this.jobs.delete(id);
            }
        }
    }

    private computeEtaSeconds(startedAt: number, now: number, percent: number): number | null {
        if (percent >= 100) return 0;
        if (percent < 3) return null;
        const elapsedSec = (now - startedAt) / 1000;
        if (elapsedSec < 0.5) return null;
        const remaining = (elapsedSec / percent) * (100 - percent);
        return Math.max(1, Math.round(remaining));
    }

    start(jobId: string, ownerId: string, title: string, stage: string, totalItems?: number): JobProgressState {
        if (!jobId) {
            throw new Error('jobId zorunludur');
        }
        const now = Date.now();
        this.pruneExpired(now);
        const state: JobProgressState = {
            jobId,
            ownerId: String(ownerId || ''),
            title,
            stage,
            status: 'running',
            percent: 5,
            ...(typeof totalItems === 'number' ? { processedItems: 0, totalItems } : {}),
            startedAt: now,
            updatedAt: now,
            etaSeconds: null,
        };
        this.jobs.set(jobId, state);
        return state;
    }

    update(
        jobId: string | undefined,
        patch: {
            stage?: string;
            percent?: number;
            processedItems?: number;
            totalItems?: number;
        },
    ): JobProgressState | null {
        if (!jobId) return null;
        const existing = this.jobs.get(jobId);
        if (!existing || existing.status !== 'running') return existing || null;
        const now = Date.now();
        const nextPercent =
            typeof patch.percent === 'number'
                ? Math.max(existing.percent, Math.min(99, Math.round(patch.percent)))
                : existing.percent;

        const updated: JobProgressState = {
            ...existing,
            stage: patch.stage ?? existing.stage,
            percent: nextPercent,
            processedItems: patch.processedItems ?? existing.processedItems,
            totalItems: patch.totalItems ?? existing.totalItems,
            updatedAt: now,
            etaSeconds: this.computeEtaSeconds(existing.startedAt, now, nextPercent),
        };
        this.jobs.set(jobId, updated);
        return updated;
    }

    complete(jobId: string | undefined, message: string, result?: any): JobProgressState | null {
        if (!jobId) return null;
        const existing = this.jobs.get(jobId);
        const now = Date.now();
        if (!existing) return null;
        const completed: JobProgressState = {
            ...existing,
            stage: 'Tamamlandı',
            status: 'completed',
            percent: 100,
            processedItems: existing.totalItems ?? existing.processedItems,
            updatedAt: now,
            etaSeconds: 0,
            message,
            result,
        };
        this.jobs.set(jobId, completed);
        return completed;
    }

    fail(jobId: string | undefined, error: string): JobProgressState | null {
        if (!jobId) return null;
        const existing = this.jobs.get(jobId);
        const now = Date.now();
        if (!existing) return null;
        const failed: JobProgressState = {
            ...existing,
            stage: 'Hata oluştu',
            status: 'failed',
            updatedAt: now,
            etaSeconds: null,
            error,
        };
        this.jobs.set(jobId, failed);
        return failed;
    }

    get(jobId: string, requester: any): Omit<JobProgressState, 'ownerId'> {
        const state = this.jobs.get(jobId);
        if (!state) {
            return {
                jobId,
                title: 'İşlem',
                stage: 'Başlatılıyor...',
                status: 'pending',
                percent: 0,
                startedAt: Date.now(),
                updatedAt: Date.now(),
                etaSeconds: null,
            };
        }

        const requesterId = String(requester?.id || '');
        const roles: string[] = Array.isArray(requester?.roles)
            ? requester.roles.map((r: any) => (typeof r === 'string' ? r : r.code || r.role?.code))
            : [];
        const isAdmin = roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN' || r === 'SYSTEM_ADMIN');

        if (state.ownerId && requesterId !== state.ownerId && !isAdmin) {
            throw new ForbiddenException('Bu işlem kaydını görüntüleme yetkiniz yok.');
        }

        const { ownerId: _owner, ...publicState } = state;
        return publicState;
    }
}
