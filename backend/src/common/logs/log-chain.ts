import * as crypto from 'crypto';
import { gizliAnahtar } from '../secret-keys';

/**
 * İşlem kayıtları birbirine zincirlenir: her kaydın özeti, bir önceki kaydın özetini de kapsar.
 * Bir kayıt sonradan değiştirilir, silinir ya da araya kayıt eklenirse zincir o noktada kopar.
 * Özet gizli anahtarla üretildiği için yalnızca veritabanına erişen biri zinciri yeniden kuramaz.
 */
export const ZINCIR_BASI = '0';

export interface ZincirKaydi {
    sequence: number;
    date: Date;
    user?: string | null;
    userId?: string | null;
    action?: string | null;
    kind?: string | null;
    details?: string | null;
    targetType?: string | null;
    targetId?: string | null;
    auditId?: string | null;
    changeData?: string | null;
    ipAddress?: string | null;
    requestId?: string | null;
    device?: string | null;
    moduller?: string | null;
}

export function kayitOzeti(oncekiOzet: string, k: ZincirKaydi): string {
    const icerik = JSON.stringify([
        oncekiOzet, k.sequence, new Date(k.date).toISOString(), k.user ?? null, k.userId ?? null, k.action ?? null, k.kind ?? null,
        k.details ?? null, k.targetType ?? null, k.targetId ?? null, k.auditId ?? null, k.changeData ?? null, k.ipAddress ?? null,
        // Bu alanlar eklenmeden önce yazılan kayıtların özeti değişmesin diye yalnızca doluysa katılır.
        ...(k.requestId || k.device ? [k.requestId ?? null, k.device ?? null] : []),
        ...(k.moduller ? [{ moduller: k.moduller }] : []),
    ]);
    return crypto.createHmac('sha256', gizliAnahtar('LOG_SIGNING_KEY')).update(icerik).digest('hex');
}

/** Sıra numarası ve imza eklenmeden önce yazılmış kayıtların özeti. Yalnızca zincirin başındaki eski kayıtları doğrulamak için. */
export function eskiKayitOzeti(oncekiOzet: string, k: Omit<ZincirKaydi, 'sequence' | 'date'>): string {
    const icerik = oncekiOzet + JSON.stringify({
        user: k.user || 'System',
        action: k.action ?? null,
        details: k.details ?? null,
        targetType: k.targetType || 'General',
        targetId: k.targetId ?? null,
        auditId: k.auditId ?? null,
        changeData: k.changeData ?? null,
        ipAddress: k.ipAddress ?? null,
    });
    return crypto.createHash('sha256').update(icerik).digest('hex');
}
