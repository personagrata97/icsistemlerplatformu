import { API_BASE_URL } from './config';
import { parseApiError } from './error-utils';

export type ProfileModuleKey = 'audit' | 'control' | 'risk' | 'sanction' | 'portal';

export interface ProfileWorkspaceKpi {
    key: string;
    label: string;
    value: string | number;
    unit?: string;
    color?: string;
    tooltip?: string;
}

export interface ProfileWorkspaceData {
    module: ProfileModuleKey;
    profile: {
        id: string;
        username: string;
        displayName: string;
        email?: string | null;
        department?: string | null;
        title?: string | null;
        registerNumber?: string | null;
        phoneNumber?: string | null;
        jobStartDate?: string | null;
        photoUrl?: string | null;
        summary?: string | null;
        jobDescription?: string | null;
        skills: string[];
        lastLoginAt?: string | null;
        isAdUser: boolean;
        roles: string[];
        roleNames: string[];
        seniorityYears: number;
        seniorityLabel: string;
    };
    leaveSummary: {
        year: number;
        entitledDays: number;
        usedDays: number;
        pendingDays: number;
        remainingDays: number;
        leaves: any[];
        proxyAssignments: any[];
    };
    trainingSummary: {
        year: number;
        cpeTargetHours: number;
        cpeCompletedHours: number;
        cpePlannedHours: number;
        cpeProgressPercent: number;
        trainings: any[];
        certificates: any[];
    };
    cv: {
        experiences: any[];
        education: any[];
        promotions: any[];
        certificates: any[];
    };
    timesheets: {
        yearlyHours: number;
        entries: any[];
    };
    declarations: any[];
    colleagues: Array<{ id: string; displayName: string; title?: string | null; department?: string | null }>;
    moduleData: {
        kpis: ProfileWorkspaceKpi[];
        metrics: Record<string, any>;
        queue: {
            assignedCount: number;
            revisionCount: number;
            approvalCount: number;
            revisions: any[];
            approvals: any[];
        };
        tasks: any[];
        findings: any[];
        actions?: any[];
        workpapers?: any[];
        ethicsCases?: any[];
        extensions?: any[];
        availableAudits?: Array<{ id: string; title: string }>;
    };
}

function getHeaders(): HeadersInit {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
}

async function handleJson<T>(res: Response, fallback: string): Promise<T> {
    if (!res.ok) throw await parseApiError(res, fallback);
    const txt = await res.text();
    return (txt ? JSON.parse(txt) : {}) as T;
}

export const profileApi = {
    async getWorkspace(moduleKey: ProfileModuleKey): Promise<ProfileWorkspaceData> {
        const res = await fetch(`${API_BASE_URL}/profile/me/workspace?module=${encodeURIComponent(moduleKey)}`, {
            headers: getHeaders(),
        });
        return handleJson<ProfileWorkspaceData>(res, 'Çalışma alanı verileri yüklenemedi.');
    },

    async updateProfile(data: {
        phoneNumber?: string;
        summary?: string;
        skills?: string[] | string;
        jobDescription?: string;
    }) {
        const res = await fetch(`${API_BASE_URL}/profile/me`, {
            method: 'PATCH',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleJson(res, 'Profil bilgileri güncellenemedi.');
    },

    async createLeave(data: {
        type: string;
        startDate: string;
        endDate: string;
        proxyUserId?: string;
        description?: string;
    }) {
        const res = await fetch(`${API_BASE_URL}/profile/me/leaves`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleJson(res, 'İzin talebi oluşturulamadı.');
    },

    async cancelLeave(id: string) {
        const res = await fetch(`${API_BASE_URL}/profile/me/leaves/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        return handleJson(res, 'İzin talebi iptal edilemedi.');
    },

    async createTraining(data: {
        name: string;
        provider?: string;
        startDate: string;
        endDate?: string;
        hours?: number;
        status?: string;
        description?: string;
    }) {
        const res = await fetch(`${API_BASE_URL}/profile/me/trainings`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleJson(res, 'Eğitim kaydı eklenemedi.');
    },

    async deleteTraining(id: string) {
        const res = await fetch(`${API_BASE_URL}/profile/me/trainings/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        return handleJson(res, 'Eğitim kaydı silinemedi.');
    },

    async createCertificate(data: { name: string; provider?: string; date?: string }) {
        const res = await fetch(`${API_BASE_URL}/profile/me/certificates`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleJson(res, 'Sertifika eklenemedi.');
    },

    async deleteCertificate(id: string) {
        const res = await fetch(`${API_BASE_URL}/profile/me/certificates/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        return handleJson(res, 'Sertifika silinemedi.');
    },

    async createExperience(data: {
        companyName: string;
        position: string;
        department?: string;
        startDate: string;
        endDate?: string;
        isCurrent?: boolean;
        description?: string;
    }) {
        const res = await fetch(`${API_BASE_URL}/profile/me/experiences`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleJson(res, 'İş deneyimi eklenemedi.');
    },

    async deleteExperience(id: string) {
        const res = await fetch(`${API_BASE_URL}/profile/me/experiences/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        return handleJson(res, 'İş deneyimi silinemedi.');
    },

    async createEducation(data: {
        schoolName: string;
        faculty?: string;
        department: string;
        degree?: string;
        graduationYear?: number;
    }) {
        const res = await fetch(`${API_BASE_URL}/profile/me/education`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleJson(res, 'Öğrenim bilgisi eklenemedi.');
    },

    async deleteEducation(id: string) {
        const res = await fetch(`${API_BASE_URL}/profile/me/education/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        return handleJson(res, 'Öğrenim bilgisi silinemedi.');
    },

    async createTimesheet(data: {
        auditId?: string;
        date: string;
        hours: number;
        activityType: string;
        description?: string;
    }) {
        const res = await fetch(`${API_BASE_URL}/profile/me/timesheets`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleJson(res, 'Efor kaydı eklenemedi.');
    },

    async deleteTimesheet(id: string) {
        const res = await fetch(`${API_BASE_URL}/profile/me/timesheets/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: getHeaders(),
        });
        return handleJson(res, 'Efor kaydı silinemedi.');
    },

    async submitTimesheet(id: string) {
        const res = await fetch(`${API_BASE_URL}/profile/me/timesheets/${encodeURIComponent(id)}/submit`, {
            method: 'POST',
            headers: getHeaders(),
        });
        return handleJson(res, 'Efor kaydı onaya gönderilemedi.');
    },

    async createIndependence(data: {
        declarationType: string;
        year?: number;
        auditId?: string;
        hasConflict?: boolean;
        conflictDetails?: string;
        hasFinancialLink?: boolean;
        hasFamilyLink?: boolean;
        hasPreviousRole?: boolean;
    }) {
        const res = await fetch(`${API_BASE_URL}/profile/me/independence`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data),
        });
        return handleJson(res, 'Bağımsızlık beyanı kaydedilemedi.');
    },

    async changePassword(currentPassword: string, newPassword: string) {
        const res = await fetch(`${API_BASE_URL}/profile/me/change-password`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ currentPassword, newPassword }),
        });
        return handleJson<{ success: boolean; message: string }>(res, 'Parola değiştirilemedi.');
    },
};
