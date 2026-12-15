import * as crypto from 'crypto';

export interface CanonicalLogInput {
    user?: string | null;
    action?: string | null;
    details?: string | null;
    targetType?: string | null;
    targetId?: string | null;
    auditId?: string | null;
    changeData?: string | null;
    ipAddress?: string | null;
}

/**
 * PrismaService (yazma) ve AuditLogService / GovernanceConfigService (doğrulama)
 * arasında birebir aynı kanonik JSON yapısını üretir.
 * undefined ve null değerleri aynı şekilde null'a normalize eder.
 */
export function buildCanonicalAuditLogPayload(data: CanonicalLogInput) {
    return {
        user: data.user || 'System',
        action: data.action ?? null,
        details: data.details ?? null,
        targetType: data.targetType || 'General',
        targetId: data.targetId ?? null,
        auditId: data.auditId ?? null,
        changeData: data.changeData ?? null,
        ipAddress: data.ipAddress ?? null,
    };
}

export function computeAuditLogHash(previousHash: string, data: CanonicalLogInput): string {
    const payload = buildCanonicalAuditLogPayload(data);
    const hashInput = previousHash + JSON.stringify(payload);
    return crypto.createHash('sha256').update(hashInput).digest('hex');
}
