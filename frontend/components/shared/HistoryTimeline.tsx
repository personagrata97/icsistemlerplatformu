import Timeline, { TimelineActionType } from '@/components/ui/Timeline';
import { renderSmartText } from '@/lib/audit-utils';
import { formatDateTime } from '@/lib/format-utils';
import type { IslemKaydi, IslemTuru } from '@/lib/logs-api';

const ZAMAN_CIZELGESI_TURU: Record<IslemTuru, TimelineActionType> = {
    create: 'create', update: 'update', delete: 'delete', status: 'status_change', view: 'default', login: 'default', security: 'default',
};
const GOSTERILEN_DEGISIKLIK = 8;
const kisalt = (metin: string) => (metin.length > 200 ? `${metin.slice(0, 200)}…` : metin);

/** Bir kaydın (denetim, bulgu, etik bildirim) işlem geçmişi. `kayitTuruGoster`: geçmişte birden çok kayıt türü varsa. */
export default function HistoryTimeline({ logs, emptyMessage, kayitTuruGoster = false }: { logs?: IslemKaydi[]; emptyMessage?: string; kayitTuruGoster?: boolean }) {
    return (
        <Timeline
            emptyStateMessage={emptyMessage}
            events={(logs || []).map((k) => {
                // Yeni kaydın içeriği kendi ekranında görünür; geçmişte yalnızca değişen alanlar listelenir.
                const guncellenen = (k.changes || []).filter((d) => d.once !== undefined);
                const degisen = guncellenen.filter((d) => d.sonra !== 'Gizli');
                const gizliler = guncellenen.filter((d) => d.sonra === 'Gizli').map((d) => d.alan);
                const ayrinti = k.details?.endsWith('görüntülendi.') ? '' : k.details;
                return {
                    id: k.id,
                    timestamp: formatDateTime(k.date),
                    user: k.user,
                    title: kayitTuruGoster && !k.actionLabel.toLocaleLowerCase('tr-TR').includes(k.targetLabel.toLocaleLowerCase('tr-TR')) ? `${k.targetLabel}: ${k.actionLabel.toLocaleLowerCase('tr-TR')}` : k.actionLabel,
                    actionType: ZAMAN_CIZELGESI_TURU[k.kind] || 'default',
                    description: (ayrinti || guncellenen.length > 0) && (
                        <div className="space-y-2">
                            {ayrinti && <div className="leading-relaxed">{renderSmartText(ayrinti)}</div>}
                            {gizliler.length > 0 && <p className="text-xs text-slate-500"><span className="font-semibold text-slate-600">Değişen: </span>{gizliler.join(', ')}</p>}
                            {degisen.length > 0 && (
                                <ul className="space-y-1.5">
                                    {degisen.slice(0, GOSTERILEN_DEGISIKLIK).map((d) => (
                                        <li key={d.alan} className="text-xs">
                                            <span className="font-semibold text-slate-600">{d.alan}: </span>
                                            <span className="text-slate-500">{kisalt(d.once || '-')}</span>
                                            <span className="text-slate-400"> → </span>
                                            <span className="font-semibold text-slate-800">{kisalt(d.sonra)}</span>
                                        </li>
                                    ))}
                                    {degisen.length > GOSTERILEN_DEGISIKLIK && <li className="text-xs text-slate-500">ve {degisen.length - GOSTERILEN_DEGISIKLIK} alan daha</li>}
                                </ul>
                            )}
                        </div>
                    ),
                };
            })}
        />
    );
}
