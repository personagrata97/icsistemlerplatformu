import type { Prisma } from '@prisma/client';

export interface NotificationPayload {
    title: string;
    description: string;
    /** warning ve error kişiden iş bekler; okunmazsa e-postayla da gider. */
    type?: 'success' | 'warning' | 'info' | 'error';
    category?: string;
    link?: string;
    module?: string;
    /** Aynı iş için birime e-posta zaten gittiyse kişiye ikinci e-posta gönderilmez. */
    epostasiz?: boolean;
}

/** Konusu verilmeyen bildirim modülünün adıyla gruplanır. */
const KONU: Record<string, string> = { control: 'İç Kontrol', risk: 'Risk', sanction: 'MASAK Uyum', settings: 'Ayarlar' };

/** Kişilere bildirim yazar; veritabanı işleminin içinde de çağrılabilir. Boş ve yinelenen kimlikler atlanır. */
export async function bildir(db: Pick<Prisma.TransactionClient, 'notification'>, kisiler: (string | null | undefined)[], b: NotificationPayload): Promise<void> {
    const kimlikler = [...new Set(kisiler)].filter((x): x is string => !!x), { title, description, type = 'info', category, link, module = 'audit' } = b;
    if (!kimlikler.length) return;
    const epostaBekliyor = !b.epostasiz && (type === 'warning' || type === 'error');
    await db.notification.createMany({ data: kimlikler.map(userId => ({ userId, title, description, type, category: category || KONU[module] || 'Genel', link, module, epostaBekliyor })) });
}
