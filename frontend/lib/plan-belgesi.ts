import jsPDF from 'jspdf';
import { PLAN, PLAN_TURU, planApi, planFarklari, type PlanDetayi, type PlanSatiri } from './denetim-plani';
import { formatDate } from './format-utils';
import { applyPdfTemplate, drawPdfCoverPage, pdfAkisi, registerCorporateArialFont, sanitizePdfText } from './pdf-theme';

/** Satırın dönemi: yıllık planda tarih aralığı, çok yıllık planda yıl */
export const satirDonemi = (kind: string, s: Pick<PlanSatiri, 'year' | 'startDate' | 'endDate'>) =>
    kind === PLAN_TURU.COK_YILLIK ? String(s.year) : s.startDate && s.endDate ? `${formatDate(s.startDate)} - ${formatDate(s.endDate)}` : '-';

/** Yönetim Kurulu onayına sunulan plan belgesi */
export async function planBelgesiIndir(plan: PlanDetayi) {
    const farklar = plan.versionNo > 1 ? planFarklari(await planApi.karsilastir(plan.id)) : [];
    const doc = new jsPDF('p', 'pt', 'a4');
    const font = await registerCorporateArialFont(doc);
    const toplamGun = plan.satirlar.reduce((t, s) => t + s.plannedDays, 0);
    const onayli = plan.status === PLAN.ONAYLANDI || plan.status === PLAN.KALKTI;

    drawPdfCoverPage(doc, {
        reportTitle: plan.title,
        subtitle: plan.versionNo > 1 ? `Sürüm ${plan.versionNo}` : undefined,
        metaItems: [
            ['Durum', plan.status],
            ['Hazırlayan', plan.hazirlayan ?? '-'],
            ['Denetim Sayısı', String(plan.satirlar.length)],
            ['Planlanan Süre', `${toplamGun.toLocaleString('tr-TR')} iş günü`],
            ...(onayli ? [['Yönetim Kurulu Kararı', `${formatDate(plan.decisionDate)} / ${plan.decisionNo ?? '-'}`] as [string, string]] : []),
        ],
    });

    doc.addPage();
    const { baslik, paragraf, tablo } = pdfAkisi(doc, font);

    if (plan.description) { baslik('Açıklama'); paragraf(plan.description); }
    if (plan.revisionReason) { baslik('Revizyon Gerekçesi'); paragraf(plan.revisionReason); }

    if (farklar.length) {
        baslik('Önceki Sürüme Göre Değişiklikler');
        tablo({
            head: [['Değişiklik', 'Denetim', 'Ayrıntı']],
            body: farklar.map(f => [f.tur, f.satir.title, f.ayrinti.join('\n') || `${satirDonemi(plan.kind, f.satir)}, ${f.satir.plannedDays} iş günü`]),
            columnStyles: { 0: { cellWidth: 70 }, 2: { cellWidth: 200 } },
        });
    }

    baslik('Planlanan Denetimler');
    tablo({
        head: [['No', 'Denetim', 'Birim', 'Tür', 'Risk', 'Dönem', 'Gün']],
        body: plan.satirlar.map((s, i) => [String(i + 1), s.title, s.unitName, s.auditType, s.riskLevel ?? '-', satirDonemi(plan.kind, s), String(s.plannedDays || '-')]),
        columnStyles: { 0: { cellWidth: 26 }, 3: { cellWidth: 74 }, 4: { cellWidth: 46 }, 5: { cellWidth: 74 }, 6: { cellWidth: 34, halign: 'right' } },
    });

    const gerekceli = plan.satirlar.filter(s => s.rationale);
    if (gerekceli.length) {
        baslik('Plana Alma Gerekçeleri');
        tablo({ head: [['Denetim', 'Gerekçe']], body: gerekceli.map(s => [s.title, s.rationale!]), columnStyles: { 0: { cellWidth: 200 } } });
    }

    if (plan.kapasite && !onayli) {
        baslik('Denetim Kaynağı');
        tablo({
            head: [['Denetçi', 'Kullanılabilir İş Günü', 'Planlanan İş Günü', 'Kalan']],
            body: [[plan.kapasite.kisi, plan.kapasite.gun, toplamGun, plan.kapasite.gun - toplamGun].map(n => n.toLocaleString('tr-TR'))],
        });
    }

    if (!onayli) {
        baslik('Onay');
        tablo({ head: [['Adı Soyadı', 'Ünvanı', 'Tarih', 'İmza']], body: Array.from({ length: 3 }, () => ['', '', '', '']), styles: { minCellHeight: 30 } });
    }

    applyPdfTemplate(doc, sanitizePdfText(plan.title), true);
    doc.save(`${plan.title}${plan.versionNo > 1 ? ` Sürüm ${plan.versionNo}` : ''}.pdf`);
}
