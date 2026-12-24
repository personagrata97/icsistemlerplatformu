import { PLAN, PLAN_TURU, planApi, planFarklari, type PlanDetayi, type PlanSatiri } from './denetim-plani';
import { formatDate } from './format-utils';

/** Satırın dönemi: yıllık planda tarih aralığı, çok yıllık planda yıl */
export const satirDonemi = (kind: string, s: Pick<PlanSatiri, 'year' | 'startDate' | 'endDate'>) =>
    kind === PLAN_TURU.COK_YILLIK ? String(s.year) : s.startDate && s.endDate ? `${formatDate(s.startDate)} - ${formatDate(s.endDate)}` : '-';

/** Yönetim Kurulu onayına sunulan plan belgesi */
export async function planBelgesiIndir(plan: PlanDetayi) {
    const farklar = plan.versionNo > 1 ? planFarklari(await planApi.karsilastir(plan.id)) : [];
    const toplamGun = plan.satirlar.reduce((t, s) => t + s.plannedDays, 0);
    const onayli = plan.status === PLAN.ONAYLANDI || plan.status === PLAN.KALKTI;
    const { pdfBelgesi } = await import('./pdf-belgesi');
    const b = await pdfBelgesi({
        ad: plan.title,
        kapak: {
            baslik: plan.title,
            altBaslik: plan.versionNo > 1 ? `Sürüm ${plan.versionNo}` : undefined,
            bilgiler: [
                ['Durum', plan.status],
                ['Hazırlayan', plan.hazirlayan ?? '-'],
                ['Denetim Sayısı', String(plan.satirlar.length)],
                ['Planlanan Süre', `${toplamGun.toLocaleString('tr-TR')} iş günü`],
                ...(onayli ? [['Yönetim Kurulu Kararı', `${formatDate(plan.decisionDate)} / ${plan.decisionNo ?? '-'}`] as [string, string]] : []),
            ],
        },
    });

    if (plan.description) { b.baslik('Açıklama'); b.paragraf(plan.description); }
    if (plan.revisionReason) { b.baslik('Revizyon Gerekçesi'); b.paragraf(plan.revisionReason); }

    if (farklar.length) {
        b.baslik('Önceki Sürüme Göre Değişiklikler');
        b.tablo({
            kolonlar: ['Değişiklik', 'Denetim', 'Ayrıntı'],
            satirlar: farklar.map(f => [f.tur, f.satir.title, f.ayrinti.join('\n') || `${satirDonemi(plan.kind, f.satir)}, ${f.satir.plannedDays} iş günü`]),
        });
    }

    b.baslik('Planlanan Denetimler');
    b.tablo({
        kolonlar: ['No', 'Denetim', 'Birim', 'Tür', 'Risk', 'Dönem', 'Gün'],
        satirlar: plan.satirlar.map((s, i) => [i + 1, s.title, s.unitName, s.auditType, s.riskLevel, satirDonemi(plan.kind, s), s.plannedDays || '-']),
        bos: 'Planda denetim yok.',
    });

    const gerekceli = plan.satirlar.filter(s => s.rationale);
    if (gerekceli.length) {
        b.baslik('Plana Alma Gerekçeleri');
        b.tablo({ kolonlar: ['Denetim', 'Gerekçe'], satirlar: gerekceli.map(s => [s.title, s.rationale]) });
    }

    if (plan.kapasite && !onayli) {
        b.baslik('Denetim Kaynağı');
        b.tablo({
            kolonlar: ['Denetçi', 'Kullanılabilir İş Günü', 'Planlanan İş Günü', 'Kalan'],
            satirlar: [[plan.kapasite.kisi, plan.kapasite.gun, toplamGun, plan.kapasite.gun - toplamGun].map(n => n.toLocaleString('tr-TR'))],
        });
    }

    if (!onayli) {
        b.baslik('Onay');
        b.tablo({ kolonlar: ['Adı Soyadı', 'Ünvanı', 'Tarih', 'İmza'], satirlar: Array.from({ length: 3 }, () => ['', '', '', '']), satirYuksekligi: 34 });
    }
    b.kaydet(`${plan.title}${plan.versionNo > 1 ? ` Sürüm ${plan.versionNo}` : ''}`);
}
