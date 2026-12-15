export interface LogEntry {
    id: number | string;
    date: string;
    action: string;
    description: string;
    module: 'Risk' | 'Audit' | 'Compliance';
    entityId?: string | number;
    user: string;
    details?: {
        before?: any;
        after?: any;
        [key: string]: any;
    };
}

import { API_BASE_URL as API_BASE } from './config';

function getAuthHeaders(): HeadersInit {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('access_token') || localStorage.getItem('token')) : null;
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
}

export const RiskLogger = {
    /**
     * Risk modülüne özgü WORM backend uç noktasından (/risk/logs) kalıcı logları getirir.
     */
    getLogs: async (): Promise<LogEntry[]> => {
        const res = await fetch(`${API_BASE}/risk/logs`, {
            headers: getAuthHeaders(),
        });
        if (!res.ok) {
            throw new Error(`Risk logları yüklenemedi (HTTP ${res.status})`);
        }
        const payload = await res.json();
        const rows: any[] = Array.isArray(payload) ? payload : (payload?.data || payload?.items || []);
        return rows.map((log: any) => {
            let parsedDetails: any;
            if (log.changeData) {
                try { parsedDetails = JSON.parse(log.changeData); } catch { parsedDetails = undefined; }
            }
            return {
                id: log.id,
                date: log.date || log.created_at || new Date().toISOString(),
                action: log.action,
                description: log.details || '',
                module: 'Risk' as const,
                user: log.user || 'Risk Yönetimi',
                details: parsedDetails,
            };
        });
    },

    /**
     * WORM DB logu ekler (yerel silinebilir localStorage kullanmaz).
     */
    addLog: async (entry: Omit<LogEntry, 'id' | 'date'>): Promise<void> => {
        if (typeof window === 'undefined') return;
        const res = await fetch(`${API_BASE}/risk/logs`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
                action: entry.action,
                details: entry.description,
                targetType: 'RiskScenario',
                targetId: entry.entityId ? String(entry.entityId) : undefined,
            }),
        });
        if (!res.ok) {
            console.error(`Risk WORM log yazılamadı (HTTP ${res.status})`);
        }
    },
};
