import type { DenetimPaneli } from '@/lib/panel';
import { Activity, AlertTriangle, CheckCircle, Clock, FileText, RotateCcw } from 'lucide-react';
import ActionCards from '@/components/ui/ActionCards';
import { BULGU, ONAY_BEKLEYEN, bulguListesi } from '@/lib/finding-status';

/** Teftiş ana paneli ile yönetici panelinin ortak kartları. Her kart, saydığı kayıtların listesini açar. */
export default function AuditActionCards({ sayilar }: { sayilar: DenetimPaneli['aksiyonlar'] }) {
    const { geciken, yaklasan } = sayilar;
    return (
        <ActionCards kartlar={[
            { ad: 'Süren Denetimler', aciklama: 'Saha çalışması süren denetimler', sayi: sayilar.sahada, yol: '/audit/audits?status=Devam%20Ediyor', anlam: 'info', Ikon: Activity },
            { ad: 'Revizyon Bekleyenler', aciklama: 'Düzeltilmesi istenen bulgular', sayi: sayilar.revizyon, yol: bulguListesi([BULGU.REVIZYON]), anlam: 'warning', Ikon: RotateCcw },
            { ad: 'Onay Bekleyenler', aciklama: 'Gözetim ya da müdür onayındaki bulgular', sayi: sayilar.onay, yol: bulguListesi(ONAY_BEKLEYEN), anlam: 'warning', Ikon: Clock },
            { ad: 'Mutabakat Bekleyenler', aciklama: 'Birim yanıtı beklenen ya da yanıtı değerlendirilecek bulgular', sayi: sayilar.mutabakat, yol: bulguListesi([BULGU.TEBLIG_EDILDI, BULGU.BIRIM_YANITLADI]), anlam: 'warning', Ikon: FileText },
            {
                ad: 'Aksiyon Takibi', sayi: geciken + yaklasan, yol: '/audit/follow-up?status=GECIKMIS,YAKLASAN', anlam: 'warning', Ikon: AlertTriangle,
                vurgu: geciken ? `${geciken} Geciken` : undefined, aciklama: yaklasan ? `${yaklasan} aksiyonun termini 15 gün içinde` : geciken ? '' : 'Geciken ya da termini yaklaşan aksiyon yok',
            },
            { ad: 'Doğrulama Bekleyenler', aciklama: 'Birimin tamamladığını bildirdiği, doğrulanacak bulgular', sayi: sayilar.dogrulama, yol: bulguListesi([BULGU.DOGRULAMADA]), anlam: 'warning', Ikon: CheckCircle },
        ]} />
    );
}
