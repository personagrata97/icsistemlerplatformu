import { Activity, AlertTriangle, CheckCircle, Clock, FileText, RotateCcw } from 'lucide-react';
import ActionCards from '@/components/ui/ActionCards';
import { BULGU, ONAY_BEKLEYEN, bulguListesi } from '@/lib/finding-status';

/** Teftiş ana paneli ile yönetici panelinin ortak kartları. Her kart, saydığı kayıtların listesini açar. */
export default function AuditActionCards({ stats }: { stats: any }) {
    const geciken = stats?.overdueActionsCount || 0;
    const yaklasan = stats?.dueSoonActionsCount || 0;
    return (
        <ActionCards kartlar={[
            { ad: 'Aktif Denetimler', aciklama: 'Sahada devam eden denetim faaliyetleri', sayi: stats?.activeAudits || 0, yol: '/audit/audits?status=Devam%20Ediyor', renk: 'gri', Ikon: Activity },
            { ad: 'Revizyon Bekleyenler', aciklama: 'Düzeltilmesi istenen bulgular', sayi: stats?.pendingRevisions || 0, yol: bulguListesi([BULGU.REVIZYON]), renk: 'kirmizi', Ikon: RotateCcw },
            { ad: 'Onay Bekleyenler', aciklama: 'Gözetim ya da müdür onayındaki bulgular', sayi: stats?.pendingApprovals || 0, yol: bulguListesi(ONAY_BEKLEYEN), renk: 'mavi', Ikon: Clock },
            { ad: 'Mutabakat Bekleyenler', aciklama: 'Birim yanıtı beklenen ya da yanıtı değerlendirilecek bulgular', sayi: stats?.pendingNotifications || 0, yol: bulguListesi([BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI]), renk: 'mor', Ikon: FileText },
            {
                ad: 'Aksiyon Takibi', sayi: geciken + yaklasan, yol: `/audit/follow-up${geciken ? '?status=GECIKMIS' : ''}`, renk: geciken ? 'kirmizi' : 'turuncu', Ikon: AlertTriangle,
                vurgu: geciken ? `${geciken} Geciken` : undefined, aciklama: yaklasan ? `${yaklasan} aksiyonun vadesi 15 gün içinde` : geciken ? '' : 'Geciken ya da vadesi yaklaşan aksiyon yok',
            },
            { ad: 'Doğrulama Bekleyenler', aciklama: 'Birimin tamamladığını bildirdiği, doğrulanacak bulgular', sayi: stats?.pendingVerification || 0, yol: bulguListesi([BULGU.DOGRULAMADA]), renk: 'yesil', Ikon: CheckCircle },
        ]} />
    );
}
