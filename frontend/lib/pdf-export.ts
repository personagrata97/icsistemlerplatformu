import { DENETIM } from './denetim-durumu';
import { formatDate } from './format-utils';

/** Denetim sayfasından indirilen belge, denetimin aşamasına göre değişir. */
export const denetimBelgesiAdi = (durum: string): string => {
    if (durum === DENETIM.TASLAK || durum === DENETIM.PLANLANDI) return 'Denetim Bildirimi';
    return durum === DENETIM.SAHADA || durum === DENETIM.INCELEMEDE ? 'Denetim Çalışma Planı' : 'Denetim Raporu';
};

const bulguSatirlari = (bulgular: any[]) => ({
    kolonlar: ['Bulgu No', 'Bulgu', 'Risk Düzeyi', 'Durum', 'Termin'],
    satirlar: bulgular.map(f => [f.findingCode || f.code, f.title, f.riskLevel || f.risk, f.status, formatDate(f.dueDate)]),
    bos: 'Bu denetimde bulgu yok.',
});

export async function exportAuditToPdf(denetim: any, bulgular: any[]) {
    const ad = denetimBelgesiAdi(denetim.status);
    const { pdfBelgesi } = await import('./pdf-belgesi');
    const b = await pdfBelgesi({
        ad,
        kapak: {
            baslik: ad, altBaslik: denetim.title, no: denetim.auditCode,
            bilgiler: [['Denetim No', denetim.auditCode || '-'], ['Birim', denetim.department || denetim.unit?.name || '-'], ['Durum', denetim.status || '-'], ['Belge Tarihi', formatDate(new Date())]],
        },
    });
    b.baslik('Amaç ve Kapsam');
    b.bilgi([['Amaç', denetim.objective], ['Kapsam', denetim.scope], ['Yöntem', denetim.methodology], ['Dayanak', denetim.criteria]]);
    b.baslik('Bulgular');
    b.tablo(bulguSatirlari(bulgular ?? []));
    b.kaydet(`${denetim.auditCode || 'Denetim'} - ${ad}`);
}

/** Denetlenen birimin indirdiği özet; birime iletilmiş bulguları içerir. */
export async function denetimOzetiPdf(denetim: any, no: string, bulgular: any[], birim?: string) {
    const { pdfBelgesi } = await import('./pdf-belgesi');
    const b = await pdfBelgesi({ ad: 'Denetim Özeti' });
    b.baslik('Denetim');
    b.bilgi([['Denetim No', no], ['Denetim', denetim.title], ['Birim', denetim.department || birim], ['İncelenen Dönem', denetim.period], ['Durum', denetim.status]]);
    b.baslik('Birime İletilen Bulgular');
    b.tablo({ ...bulguSatirlari(bulgular), bos: 'Birime iletilen bulgu yok.' });
    b.kaydet(`${no} - Denetim Özeti`);
}

export async function mutabakatFormuPdf(bulgu: any, denetim?: any) {
    const no = bulgu.code || bulgu.findingCode || 'Bulgu';
    const ad = 'Bulgu Mutabakat ve Aksiyon Formu';
    const { pdfBelgesi } = await import('./pdf-belgesi');
    const b = await pdfBelgesi({ ad });
    b.baslik('Bulgu');
    b.bilgi([
        ['Bulgu No', no], ['Bulgu', bulgu.title], ['Denetim', denetim && [denetim.auditCode, denetim.title].filter(Boolean).join(' - ')],
        ['Birim', bulgu.department || bulgu.assignedTo], ['Risk Düzeyi', bulgu.risk], ['Durum', bulgu.status], ['Termin', formatDate(bulgu.dueDate)],
    ]);
    b.baslik('Açıklama ve Birim Yanıtı');
    b.bilgi([['Bulgu Açıklaması', bulgu.description], ['Birim Yanıtı', bulgu.departmentResponse || bulgu.actionPlan || 'Birim henüz yanıt vermedi.'], ['Müfettiş Değerlendirmesi', bulgu.rejectionNote]]);
    b.kaydet(`${no} - ${ad}`);
}

/** İç Kontrol ve MASAK Uyum modüllerinin özet raporu */
export async function exportCorporateSummaryReportToPdf(rapor: {
    code: string; title: string; unit?: string; date?: string; status?: string; author?: string; summary?: string;
    moduleName?: string; departmentName?: string; subDepartmentName?: string;
}) {
    const { pdfBelgesi } = await import('./pdf-belgesi');
    const b = await pdfBelgesi({ ad: rapor.moduleName || rapor.title, birim: rapor.departmentName || rapor.unit, altBirim: rapor.subDepartmentName });
    b.baslik('Rapor Bilgileri');
    b.bilgi([['Rapor No', rapor.code], ['Rapor', rapor.title], ['Birim', rapor.unit || rapor.departmentName], ['Hazırlayan', rapor.author], ['Tarih', rapor.date || formatDate(new Date())], ['Durum', rapor.status]]);
    b.baslik('Değerlendirme');
    b.paragraf(rapor.summary || '');
    b.kaydet(rapor.title || rapor.code);
}
