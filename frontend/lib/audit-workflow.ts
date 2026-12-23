import type { YetkiKodu } from './permission-codes';

export type FindingStatus =
    | 'Taslak'
    | 'Gözetim Onayında'
    | 'Gözden Geçirme Bekliyor'
    | 'Müdür Onayında'
    | 'Onay Bekliyor'
    | 'Revizyon Gerekli'
    | 'Tebliğe Hazır'
    | 'Onaylandı'
    | 'Tebliğ Edildi'
    | 'Birim Yanıtladı'
    | 'Takip Ediliyor'
    | 'Doğrulama Bekliyor'
    | 'Tamamlandı'
    | 'Risk Kabul Edildi'
    | 'Denetim Esnasında Giderildi';

export interface WorkflowTransition {
    to: FindingStatus;
    label: string;
    yetki: YetkiKodu;
    icon: string; // lucide ikon adı
    style: 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info';
    requireNote?: boolean;
    notify?: string[];
    /** Bu geçiş yalnızca gözetim sorumlusu atanmışsa gösterilir */
    requireSupervisor?: boolean;
    /** Bu geçiş yalnızca gözetim sorumlusu ATANMAMIŞ ise gösterilir (bypass) */
    requireNoSupervisor?: boolean;
}

// Süreç Log Kaydı Arayüzü
export interface ProcessLogEntry {
    timestamp: string;
    user: string;
    action: string;
    note?: string;
    from?: string;
    to?: string;
}

export const findingWorkflow: Record<string, { transitions: WorkflowTransition[] }> = {
    'Taslak': {
        transitions: [
            // Gözetim sorumlusu varsa → Gözetim Onayında
            { to: 'Gözetim Onayında', label: 'Gözetim Onayına Gönder', yetki: 'AUDIT:EDIT', icon: 'Send', style: 'primary', notify: ['supervisor'], requireSupervisor: true },
            // Gözetim sorumlusu yoksa → direkt Müdür Onayında (CAE)
            { to: 'Müdür Onayında', label: 'Kurul Müdürü Onayına Gönder', yetki: 'AUDIT:EDIT', icon: 'Send', style: 'primary', notify: ['cae'], requireNoSupervisor: true }
        ]
    },
    'Gözetim Onayında': {
        transitions: [
            { to: 'Müdür Onayında', label: 'Gözetimi Onayla (Müdüre İlet)', yetki: 'AUDIT:FINDING_SUPERVISE', icon: 'CheckCircle', style: 'success', notify: ['cae'] },
            { to: 'Revizyon Gerekli', label: 'Revizyon İste', yetki: 'AUDIT:FINDING_SUPERVISE', icon: 'History', style: 'danger', requireNote: true, notify: ['inspector'] }
        ]
    },
    'Gözden Geçirme Bekliyor': {
        transitions: [
            { to: 'Müdür Onayında', label: 'Gözetimi Onayla (Müdüre İlet)', yetki: 'AUDIT:FINDING_SUPERVISE', icon: 'CheckCircle', style: 'success', notify: ['cae'] },
            { to: 'Revizyon Gerekli', label: 'Revizyon İste', yetki: 'AUDIT:FINDING_SUPERVISE', icon: 'History', style: 'danger', requireNote: true, notify: ['inspector'] }
        ]
    },
    'Müdür Onayında': {
        transitions: [
            { to: 'Tebliğe Hazır', label: 'Onayla (Tebliğe Hazır)', yetki: 'AUDIT:FINDING_APPROVE', icon: 'CheckCircle', style: 'success', notify: ['inspector'] },
            { to: 'Revizyon Gerekli', label: 'Revizyon İste', yetki: 'AUDIT:FINDING_APPROVE', icon: 'History', style: 'danger', requireNote: true, notify: ['inspector'] }
        ]
    },
    'Onay Bekliyor': {
        transitions: [
            { to: 'Tebliğe Hazır', label: 'Onayla (Tebliğe Hazır)', yetki: 'AUDIT:FINDING_APPROVE', icon: 'CheckCircle', style: 'success', notify: ['inspector'] },
            { to: 'Revizyon Gerekli', label: 'Revizyon İste', yetki: 'AUDIT:FINDING_APPROVE', icon: 'History', style: 'danger', requireNote: true, notify: ['inspector'] }
        ]
    },
    'Revizyon Gerekli': {
        transitions: [
            { to: 'Gözetim Onayında', label: 'Tekrar Gözetim Onayına Gönder', yetki: 'AUDIT:EDIT', icon: 'RotateCw', style: 'warning', notify: ['supervisor'], requireSupervisor: true },
            { to: 'Müdür Onayında', label: 'Tekrar Müdür Onayına Gönder', yetki: 'AUDIT:EDIT', icon: 'RotateCw', style: 'warning', notify: ['cae'], requireNoSupervisor: true }
        ]
    },
    'Tebliğe Hazır': {
        transitions: [
            { to: 'Tebliğ Edildi', label: 'Tebliğ Et', yetki: 'AUDIT:EDIT', icon: 'Send', style: 'info', notify: ['unit'] }
        ]
    },
    'Onaylandı': {
        transitions: [
            { to: 'Tebliğ Edildi', label: 'Tebliğ Et', yetki: 'AUDIT:EDIT', icon: 'Send', style: 'info', notify: ['unit'] }
        ]
    },
    'Tebliğ Edildi': {
        transitions: []
        // Birim mutabakat modülü üzerinden yanıtlar → otomatik 'Birim Yanıtladı' geçişi
    },
    'Birim Yanıtladı': {
        transitions: [
            { to: 'Takip Ediliyor', label: 'Takibe Al', yetki: 'AUDIT:EDIT', icon: 'PlayCircle', style: 'primary' },
            { to: 'Tamamlandı', label: 'Doğrula ve Kapat', yetki: 'AUDIT:EDIT', icon: 'CheckCircle', style: 'success', requireNote: true }
        ]
    },
    'Takip Ediliyor': {
        transitions: [
            { to: 'Doğrulama Bekliyor', label: 'Kanıt Geldi (Doğrulamaya Al)', yetki: 'AUDIT:EDIT', icon: 'FileSearch', style: 'primary' }
        ]
    },
    'Doğrulama Bekliyor': {
        transitions: [
            { to: 'Tamamlandı', label: 'Onayla ve Kapat', yetki: 'AUDIT:EDIT', icon: 'CheckCircle', style: 'success', requireNote: true },
            { to: 'Takip Ediliyor', label: 'Reddet', yetki: 'AUDIT:EDIT', icon: 'XCircle', style: 'danger', requireNote: true }
        ]
    },
    'Tamamlandı': { transitions: [] },
    'Risk Kabul Edildi': { transitions: [] },
    'Denetim Esnasında Giderildi': { transitions: [] }
};

/**
 * Mevcut durumda kullanıcının yapabileceği geçişleri döndürür.
 * @param hasSupervisor Denetimde gözetim sorumlusu atanmış mı? Atanmamışsa gözetim adımı atlanır.
 * @param kendiBulgusu Bulguyu oluşturan ya da sorumlusu, onay aşamasındaki kendi bulgusuna karar veremez.
 */
export const getAvailableTransitions = (
    currentStatus: string,
    yetkili: (...kodlar: YetkiKodu[]) => boolean,
    hasSupervisor: boolean,
    kendiBulgusu: boolean
): WorkflowTransition[] => {
    if (kendiBulgusu && ONAY_DURUMLARI.has(currentStatus)) return [];
    return (findingWorkflow[currentStatus]?.transitions ?? []).filter(t =>
        yetkili(t.yetki) && !(t.requireSupervisor && !hasSupervisor) && !(t.requireNoSupervisor && hasSupervisor)
    );
};

const ONAY_DURUMLARI = new Set(['Gözetim Onayında', 'Gözden Geçirme Bekliyor', 'Müdür Onayında', 'Onay Bekliyor']);

// "Revizyon Gerekli" durumundan geçişe izin verilip verilmediğini kontrol et
export const canTransitionFromRejection = (finding: { status: string; modifiedAfterRejection?: boolean }): { allowed: boolean; reason?: string } => {
    if (finding.status !== 'Revizyon Gerekli') {
        return { allowed: true };
    }

    if (!finding.modifiedAfterRejection) {
        return {
            allowed: false,
            reason: 'Reddedilen bulguda değişiklik yapmadan tekrar onaya gönderemezsiniz! Lütfen bulguyu düzenleyin.'
        };
    }

    return { allowed: true };
};

// Bulguya süreç log kaydı ekle
export const addProcessLogEntry = (
    processLog: ProcessLogEntry[] = [],
    action: string,
    user: string,
    note?: string,
    from?: string,
    to?: string
): ProcessLogEntry[] => {
    return [...processLog, {
        timestamp: new Date().toISOString(),
        user,
        action,
        note,
        from,
        to
    }];
};

// Geriye uyumluluk için merkezi kaynaktan yeniden dışa aktar
export { getStatusBadgeClass } from './audit-utils';

// İş Akışı Geçiş Buton Stilleri
export const getTransitionButtonClass = (style: string): string => {
    switch (style) {
        case 'primary': return 'btn bg-primary text-white hover:bg-primary/90 shadow-sm';
        case 'success': return 'btn bg-green-600 text-white hover:bg-green-700 shadow-sm';
        case 'danger': return 'btn bg-red-600 text-white hover:bg-red-700 shadow-sm';
        case 'warning': return 'btn bg-amber-500 text-white hover:bg-amber-600 shadow-sm';
        case 'info': return 'btn bg-blue-600 text-white hover:bg-blue-700 shadow-sm';
        case 'secondary': return 'btn bg-gray-600 text-white hover:bg-gray-700 shadow-sm';
        default: return 'btn bg-gray-600 text-white hover:bg-gray-700 shadow-sm';
    }
};
