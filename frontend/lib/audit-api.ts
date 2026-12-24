import type { AkisIslemi } from '@/components/ui/AkisIslemleri';
import type { IslemKaydi } from './logs-api';
// import { toast } from '@/components/Toast'; // Moved to components
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
    exportRecordsToExcel,
    extractDownloadFileName,
    sanitizeTurkishFileName,
} from './export-utils';
import { istek, UZUN_ISLEM } from './http';
import { parseApiError } from './error-utils';

import { API_BASE_URL as CENTRAL_API_BASE_URL } from './config';

export const API_BASE_URL = CENTRAL_API_BASE_URL; // Merkezi API Taban Adresi

const transformDecimals = (data: any): any => {
    if (data === null || data === undefined) return data;
    if (Object.prototype.toString.call(data) === '[object Date]' || (data && typeof data.getTime === 'function') || (typeof data === 'object' && !Array.isArray(data) && Object.keys(data).length === 0 && Object.getPrototypeOf(data) !== Object.prototype)) return data; // Date objelerini transform etme
    if (Array.isArray(data)) return data.map(transformDecimals);
    if (typeof data === 'object') {
        // Prisma Decimal object detection ({s, e, d})
        if (
            typeof data.s === 'number' &&
            typeof data.e === 'number' &&
            Array.isArray(data.d) &&
            data.d.length > 0 &&
            Object.keys(data).length === 3
        ) {
            const digits = data.d
                .map((chunk: number, idx: number) => (idx === 0 ? String(chunk) : String(chunk).padStart(7, '0')))
                .join('');
            const parsed = Number(`${data.s < 0 ? '-' : ''}${digits[0]}.${digits.slice(1)}e${data.e}`);
            return Number.isFinite(parsed) ? parsed : 0;
        }
        const result: any = {};
        for (const key in data) {
            if (Object.prototype.hasOwnProperty.call(data, key)) {
                result[key] = transformDecimals(data[key]);
            }
        }
        return result;
    }
    return data;
};

const handleResponse = async (res: Response) => {
    if (!res.ok) throw await parseApiError(res);
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    return transformDecimals(data);
};

// --- TYPES ---
export interface User {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    title?: string;
    department?: string;
}

export interface Audit {
    id: number | string;
    title: string;
    code?: string;
    status: string;
    riskLevel?: string;
    startDate?: string;
    endDate?: string;
    team?: { id: string, name: string, role: string }[];
    unitId?: string;
    unit?: AuditableUnit;
    linkedEthicsReportId?: string;
    workpapers?: any[];
}

export interface Finding {
    id: number | string;
    auditId: number | string;
    title: string;
    code: string;
    riskLevel: string;
    category?: string | string[];
    solutionCategory?: string;
    department?: string;
    status: string;
    dueDate?: string;
    description?: string;
    rootCause?: string;
    effect?: string;
    recommendation?: string;
    criteria?: string;
    isAgreed?: boolean | null;
    disagreementReason?: string;
    departmentResponse?: string;
    actionPlan?: string;
    actions?: Array<{
        id: string;
        action: string;
        dueDate: string;
        responsible: string;
    }>;
    finalInspectorOpinion?: string;
    closingRemarks?: string;
    reviewNotes?: string;
    verifiedAt?: string;
    verifiedBy?: string;
    assignedUserId?: string | null;
    assignedUser?: User;
    audit?: Audit;
    linkedEthicsReportId?: string;
    createdAt?: string;
    extensionRequests?: ExtensionRequest[];
    isRiskAccepted?: boolean;
    riskAcceptanceJustification?: string;
    resolvedDuringAudit?: boolean;
    regulatoryRisk?: boolean;
    financialImpact?: number | string | null;
    isRecurring?: boolean;
    recurringFindingId?: string | null;
    recurringNote?: string | null;
    previousStatus?: string | null;
    deletionReason?: string | null;
    notificationDate?: string | null;
    supervisorNote?: string | null;
    managerNote?: string | null;
    reviewerId?: string | null;
    tags?: string[];
    workingPaperRef?: string;
    workpaperId?: string | null;
    auditTestId?: string | null;
    processId?: string | null;
    riskId?: string | null;
    controlId?: string | null;
    history?: IslemKaydi[];
}

export interface Workpaper {
    id: string;
    auditId: string;
    code: string;
    title: string;
    category: string;
    status: 'Taslak' | 'İncelemede' | 'Onaylandı' | 'Revizyon' | string;
    version: number;
    filename?: string;
    mimetype?: string;
    fileType?: string;
    size?: number;
    url?: string;
    notes?: string;
    tags?: string[];
    isLocked: boolean;
    lockedById?: string;
    lockedAt?: string;
    preparerId?: string;
    preparer?: User | any;
    reviewerId?: string;
    reviewer?: User | any;
    approverId?: string;
    approver?: User | any;
    testRefs?: string[];
    createdAt: string;
    updatedAt: string;
    history?: any[];
}


export interface CreateFindingDto {
    auditId: number | string;
    title: string;
    code?: string; // Optional override
    risk: string;
    category: string | string[];
    solutionCategory?: string;
    description?: string;
    criteria?: string;
    rootCause?: string;
    effect?: string;
    recommendation?: string;
    dueDate?: string | Date;
    assignedUserId?: string;
    department?: string;
    actionPlan?: string;
    actions?: any[];
    finalInspectorOpinion?: string;
    closingRemarks?: string;
    processId?: string;
    riskId?: string;
    controlId?: string;
    resolvedDuringAudit?: boolean;
    isRepeatFinding?: boolean;
    relatedFindingId?: string;
    isRecurring?: boolean;
    recurringFindingId?: string;
    recurringNote?: string;
    tags?: string[];
    workingPaperRef?: string;
    workpaperId?: string;
    auditTestId?: string;
    financialImpact?: number | null;
    reviewerId?: string;
    regulatoryRisk?: boolean;
}

export type UpdateFindingDto = Partial<CreateFindingDto>;

export type BulguIslemi =
    | 'GOZETIME_GONDER' | 'MUDURE_GONDER' | 'GOZETIM_ONAY' | 'GOZETIM_IADE' | 'MUDUR_ONAY' | 'MUDUR_IADE'
    | 'REVIZYONA_AL' | 'TEBLIG_ET' | 'TAKIBE_AL' | 'DOGRULAMAYA_AL' | 'DOGRULAMA_RED' | 'KAPAT' | 'RISK_KABUL'
    | 'SURE_UZAT' | 'SILME_TALEBI' | 'SILME_ONAY' | 'SILME_RED';

export type SunulanIslem = AkisIslemi<BulguIslemi, 'TEBLIG' | 'RISK_KABUL' | 'SURE_UZAT' | 'SIL'>;

export type DenetimIslemi =
    | 'PLANLA' | 'TASLAGA_AL' | 'BASLAT' | 'INCELEMEYE_GONDER' | 'SAHAYA_IADE' | 'MUDURE_GONDER' | 'MUDUR_IADE' | 'TAMAMLA'
    | 'YENIDEN_AC' | 'IPTAL_ET' | 'YENIDEN_PLANLA' | 'SURE_UZAT' | 'SURE_RED' | 'SURE_ONAY' | 'SILME_TALEBI' | 'SILME_RED' | 'SILME_ONAY';

export interface DenetimAkisi {
    durum: string;
    icerikDuzenlenebilir: boolean;
    ekipDuzenlenebilir: boolean;
    /** Tür, birim, süreç ve takvim */
    planDuzenlenebilir: boolean;
    sureTalebi: { requestedEndDate: string; currentEndDate: string; reason: string; requestedBy: { displayName: string | null } } | null;
    /** Oturum sahibi ekipte değilse null; beyan verilmediyse durum null */
    beyan: { durum: string | null; not: string | null } | null;
    islemler: AkisIslemi<DenetimIslemi, 'SURE_UZAT' | 'SIL'>[];
}

export interface BulguAkisi {
    durum: string;
    duzenlenebilir: boolean;
    acikAksiyon: number;
    bekleyenItiraz: boolean;
    islemler: SunulanIslem[];
}

export interface BulguKanitiBilgisi {
    ad?: string;
    aciklama?: string;
    kanitTuru?: string;
    eldeEdilmeYontemi?: string;
    kaynagi?: string;
}

export interface BirimMesaji {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: string;
    message: string;
    created_at: string;
}

export interface Kanit {
    id: string;
    ad: string;
    aciklama: string | null;
    kanitTuru: string;
    kaynagi: string | null;
    eldeEdilmeYontemi: string | null;
    dosyaId: string | null;
    yukleyenId: string;
    yukleyen?: { displayName: string };
    dogrulandiMi: boolean;
    dogrulayan?: { displayName: string } | null;
    dogrulamaTarihi: string | null;
    gecersizMi: boolean;
    gecersizlikGerekcesi: string | null;
    createdAt: string;
    /** Aksiyon belgesiyse bağlı olduğu aksiyon */
    aksiyon?: string;
}

export interface BulguAksiyonu {
    id: string;
    findingId: string;
    aksiyonTanimi: string;
    sorumlu: string | null;
    terminTarihi: string;
    durum: string;
    tamamlanmaTarihi: string | null;
    finding: { id: string; code: string | null; title: string; risk: string; status: string; department: string | null };
    evidences: Kanit[];
}

export interface AksiyonListesi {
    items: BulguAksiyonu[];
    total: number;
    ozet: { acik: number; incelemede: number; geciken: number; tamamlanan: number };
}

export interface ExtensionRequest {
    id: string;
    findingId: string;
    followUpId?: string;
    currentDeadline: string;
    requestedDeadline: string;
    reason: string;
    status: string; // Beklemede, Onaylandı, Reddedildi
    notes?: string;
    requestorId: string;
    requestorName: string;
    createdAt: string;
}

export interface AuditableUnit {
    id: string;
    name: string;
    code?: string;
    type: 'Şube' | 'Birim' | 'Süreç' | 'Departman' | string;
    riskLevel?: 'Kritik' | 'Yüksek' | 'Orta' | 'Düşük' | string;
    description?: string;
    manager?: string;
    location?: string;
    employeeCount?: number;
    transactionVolume?: 'Yüksek' | 'Orta' | 'Düşük' | string;
    financialImpact?: 'Yüksek' | 'Orta' | 'Düşük' | string;
    riskScore?: number;
    auditCycle?: number;
    lastAuditDate?: string;
    lastAuditResult?: string;
    openFindingsCount?: number;
    inherentRisk?: 'Yüksek' | 'Orta' | 'Düşük' | string;
    controlEffectiveness?: 'Güçlü' | 'Orta' | 'Zayıf' | string;
    changeRisk?: boolean;
    mandatoryAudit?: boolean;
    regulations?: string;
}

export interface Process {
    id: string;
    unitId: string;
    name: string;
    risks?: Risk[];
}

export interface Risk {
    id: string;
    processId: string;
    code?: string;
    name: string;
    level: string;
    controls?: Control[];
}

export interface Control {
    id: string;
    riskId: string;
    code?: string;
    name: string;
    description?: string;
    frequency?: string;
    type?: string;
}

export interface AuditTest {
    id: string;
    auditId: string;
    controlId: string;
    title?: string;
    procedure?: string;
    sampleSize?: number;
    designEffectiveness?: string;
    operatingEffectiveness?: string;
    testResult?: string;
    testedBy?: string;
    testDate?: string;
    notes?: string;
    evidence?: string;
    status?: string;
    reviewerId?: string;
    reviewedAt?: string;
    supervisorId?: string;
    supervisorApprovedAt?: string;
}




export interface StaffExperience {
    id: string;
    company: string;
    title: string;
    startDate: string;
    endDate?: string;
    description?: string;
    department?: string;
    companyName?: string;
    position?: string;
    isCurrent?: boolean;
    careerPaths?: any;
}

export interface StaffEducation {
    id: string;
    school: string;
    degree: string;
    fieldOfStudy: string;
    startDate: string;
    endDate?: string;
    schoolName?: string;
    faculty?: string;
    department?: string;
    graduationYear?: string;
}

export interface StaffTraining {
    id: string;
    name: string;
    provider: string;
    date: string;
    duration: number; // hours
    cpeCredits?: number;
    certificateUrl?: string;
    title?: string;
    startDate?: string;
    endDate?: string;
    hours?: number;
    description?: string;
    status?: string;
}

export interface StaffPromotion {
    id: string;
    oldTitle: string;
    newTitle: string;
    date: string;
    reason?: string;
    title?: string;
    previousTitle?: string;
    type?: string;
    promotionDate?: string;
    endDate?: string;
    department?: string;
    notes?: string;
}

export interface AuditStaff {
    id: string;
    name: string;
    firstName?: string;
    lastName?: string;
    displayName?: string;
    title: string;
    employeeId: string;
    registerNumber?: string;
    birthDate: string;
    hireDate: string;
    email: string;
    username?: string; // Added for filtering admin
    role?: string | string[]; // Added for role assignments
    roles?: string[]; // Alternative format
    phone: string;
    department: string;
    status: 'Aktif' | 'İzinli' | 'Pasif';
    annualLeave: number;
    usedLeave: number;
    certifications: string[];
    notes: string;
    photoUrl?: string;
    summary?: string;
    skills?: string;
    experiences?: StaffExperience[];
    education?: StaffEducation[];
    trainings?: StaffTraining[];
    promotions?: StaffPromotion[];
    languages?: string[];
    // Pasiflik ve Geçici Görevlendirme Takibi (IIA Bağımsızlık)
    passiveReason?: string;
    temporaryUnit?: string;
    temporaryStartDate?: string;
    temporaryEndDate?: string;
    temporaryAssignmentDetails?: string;
    otherPassiveReasonDetails?: string;
    leaves?: any[];
}

export const getWorkpaperUrl = (auditId: string, filename: string) => {
    return `${API_BASE_URL}/audit/audits/${auditId}/workpapers/${encodeURIComponent(filename)}`;
};

export interface SavingsFinanceRule {
    id: string;
    code: string;
    title: string;
    category:
        | 'MUSTERI_SOZLESME_LIMIT'
        | 'TAHSISAT_VADE'
        | 'ORGANIZASYON_TAKSIT'
        | 'CAYMA_FESIH'
        | 'GRUP_CEKILIS'
        | 'TEMINAT_ODEME'
        | 'LIKIDITE_FINANSAL_RASYO';
    categoryLabel: string;
    sourceTables: Array<'SOZLESME' | 'TESLIMAT' | 'ODEME'>;
    riskLevel: 'Kritik' | 'Yüksek' | 'Orta' | 'Düşük';
    periodComparison: {
        previousPeriod: {
            periodLabel: string;
            thresholdSummary: string;
        };
        currentPeriod: {
            periodLabel: string;
            effectiveDate: string;
            thresholdSummary: string;
        };
    };
    variables: string[];
    formulaSummary: string;
    findingTemplate: {
        title: string;
        criteria: string;
        conditionTemplate: string;
        rootCause: string;
        effect: string;
        recommendation: string;
    };
    /** false: kural örneklem verisiyle değil, Risk Yönetimi hesaplamasıyla izlenir */
    ornekleDenetlenebilir?: boolean;
}

export const buildQueryString = (params?: Record<string, any>): string => {
    if (!params) return '';
    const query = new URLSearchParams();
    Object.keys(params).forEach(key => {
        if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
            query.append(key, String(params[key]));
        }
    });
    const str = query.toString();
    return str ? `?${str}` : '';
};

export const auditApi = {
    getAuditHistory: async (auditId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${auditId}/history`);
        return handleResponse(res);
    },

    getNotifications: async (params?: any) => {
        const query = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/notifications${query}`);
        return handleResponse(res);
    },

    getUnreadNotificationCount: async (params?: any) => {
        const query = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/notifications/unread-count${query}`, { arkaPlan: true });
        return handleResponse(res);
    },

    markNotificationAsRead: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/notifications/${id}/read`, {
            method: 'PATCH',
        });
        return handleResponse(res);
    },

    markAllNotificationsAsRead: async (params?: any) => {
        const query = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/notifications/read-all${query}`, {
            method: 'PATCH',
        });
        return handleResponse(res);
    },

    // STAFF
    getStaff: async (params?: any): Promise<any> => {
        const query = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/audit/staff${query}`);
        const data = await handleResponse(res);
        const normalizeStaff = (s: any) => {
            if (!s || typeof s !== 'object') return s;
            const resolvedName =
                (typeof s.name === 'string' && s.name.trim()) ||
                (typeof s.displayName === 'string' && s.displayName.trim()) ||
                `${s.firstName || ''} ${s.lastName || ''}`.trim() ||
                s.email ||
                s.username ||
                'Personel';
            return { ...s, name: resolvedName };
        };
        if (Array.isArray(data)) return data.map(normalizeStaff);
        if (data && Array.isArray(data.items)) return { ...data, items: data.items.map(normalizeStaff) };
        return data;
    },

    createStaff: async (data: Partial<AuditStaff>): Promise<AuditStaff> => {
        const res = await istek(`${API_BASE_URL}/audit/staff`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    updateStaff: async (id: string, data: Partial<AuditStaff>): Promise<AuditStaff> => {
        const res = await istek(`${API_BASE_URL}/audit/staff/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    getStaffProfile: async (id: string): Promise<AuditStaff> => {
        const res = await istek(`${API_BASE_URL}/audit/staff/${id}/profile`);
        return handleResponse(res);
    },

    addStaffPromotion: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/${id}/promotion`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    updateStaffPromotion: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/promotion/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    deleteStaffPromotion: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/promotion/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    addStaffExperience: async (userId: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/${userId}/experience`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateStaffExperience: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/experience/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteStaffExperience: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/experience/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // --- LEAVE MANAGEMENT ---
    addStaffLeave: async (userId: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/${userId}/leave`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateStaffLeave: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/leave/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteStaffLeave: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/leave/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },
    // ------------------------

    addStaffEducation: async (userId: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/${userId}/education`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateStaffEducation: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/education/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteStaffEducation: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/education/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // --- Mesleki Eğitim ---
    addStaffTraining: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/${id}/training`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    updateStaffTraining: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/training/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    deleteStaffTraining: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/training/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    createTrainingBatch: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/trainings/bulk`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    cancelTrainingBatch: async (batchId: string, notes: string) => {
        const res = await istek(`${API_BASE_URL}/audit/staff/trainings/batch/${batchId}/cancel`, {
            method: 'POST',
            body: JSON.stringify({ notes })
        });
        return handleResponse(res);
    },

    deleteStaff: async (id: string): Promise<void> => {
        const res = await istek(`${API_BASE_URL}/audit/staff/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    uploadStaffPhoto: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);

        const res = await istek(`${API_BASE_URL}/audit/staff/upload-photo`, {
            method: 'POST',
            body: formData
        });
        return handleResponse(res);
    },

    getCpeStats: async (year?: number) => {
        const query = year ? `?year=${year}` : '';
        // Controller endpoint is @Get('staff/cpe-stats')
        const res = await istek(`${API_BASE_URL}/audit/staff/cpe-stats${query}`);
        return handleResponse(res);
    },

    // AUDITS
    getAudits: async (params?: any) => {
        const query = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/audit/audits${query}`);
        return handleResponse(res);
    },

    getAuditById: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${id}`);
        return handleResponse(res);
    },

    createAudit: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/audits`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    updateAudit: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    /** Kullanıcının denetimde yapabileceği işlemler; düğmeler bu listeden çizilir. */
    getAuditWorkflow: async (id: string): Promise<DenetimAkisi> => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${id}/workflow`);
        return handleResponse(res);
    },

    applyAuditWorkflow: async (id: string, islem: DenetimIslemi, not?: string): Promise<{ success: boolean; durum: string }> => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${id}/workflow`, { method: 'POST', body: JSON.stringify({ islem, not }) });
        return handleResponse(res);
    },

    requestAuditExtension: async (id: string, data: { yeniBitis: string; gerekce: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${id}/extension`, { method: 'POST', body: JSON.stringify(data) });
        return handleResponse(res);
    },

    // COMMUNICATIONS & MEETINGS
    getAuditCommunications: async (auditId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/communications`);
        return handleResponse(res);
    },
    getAuditCommunication: async (auditId: string, id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/communications/${id}`);
        return handleResponse(res);
    },
    createAuditCommunication: async (auditId: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/communications`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },
    updateAuditCommunication: async (auditId: string, id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/communications/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },
    deleteAuditCommunication: async (auditId: string, id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/communications/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },
    getAuditMeetings: async (auditId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/meetings`);
        return handleResponse(res);
    },
    createAuditMeeting: async (auditId: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/meetings`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },
    updateAuditMeeting: async (auditId: string, id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/meetings/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },
    deleteAuditMeeting: async (auditId: string, id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/${auditId}/meetings/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    getWorkpapers: async (auditId: string): Promise<Workpaper[]> => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${auditId}`);
        return handleResponse(res);
    },

    getWorkpaperHistory: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}/history`);
        return handleResponse(res);
    },

    uploadWorkpaper: async (auditId: string, file: File, category: string = 'Genel') => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('category', category);


        const res = await istek(`${API_BASE_URL}/audit/workpapers/${auditId}`, {
            method: 'POST',
            body: formData,
        });

        if (!res.ok) throw await parseApiError(res, 'Çalışma kağıdı yüklenemedi.');
        return res.json();
    },

    createWorkpaper: async (auditId: string, data: Partial<Workpaper>) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${auditId}`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    updateWorkpaperFile: async (id: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);


        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}/file`, {
            method: 'PUT',
            body: formData,
        });
        if (!res.ok) throw await parseApiError(res, 'Dosya güncellenemedi.');
        return res.json();
    },

    createWorkpaperFromTemplate: async (auditId: string, templateId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${auditId}/from-template/${templateId}`, {
            method: 'POST',
        });
        return handleResponse(res);
    },

    lockWorkpaper: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}/lock`, {
            method: 'PUT',
        });
        return handleResponse(res);
    },

    unlockWorkpaper: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}/unlock`, {
            method: 'PUT',
        });
        return handleResponse(res);
    },

    signOffWorkpaper: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}/sign-off`, {
            method: 'PUT',
        });
        return handleResponse(res);
    },

    approveWorkpaperAsSupervisor: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}/supervisor-approve`, {
            method: 'PUT',
        });
        return handleResponse(res);
    },

    requestWorkpaperRevision: async (id: string, revisionNotes: string) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}/revision`, {
            method: 'PUT',
            body: JSON.stringify({ revisionNotes })
        });
        return handleResponse(res);
    },

    deleteWorkpaper: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },
    generateReport: async (type: string, period: string, templateId?: string, includeWatermark: boolean = true) => {
        const res = await istek(`${API_BASE_URL}/audit/reports/generate`, {
            method: 'POST',
            body: JSON.stringify({ type, period, templateId, includeWatermark }),
        });
        return handleResponse(res);
    },
    generateWordReport: async (auditId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/reports/generate-word`, {
            method: 'POST',
            body: JSON.stringify({ auditId })
        });
        return handleResponse(res);
    },
    getGeneratedReports: async (params?: any) => {
        const queryString = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/audit/reports/history${queryString}`);
        return handleResponse(res);
    },
    downloadReport: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/reports/download/${id}`);
        if (!res.ok) throw await parseApiError(res, 'Rapor indirilemedi.');
        return res.blob();
    },
    deleteReport: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/reports/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },
    restoreReport: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/reports/${id}/restore`, {
            method: 'POST',
        });
        return handleResponse(res);
    },

    // ALL CONTROLS (for controls library page)
    getAllControls: async (params?: any) => {
        const query = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/audit/controls${query}`);
        return handleResponse(res);
    },

    // CREATE DOCUMENT (stub for TestSteps evidence upload)
    createDocument: async (data: { name: string; type: string; size: string; uploadedBy: string; uploadedAt: string }) => {
        console.warn('createDocument: Using local stub - document not persisted to backend');
        return { id: Date.now().toString(), ...data };
    },

    getFindings: async (params?: any) => {
        const query = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/audit/findings${query}`);
        return handleResponse(res);
    },

    // MULTI-YEAR PLAN
    getMultiYearPlans: async (params?: any) => {
        const query = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans${query}`);
        return handleResponse(res);
    },
    getMultiYearPlanById: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans/${id}`);
        return handleResponse(res);
    },
    createMultiYearPlan: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateMultiYearPlan: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    // BİRİMLE YAZIŞMA
    getConciliationMessages: async (findingId: string): Promise<BirimMesaji[]> => {
        const res = await istek(`${API_BASE_URL}/audit/findings/${findingId}/conciliation-messages`);
        return handleResponse(res);
    },
    addConciliationMessage: async (findingId: string, message: string) => {
        const res = await istek(`${API_BASE_URL}/audit/findings/${findingId}/conciliation-messages`, {
            method: 'POST',
            body: JSON.stringify({ message })
        });
        return handleResponse(res);
    },
    deleteMultiYearPlan: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },
    approveMultiYearPlan: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans/${id}/approve`, {
            method: 'POST',
        });
        return handleResponse(res);
    },
    exportMultiYearPlan: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans/${id}/export`, {
            method: 'POST',
        });
        return handleResponse(res);
    },
    downloadMultiYearPlanFile: async (filename: string) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans/download/${filename}`);
        if (!res.ok) throw await parseApiError(res, 'Dosya indirilemedi.');
        return res.blob();
    },
    addMultiYearPlanItem: async (planId: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans/${planId}/items`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteMultiYearPlanItem: async (itemId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/multi-year-plans/items/${itemId}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },



    getFinding: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/findings/${id}`);
        return handleResponse(res);
    },

    checkRecurringFindings: async (data: { unitId?: string, department?: string, category?: string, title?: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/findings/check-recurring`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    createFinding: async (data: CreateFindingDto) => {
        const res = await istek(`${API_BASE_URL}/audit/findings`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    updateFinding: async (id: string, data: UpdateFindingDto) => {
        const res = await istek(`${API_BASE_URL}/audit/findings/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    /** Kullanıcının bulguda yapabileceği işlemler; düğmeler bu listeden çizilir. */
    getFindingWorkflow: async (id: string): Promise<BulguAkisi> => {
        const res = await istek(`${API_BASE_URL}/audit/findings/${id}/workflow`);
        return handleResponse(res);
    },

    applyFindingWorkflow: async (id: string, islem: BulguIslemi, not?: string): Promise<{ success: boolean; durum: string }> => {
        const res = await istek(`${API_BASE_URL}/audit/findings/${id}/workflow`, {
            method: 'POST',
            body: JSON.stringify({ islem, not }),
        });
        return handleResponse(res);
    },

    notifyFinding: async (id: string, email: string) => {
        const res = await istek(`${API_BASE_URL}/audit/findings/${id}/notify`, {
            method: 'POST',
            body: JSON.stringify({ email }),
        });
        return handleResponse(res);
    },

    // Team Management
    getAuditTeam: async (auditId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${auditId}/team`);
        return handleResponse(res);
    },

    assignTeamMember: async (auditId: string, data: { userId: string, rol: string, planlananGun?: number, allowCapacityOverlap?: boolean }) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${auditId}/team`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    updateTeamMemberRole: async (auditId: string, memberId: string, data: { rol?: string, planlananGun?: number, gerceklesenGun?: number }) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${auditId}/team/${memberId}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    removeTeamMember: async (auditId: string, memberId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${auditId}/team/${memberId}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // Audit Program Management
    getAuditProgram: async (auditId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${auditId}/program`);
        return handleResponse(res);
    },

    createAuditProgram: async (auditId: string, data: { baslik: string, aciklama?: string, sorumluId?: string, planlananGun?: number }) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${auditId}/program`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    addAuditProgramStep: async (programId: string, data: { testAdimi: string, yontem?: string, beklenenKanit?: string, sorumluId?: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/program/${programId}/step`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    updateAuditProgramStep: async (stepId: string, data: { durum?: string, sonuc?: string, notlar?: string, sorumluId?: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/program-step/${stepId}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    submitProgramForControl: async (programId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/program/${programId}/submit-control`, {
            method: 'POST',
        });
        return handleResponse(res);
    },

    supervisorApproveProgram: async (programId: string, note?: string) => {
        const res = await istek(`${API_BASE_URL}/audit/program/${programId}/supervisor-approve`, {
            method: 'POST',
            body: JSON.stringify({ note }),
        });
        return handleResponse(res);
    },

    managerApproveProgram: async (programId: string, note?: string) => {
        const res = await istek(`${API_BASE_URL}/audit/program/${programId}/manager-approve`, {
            method: 'POST',
            body: JSON.stringify({ note }),
        });
        return handleResponse(res);
    },

    returnProgramForRevision: async (programId: string, note: string) => {
        const res = await istek(`${API_BASE_URL}/audit/program/${programId}/return-revision`, {
            method: 'POST',
            body: JSON.stringify({ note }),
        });
        return handleResponse(res);
    },

    // Quality File Review API
    getQualityChecklists: async () => {
        const res = await istek(`${API_BASE_URL}/audit/quality/checklist-templates`);
        return handleResponse(res);
    },

    getQualityReviews: async (auditId?: string) => {
        const url = auditId ? `${API_BASE_URL}/audit/quality/reviews?auditId=${auditId}` : `${API_BASE_URL}/audit/quality/reviews`;
        const res = await istek(url);
        return handleResponse(res);
    },

    createQualityReview: async (data: { auditId: string, tur: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/reviews`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    createQualityReviewFromChecklist: async (data: { auditId: string, tur: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/reviews/create-from-checklist`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    addQualityReviewItem: async (reviewId: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/reviews/${reviewId}/items`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    updateQualityReviewItem: async (itemId: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/review-items/${itemId}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    completeQualityReview: async (reviewId: string, data: { genelSonuc: string, ozet?: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/reviews/${reviewId}/complete`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    uploadFindingEvidence: async (findingId: string, file: File, bilgi: BulguKanitiBilgisi = {}) => {
        const formData = new FormData();
        Object.entries(bilgi).forEach(([alan, deger]) => { if (deger) formData.append(alan, deger); });
        formData.append('file', file);

        const res = await istek(`${API_BASE_URL}/audit/findings/${findingId}/evidence`, { method: 'POST', body: formData });
        return handleResponse(res);
    },

    acceptRisk: async (id: string | number, justification: string, file: File): Promise<Finding> => {
        const formData = new FormData();
        formData.append('justification', justification);
        formData.append('file', file);

        const res = await istek(`${API_BASE_URL}/audit/findings/${id}/accept-risk`, {
            method: 'POST',
            body: formData,
        });
        return handleResponse(res);
    },

    createExtensionRequest: async (data: { findingId: string; requestedDeadline: string; reason: string; gmyOnayi?: boolean }): Promise<ExtensionRequest> => {
        const res = await istek(`${API_BASE_URL}/audit/extension-requests`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    handleExtensionRequest: async (id: string, status: 'Onaylandı' | 'Reddedildi', notes: string): Promise<ExtensionRequest> => {
        const res = await istek(`${API_BASE_URL}/audit/extension-requests/${id}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status, notes }),
        });
        return handleResponse(res);
    },


    // AUDITABLE UNITS (UNIVERSE)
    getRiskyUnits: async () => {
        const res = await istek(`${API_BASE_URL}/audit/risky-units`);
        return handleResponse(res);
    },

    getAuditableUnits: async (summaryOnly: boolean = true) => {
        const query = summaryOnly ? '?summary=true' : '';
        const res = await istek(`${API_BASE_URL}/audit/units${query}`);
        return handleResponse(res);
    },
    createUnit: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/units`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateUnit: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/units/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteUnit: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/units/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // EDUCATION
    getEducations: async () => {
        const res = await istek(`${API_BASE_URL}/audit/educations`);
        return handleResponse(res);
    },
    createEducation: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/educations`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateEducation: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/educations/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteEducation: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/educations/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },



    // --- TIMESHEETS ---
    async getTimesheets(week?: string) {
        const res = await istek(`${API_BASE_URL}/audit/timesheets${week ? `?week=${week}` : ''}`);
        return handleResponse(res);
    },

    async getTimesheetStats() {
        const res = await istek(`${API_BASE_URL}/audit/timesheets/stats`);
        return handleResponse(res);
    },

    async getStaffTimesheetSummary() {
        const res = await istek(`${API_BASE_URL}/audit/timesheets/staff-summary`);
        return handleResponse(res);
    },

    async logTime(data: any) {
        const res = await istek(`${API_BASE_URL}/audit/timesheets`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    async updateTimeEntry(id: string, data: any) {
        const res = await istek(`${API_BASE_URL}/audit/timesheets/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    async deleteTimeEntry(id: string) {
        const res = await istek(`${API_BASE_URL}/audit/timesheets/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // IIA Std 2030: Denetim bazlı efor özeti
    async getAuditTimesheetSummary(auditId: string) {
        const res = await istek(`${API_BASE_URL}/audit/timesheets/audit/${auditId}/summary`);
        return handleResponse(res);
    },

    // FOLLOW UP
    // ETHICS
    getEthicsStats: async () => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/stats`);
        return handleResponse(res);
    },
    // CONCILIATION
    // WORKFLOW
    emptyTrash: async () => {
        const res = await istek(`${API_BASE_URL}/audit/trash/empty`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // REPORTS
    getExecutiveStats: async (year?: number | string) => {
        const params = year ? `?year=${year}` : '';
        const res = await istek(`${API_BASE_URL}/audit/executive/stats${params}`);
        return handleResponse(res);
    },

    getActivityReportStats: async (period: string = '2024') => {
        const res = await istek(`${API_BASE_URL}/audit/reports/activity-stats?period=${period}`);
        return handleResponse(res);
    },

    // Duplicates removed


    // RCM (RISK CONTROL MATRIX)
    getProcesses: async (unitId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/units/${unitId}/processes`);
        return handleResponse(res);
    },
    createProcess: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/processes`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateProcess: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/processes/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteProcess: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/processes/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    getRisks: async (processId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/processes/${processId}/risks`);
        return handleResponse(res);
    },
    createRisk: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/risks`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateRisk: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/risks/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteRisk: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/risks/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    getControls: async (riskId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/risks/${riskId}/controls`);
        return handleResponse(res);
    },
    createControl: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/controls`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateControl: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/controls/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteControl: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/controls/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // Audit Tests
    getAuditTests: async (auditId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/audits/${auditId}/tests`);
        return handleResponse(res);
    },
    createAuditTest: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/tests`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateAuditTest: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/tests/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteAuditTest: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/tests/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // Review Notes
    createReviewNote: async (data: any) => {
        const payload = {
            targetId: data.targetId || data.testId || data.findingId || data.workpaperId,
            type: data.type,
            text: data.text,
        };
        const res = await istek(`${API_BASE_URL}/audit/notes`, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        return handleResponse(res);
    },

    // Timesheets
    getTimesheetsByAudit: async (auditId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/timesheets/audit/${auditId}`);
        return handleResponse(res);
    },
    createTimesheet: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/timesheets`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateTimesheet: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/timesheets/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteTimesheet: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/timesheets/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // AI
    analyzeFinding: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/pharos/analyze-finding`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },

    chat: async (message: string, history: any[] = []) => {
        const res = await istek(`${API_BASE_URL}/pharos/chat`, {
            method: 'POST',
            body: JSON.stringify({ message, history })
        } as any);
        return handleResponse(res);
    },

    // ==================== QUALITY ASSURANCE ====================

    // Metrics
    getQualityMetrics: async (period?: string) => {
        const params = period ? `?period=${period}` : '';
        const res = await istek(`${API_BASE_URL}/audit/quality/metrics${params}`);
        return handleResponse(res);
    },
    createQualityMetric: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/metrics`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateQualityMetric: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/metrics/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteQualityMetric: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/metrics/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // Assessments
    getQualityAssessments: async (type?: string) => {
        const params = type ? `?type=${type}` : '';
        const res = await istek(`${API_BASE_URL}/audit/quality/assessments${params}`);
        return handleResponse(res);
    },
    getQualityAssessment: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/assessments/${id}`);
        return handleResponse(res);
    },
    createQualityAssessment: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/assessments`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateQualityAssessment: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/assessments/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteQualityAssessment: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/assessments/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // Actions
    getQualityActions: async (assessmentId?: string, status?: string) => {
        const params = new URLSearchParams();
        if (assessmentId) params.append('assessmentId', assessmentId);
        if (status) params.append('status', status);
        const queryString = params.toString() ? `?${params.toString()}` : '';
        const res = await istek(`${API_BASE_URL}/audit/quality/actions${queryString}`);
        return handleResponse(res);
    },
    createQualityAction: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/actions`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateQualityAction: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/actions/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteQualityAction: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/quality/actions/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // Quality Stats
    getQualityStats: async () => {
        const res = await istek(`${API_BASE_URL}/audit/quality/stats`);
        return handleResponse(res);
    },

    getAutoMetrics: async () => {
        const res = await istek(`${API_BASE_URL}/audit/quality/auto-metrics`);
        return handleResponse(res);
    },

    seedGias2024Checklist: async () => {
        const res = await istek(`${API_BASE_URL}/audit/quality/seed-gias-2024`, {
            method: 'POST',
        });
        return handleResponse(res);
    },

    getAnnualAssuranceSummary: async (year?: number) => {
        const q = year ? `?year=${year}` : '';
        const res = await istek(`${API_BASE_URL}/audit/quality/annual-assurance${q}`);
        return handleResponse(res);
    },

    checkRepeatFindings: async (params: { department?: string; title?: string; category?: string; excludeAuditId?: string }) => {
        const qs = new URLSearchParams();
        if (params.department) qs.append('department', params.department);
        if (params.title) qs.append('title', params.title);
        if (params.category) qs.append('category', params.category);
        if (params.excludeAuditId) qs.append('excludeAuditId', params.excludeAuditId);
        const res = await istek(`${API_BASE_URL}/audit/findings/check-repeat?${qs.toString()}`);
        return handleResponse(res);
    },

    // ==================== INDEPENDENCE DECLARATION ====================

    getIndependenceDeclarations: async (filters?: { status?: string; year?: number; userId?: string; auditId?: string }) => {
        const params = new URLSearchParams();
        if (filters?.status) params.append('status', filters.status);
        if (filters?.year) params.append('year', filters.year.toString());
        if (filters?.userId) params.append('userId', filters.userId);
        if (filters?.auditId) params.append('auditId', filters.auditId);
        const queryString = params.toString() ? `?${params.toString()}` : '';
        const res = await istek(`${API_BASE_URL}/audit/independence${queryString}`);
        return handleResponse(res);
    },
    getMyDeclarations: async () => {
        const res = await istek(`${API_BASE_URL}/audit/independence/my`);
        return handleResponse(res);
    },
    getMyIndependenceStatus: async (): Promise<{ yil: number; gerekli: boolean; durum: string | null; not: string | null }> => {
        const res = await istek(`${API_BASE_URL}/audit/independence/my/status`);
        return handleResponse(res);
    },
    getPendingDeclarations: async () => {
        const res = await istek(`${API_BASE_URL}/audit/independence/pending`);
        return handleResponse(res);
    },
    getIndependenceStats: async () => {
        const res = await istek(`${API_BASE_URL}/audit/independence/stats`);
        return handleResponse(res);
    },
    getIndependenceDeclaration: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/independence/${id}`);
        return handleResponse(res);
    },
    createIndependenceDeclaration: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/independence`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateIndependenceDeclaration: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/independence/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    reviewIndependenceDeclaration: async (id: string, data: { status: string; reviewNotes?: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/independence/${id}/review`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deleteIndependenceDeclaration: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/independence/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },

    // ==================== ÖRNEKLEME ====================

    getSamples: async (filtre?: { auditId?: string; method?: string; status?: string; conclusions?: string; search?: string; page?: number; pageSize?: number; sortBy?: string; sortDir?: 'asc' | 'desc' }) => {
        const res = await istek(`${API_BASE_URL}/audit/sampling${buildQueryString(filtre)}`);
        return handleResponse(res);
    },
    getSample: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/sampling/${id}`);
        return handleResponse(res);
    },
    getSamplingStats: async () => {
        const res = await istek(`${API_BASE_URL}/audit/sampling/stats/summary`);
        return handleResponse(res);
    },
    getSamplingRules: async (): Promise<SavingsFinanceRule[]> => {
        const res = await istek(`${API_BASE_URL}/audit/sampling/rules`);
        return handleResponse(res);
    },
    calculateSampleSize: async (veri: {
        yontem: 'NITELIK' | 'PARASAL'; guvenDuzeyi: number; tolereEdilebilirOran?: number; beklenenOran?: number; evren?: number;
        defterDegeri?: number; tolereEdilebilirTutar?: number; beklenenTutar?: number;
    }): Promise<{ sampleSize: number; allowedDeviations: number | null }> => {
        const res = await istek(`${API_BASE_URL}/audit/sampling/calculate`, {
            method: 'POST', body: JSON.stringify(veri),
        });
        return handleResponse(res);
    },
    createSampleFromFile: async (config: Record<string, unknown>, file: File) => {
        const formData = new FormData();
        formData.append('config', JSON.stringify(config));
        formData.append('file', file);
        const res = await istek(`${API_BASE_URL}/audit/sampling/from-file`, {
            method: 'POST', body: formData, timeout: UZUN_ISLEM,
        });
        return handleResponse(res);
    },
    createSampleFromDatabase: async (veri: Record<string, unknown>) => {
        const res = await istek(`${API_BASE_URL}/audit/sampling/from-database`, {
            method: 'POST', body: JSON.stringify(veri), timeout: UZUN_ISLEM,
        });
        return handleResponse(res);
    },
    verifySampleSelection: async (id: string, file: File): Promise<{ verified: boolean; message: string }> => {
        const formData = new FormData();
        formData.append('file', file);
        const res = await istek(`${API_BASE_URL}/audit/sampling/${id}/verify`, {
            method: 'POST', body: formData, timeout: UZUN_ISLEM,
        });
        return handleResponse(res);
    },
    recordSampleResults: async (id: string, veri: { deviationsFound: number; conclusions?: string; testResult?: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/sampling/${id}/results`, {
            method: 'PUT', body: JSON.stringify(veri),
        });
        return handleResponse(res);
    },
    convertSampleToFinding: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/sampling/${id}/convert-to-finding`, { method: 'POST' });
        return handleResponse(res);
    },
    deleteSample: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/sampling/${id}`, { method: 'DELETE' });
        return handleResponse(res);
    },

    downloadWorkpaper: async (id: string, defaultFileName: string = 'Çalışma Kağıdı') => {
        const res = await istek(`${API_BASE_URL}/audit/workpapers/${id}/download`);
        if (!res.ok) throw await parseApiError(res, 'Dosya indirilemedi.');
        
        const finalFileName = extractDownloadFileName(res.headers.get('content-disposition'), defaultFileName);

        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = finalFileName;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    },
    // --- WORKPAPER TEMPLATES ---
    getWorkpaperTemplates: async () => {
        const res = await istek(`${API_BASE_URL}/audit/workpaper-templates`);
        return handleResponse(res);
    },
    seedWorkpaperTemplates: async () => {
        const res = await istek(`${API_BASE_URL}/audit/workpaper-templates/seed`, {
            method: 'POST',
        });
        return handleResponse(res);
    },

    // --- DOCUMENTS VERSIONING ---
    getDocumentHistory: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/documents/${id}/history`);
        return handleResponse(res);
    },
    restoreDocumentVersion: async (id: string, versionId: string) => {
        const res = await istek(`${API_BASE_URL}/documents/${id}/restore/${versionId}`, {
            method: 'POST',
        });
        return handleResponse(res);
    },
    uploadDocument: async (formData: FormData) => {
        
        const res = await istek(`${API_BASE_URL}/documents/upload`, {
            method: 'POST',
            body: formData
        });
        return handleResponse(res);
    },
    updateDocument: async (id: string, formData: FormData) => {
        const res = await istek(`${API_BASE_URL}/documents/${id}/update`, {
            method: 'POST',
            body: formData
        });
        return handleResponse(res);
    },
    getDocuments: async (category?: string, params?: any) => {
        const query = buildQueryString({ category, ...params });
        const res = await istek(`${API_BASE_URL}/documents${query}`);
        return handleResponse(res);
    },
    previewDocument: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/documents/preview/${id}`);
        return handleResponse(res);
    },
    getDocumentViewBlobUrl: async (id: string): Promise<string> => {
        const res = await istek(`${API_BASE_URL}/documents/view/${id}`);
        if (!res.ok) {
            let msg = 'Doküman görüntülenemedi.';
            try {
                const err = await res.json();
                msg = err.message || msg;
            } catch {}
            throw new Error(msg);
        }
        const blob = await res.blob();
        return window.URL.createObjectURL(blob);
    },
    downloadEvidence: async (id: string, ad: string) => {
        const res = await istek(`${API_BASE_URL}/audit/evidence/${id}/file`);
        if (!res.ok) await handleResponse(res);
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = extractDownloadFileName(res.headers.get('Content-Disposition'), ad);
        a.click();
        URL.revokeObjectURL(url);
    },
    downloadDocument: async (id: string, fallbackName = 'Doküman') => {
        const res = await istek(`${API_BASE_URL}/documents/download/${id}`);
        if (!res.ok) {
            let msg = 'Doküman indirilemedi.';
            try {
                const err = await res.json();
                msg = err.message || msg;
            } catch {}
            throw new Error(msg);
        }
        const fileName = extractDownloadFileName(res.headers.get('Content-Disposition'), fallbackName);
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    },
    deleteDocument: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/documents/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },
    searchDocuments: async (query: string, category?: string) => {
        const params = new URLSearchParams({ q: query });
        if (category) params.append('category', category);
        const res = await istek(`${API_BASE_URL}/documents/search?${params.toString()}`);
        return handleResponse(res);
    },
    aiSearchDocuments: async (query: string) => {
        const res = await istek(`${API_BASE_URL}/documents/ai-search?q=${encodeURIComponent(query)}`);
        return handleResponse(res);
    },

    // --- ETHICS ---
    getEthicsReports: async (filters?: any) => {
        const params = new URLSearchParams(filters);
        const res = await istek(`${API_BASE_URL}/audit/ethics?${params.toString()}`);
        return handleResponse(res);
    },

    getReportWithHistory: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/${id}/history`);
        return handleResponse(res);
    },
    // Bildirim sahibinin istekleri oturum bilgisi taşımaz; kurum içinden yapılan bildirim de kişiye bağlanamaz.
    createEthicsReport: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics`, {
            method: 'POST',
            kimliksiz: true,
            body: JSON.stringify(data),
        });
        return handleResponse(res);
    },
    updateEthicsReport: async (id: string, status: string) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/${id}/status`, {
            method: 'POST',
            body: JSON.stringify({ status }),
        });
        return handleResponse(res);
    },
    updateEthicsReportNotes: async (id: string, notes: string) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/${id}/notes`, {
            method: 'POST',
            body: JSON.stringify({ notes }),
        });
        return handleResponse(res);
    },

    assignEthicsReport: async (id: string, assigneeId: string, conflictDeclared: boolean, justification?: string) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/${id}/assign`, {
            method: 'POST',
            body: JSON.stringify({ assigneeId, conflictDeclared, justification })
        });
        return handleResponse(res);
    },
    declareEthicsConflict: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/${id}/declare-conflict`, {
            method: 'POST',
        });
        return handleResponse(res);
    },
    closeEthicsReport: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/${id}/close`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    getEthicsReportByCode: async (code: string) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/query`, {
            headers: { 'X-Takip-Kodu': code }, kimliksiz: true
        });
        if (res.status === 404) return null;
        return handleResponse(res);
    },
    uploadEthicsEvidence: async (trackingCode: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const res = await istek(`${API_BASE_URL}/audit/ethics/query/evidence`, {
            method: 'POST',
            headers: { 'X-Takip-Kodu': trackingCode },
            kimliksiz: true,
            body: formData,
        });
        return handleResponse(res);
    },
    addReporterMessage: async (trackingCode: string, content: string) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/query/message`, {
            method: 'POST',
            headers: { 'X-Takip-Kodu': trackingCode },
            kimliksiz: true,
            body: JSON.stringify({ content })
        });
        return handleResponse(res);
    },

    // Admin message creation endpoint
    addEthicsMessage: async (reportId: string, content: string) => {
        const res = await istek(`${API_BASE_URL}/audit/ethics/${reportId}/message`, {
            method: 'POST',
            body: JSON.stringify({ content }),
        });
        return handleResponse(res);
    },

    // EXPORT UTILS
    exportToExcel: (data: any[], fileName: string, sheetName?: string) => {
        exportRecordsToExcel(data, fileName, sheetName);
    },

    exportToPDF: async (data: any[], title: string, departmentName?: string) => {
        const pdfTheme = require('./pdf-theme');
        const doc = new jsPDF('p', 'pt', 'a4');
        await pdfTheme.registerCorporateArialFont(doc);
        const font = pdfTheme.getPdfFontFamily();
        let y = pdfTheme.PDF_CONTENT_START_Y as number;
        const reportTitle = title;
        const C = pdfTheme.PDF_COLORS;

        y = pdfTheme.drawPdfSectionHeader(doc, title, y);

        if (data.length > 0) {
            if (data.length > 1) {
                const headers = Object.keys(data[0]);
                const rows = data.map((obj: any) => Object.values(obj));

                (autoTable as any)(doc, {
                    head: [headers],
                    body: rows as any,
                    startY: y,
                    headStyles: { fillColor: C.primary, textColor: C.white, fontStyle: 'bold', font, fontSize: 10 },
                    styles: { fontSize: 9.5, font, lineColor: C.border, lineWidth: 0.3 },
                    alternateRowStyles: { fillColor: C.bgLight },
                });
            } else {
                const audit = data[0];
                doc.setFontSize(10);
                doc.setTextColor(C.text[0], C.text[1], C.text[2]);

                Object.entries(audit).forEach(([key, value]) => {
                    if (typeof value !== 'object' && value !== null) {
                        doc.setFont(font, 'bold');
                        doc.setFontSize(10);
                        doc.setTextColor(C.textSecondary[0], C.textSecondary[1], C.textSecondary[2]);
                        doc.text(`${key}:`, 36, y);
                        doc.setFont(font, 'normal');
                        doc.setTextColor(C.text[0], C.text[1], C.text[2]);
                        doc.text(String(value), 110, y, { maxWidth: doc.internal.pageSize.getWidth() - 150, align: 'justify' });
                        y += 16;
                    }
                });
            }
        }

        pdfTheme.applyPdfTemplate(doc, reportTitle, false, departmentName);
        doc.save(`${sanitizeTurkishFileName(title, 'Rapor')}.pdf`);
    },

    // PLANS
    getPlans: async (params?: any) => {
        const queryString = buildQueryString(params);
        const res = await istek(`${API_BASE_URL}/audit/plans${queryString}`);
        return handleResponse(res);
    },
    getPlan: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/plans/${id}`);
        return handleResponse(res);
    },
    createPlan: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/plans`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updatePlan: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/plans/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    deletePlan: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/plans/${id}`, {
            method: 'DELETE',
        });
        return handleResponse(res);
    },
    uploadPlanDocument: async (id: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const res = await istek(`${API_BASE_URL}/audit/plans/${id}/document`, {
            method: 'POST',
            body: formData
        });
        return handleResponse(res);
    },

    // TRASH
    getDeletedAudits: async () => {
        const res = await istek(`${API_BASE_URL}/audit/trash/audits`);
        return handleResponse(res);
    },
    getDeletedFindings: async () => {
        const res = await istek(`${API_BASE_URL}/audit/trash/findings`);
        return handleResponse(res);
    },
    getDeletedPlans: async () => {
        const res = await istek(`${API_BASE_URL}/audit/trash/plans`);
        return handleResponse(res);
    },
    getDeletedEthics: async () => {
        const res = await istek(`${API_BASE_URL}/audit/trash/ethics`);
        return handleResponse(res);
    },
    getDeletedDocuments: async () => {
        const res = await istek(`${API_BASE_URL}/audit/trash/documents`);
        return handleResponse(res);
    },
    restoreAudit: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/audits/${id}/restore`, { method: 'POST' });
        return handleResponse(res);
    },
    restoreFinding: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/findings/${id}/restore`, { method: 'POST' });
        return handleResponse(res);
    },
    restorePlan: async (id: string) => {
        // Assuming endpoint exists or similar pattern
        const res = await istek(`${API_BASE_URL}/audit/trash/plans/${id}/restore`, { method: 'POST' });
        return handleResponse(res);
    },
    restoreEthics: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/ethics/${id}/restore`, { method: 'POST' });
        return handleResponse(res);
    },
    restoreDocument: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/documents/${id}/restore`, { method: 'POST' });
        return handleResponse(res);
    },

    permanentDeleteAudit: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/audits/${id}/permanent`, { method: 'DELETE' });
        return handleResponse(res);
    },
    permanentDeleteFinding: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/findings/${id}/permanent`, { method: 'DELETE' });
        return handleResponse(res);
    },
    permanentDeletePlan: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/plans/${id}/permanent`, { method: 'DELETE' });
        return handleResponse(res);
    },
    permanentDeleteEthics: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/ethics/${id}/permanent`, { method: 'DELETE' });
        return handleResponse(res);
    },
    permanentDeleteDocument: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/trash/documents/${id}/permanent`, { method: 'DELETE' });
        return handleResponse(res);
    },



    sendReportToBDDK: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/reports/${id}/send-to-bddk`, {
            method: 'POST',
        });
        return handleResponse(res);
    },

    // FOLLOW-UP & CONCILIATION (ADIM 1)
    getFollowUpActions: async (filtre: { page: number; pageSize: number; durum?: string; ara?: string; sortBy?: string; sortDir?: string }): Promise<AksiyonListesi> => {
        const dolu = Object.entries(filtre).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]);
        const res = await istek(`${API_BASE_URL}/audit/follow-up?${new URLSearchParams(dolu)}`);
        return handleResponse(res);
    },
    updateFollowUpStatus: async (id: string, durum: 'TAMAMLANDI' | 'ACIK', aciklama: string) => {
        const res = await istek(`${API_BASE_URL}/audit/follow-up/${id}/status`, {
            method: 'PUT',
            body: JSON.stringify({ durum, aciklama })
        });
        return handleResponse(res);
    },

    getConciliationObjections: async (filters?: { durum?: string; findingId?: string; page?: number; pageSize?: number }) => {
        const params = new URLSearchParams(filters as any);
        const res = await istek(`${API_BASE_URL}/audit/conciliation?${params.toString()}`);
        return handleResponse(res);
    },
    addConciliationOpinion: async (objectionId: string, mufettisGorusu: string) => {
        const res = await istek(`${API_BASE_URL}/audit/conciliation/${objectionId}/opinion`, {
            method: 'PUT',
            body: JSON.stringify({ mufettisGorusu })
        });
        return handleResponse(res);
    },
    decideConciliationObjection: async (objectionId: string, data: { durum: 'KABUL_EDILDI' | 'REDDEDILDI'; kararGerekce: string }) => {
        const res = await istek(`${API_BASE_URL}/audit/conciliation/${objectionId}/decide`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },

    // Evidence API
    verifyEvidence: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/audit/evidence/${id}/verify`, {
            method: 'POST',
        });
        return handleResponse(res);
    },
    invalidateEvidence: async (id: string, gerekce: string) => {
        const res = await istek(`${API_BASE_URL}/audit/evidence/${id}/invalidate`, {
            method: 'POST',
            body: JSON.stringify({ gerekce })
        });
        return handleResponse(res);
    },
    getEvidenceChain: async (bulguId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/evidence/chain/${bulguId}`);
        return handleResponse(res);
    },

    // Company Document API
    createCompanyDocument: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/company-documents`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    updateCompanyDocumentVersion: async (id: string, data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/company-documents/${id}/version`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    linkDocumentToEntity: async (data: any) => {
        const res = await istek(`${API_BASE_URL}/audit/company-documents/link`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return handleResponse(res);
    },
    getExpiringCompanyDocuments: async () => {
        const res = await istek(`${API_BASE_URL}/audit/company-documents/expiring`);
        return handleResponse(res);
    },
    getCompanyDocuments: async (params?: { tur?: string; durum?: string; search?: string }) => {
        const query = new URLSearchParams();
        if (params?.tur) query.append('tur', params.tur);
        if (params?.durum) query.append('durum', params.durum);
        if (params?.search) query.append('search', params.search);

        const res = await istek(`${API_BASE_URL}/audit/company-documents?${query.toString()}`);
        return handleResponse(res);
    },
    getDocumentReferences: async (kaynakTuru: string, kaynakId: string) => {
        const res = await istek(`${API_BASE_URL}/audit/company-documents/references?kaynakTuru=${encodeURIComponent(kaynakTuru)}&kaynakId=${encodeURIComponent(kaynakId)}`);
        return handleResponse(res);
    },
    uploadCompanyDocument: async (formData: FormData) => {
        const res = await istek(`${API_BASE_URL}/audit/company-documents/upload`, {
            method: 'POST',
            body: formData,
        });
        return handleResponse(res);
    },
    uploadCompanyDocumentVersion: async (id: string, formData: FormData) => {
        const res = await istek(`${API_BASE_URL}/audit/company-documents/${id}/upload-version`, {
            method: 'POST',
            body: formData,
        });
        return handleResponse(res);
    },
    downloadCompanyDocument: async (id: string, fallbackName = 'Mevzuat Dokümanı') => {
        const res = await istek(`${API_BASE_URL}/audit/company-documents/${id}/download`);
        if (!res.ok) throw await parseApiError(res, 'Doküman indirilemedi.');
        const fileName = extractDownloadFileName(res.headers.get('content-disposition'), fallbackName);
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    },

    // Air-Gapped Parametric Governance Engine API
    getGovernanceConfig: async () => {
        const res = await istek(`${API_BASE_URL}/governance/config`);
        return handleResponse(res);
    },
    getGovernanceVersions: async () => {
        const res = await istek(`${API_BASE_URL}/governance/versions`);
        return handleResponse(res);
    },
    saveGovernanceConfig: async (payload: { config: any; title?: string; changeSummary?: string; sourceDocumentId?: string; publish?: boolean }) => {
        const res = await istek(`${API_BASE_URL}/governance/config`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
        return handleResponse(res);
    },
    publishGovernanceDraft: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/governance/versions/${id}/publish`, {
            method: 'POST',
        });
        return handleResponse(res);
    },
    rollbackGovernanceVersion: async (id: string) => {
        const res = await istek(`${API_BASE_URL}/governance/versions/${id}/rollback`, {
            method: 'POST',
        });
        return handleResponse(res);
    },
    exportGovernanceBundle: async () => {
        const res = await istek(`${API_BASE_URL}/governance/export`);
        return handleResponse(res);
    },
    importGovernanceBundle: async (bundle: any) => {
        const res = await istek(`${API_BASE_URL}/governance/import`, {
            method: 'POST',
            body: JSON.stringify(bundle),
        });
        return handleResponse(res);
    },
    uploadGovernanceLogo: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const res = await istek(`${API_BASE_URL}/governance/upload-logo`, {
            method: 'POST',
            body: formData,
        });
        return handleResponse(res);
    },
    runGovernanceDiagnostics: async () => {
        const res = await istek(`${API_BASE_URL}/governance/diagnostics`);
        return handleResponse(res);
    },
    runGovernanceSelfHeal: async () => {
        const res = await istek(`${API_BASE_URL}/governance/self-heal`, {
            method: 'POST',
        });
        return handleResponse(res);
    },
    getCombinedAssuranceSignals: async () => {
        const res = await istek(`${API_BASE_URL}/audit/combined-assurance/signals`);
        return handleResponse(res);
    },
    importCombinedSignalToAudit: async (payload: {
        sourceType: 'CONTROL_DEFICIENCY' | 'RISK_ALERT' | 'SANCTION_MATCH' | 'MASAK_STR';
        sourceId: string;
        targetAuditId: string;
    }) => {
        const res = await istek(`${API_BASE_URL}/audit/combined-assurance/import-to-audit`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
        return handleResponse(res);
    },
};


