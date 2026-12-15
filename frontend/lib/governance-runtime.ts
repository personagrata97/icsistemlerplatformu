// ============================================================
// MERKEZİ YÖNETİŞİM ÇALIŞMA ZAMANI (FRONTEND GOVERNANCE RUNTIME)
// ============================================================
// Ayarlar -> Yönetişim Motoru (GovernanceEngineTab) üzerinden yapılan
// tüm kimlik, iş akışı, bulgu SLA matrisi ve PDF tasarım değişikliklerini
// tüm frontend bileşenlerine (ORG, finding-policy, pdf-theme) canlı yansıtır.
// ============================================================

const STORAGE_KEY = 'active_governance_config_v1';

let memoryConfig: any = null;

export function setFrontendGovernanceConfig(config: any) {
    if (!config) return;
    memoryConfig = config;
    if (typeof window !== 'undefined') {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
        } catch {
            // ignore storage quota errors
        }
    }
}

export function getFrontendGovernanceConfig(): any {
    if (memoryConfig) return memoryConfig;
    if (typeof window !== 'undefined') {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                memoryConfig = JSON.parse(raw);
                return memoryConfig;
            }
        } catch {
            // ignore parse errors
        }
    }
    return null;
}
