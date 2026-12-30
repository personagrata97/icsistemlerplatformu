import { BadRequestException } from '@nestjs/common';
import * as path from 'path';
import { birlestir, getActiveGovernanceConfig, type RuleDiffProposal } from './governance-config.types';
import { parametreFarki } from './parametre-farki';

const AYLAR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const AY = `(${AYLAR.join('|')})`;

/** Yüklenen prosedürün metni; belge sunucunun dışına çıkmaz. */
export async function belgeMetni(icerik: Buffer, ad: string): Promise<string> {
    switch (path.extname(ad).toLowerCase()) {
        case '.docx': return (await require('mammoth').extractRawText({ buffer: icerik }))?.value ?? '';
        case '.pdf': return (await new (require('pdf-parse').PDFParse)({ data: icerik }).getText())?.text ?? '';
        case '.txt': return icerik.toString('utf8');
        default: throw new BadRequestException('Word, PDF ya da metin dosyası yükleyin.');
    }
}

const ayOlarak = (n: number, birim: string) => Math.min(120, birim === 'yıl' ? n * 12 : n);

/** Prosedür cümlesindeki sayıyı okuyan kurallar. Kural cümlesinde aranan sayı `sinir` dışındaysa öneri yapılmaz. */
const KURALLAR: { desen: RegExp; sinir: [number, number]; degisiklik: (sayi: number, birim: string) => any }[] = [
    { desen: /(?:görev yaptığı|görevlendirildiği|çalıştığı) birim[^.\n]{0,80}?(\d+)\s*(yıl|ay)/, sinir: [1, 120], degisiklik: (n, birim) => ({ workflow: { coolingOffAssignmentMonths: ayOlarak(n, birim) } }) },
    { desen: /danışmanlık[^.\n]{0,80}?(\d+)\s*(yıl|ay)/, sinir: [1, 120], degisiklik: (n, birim) => ({ workflow: { coolingOffConsultingMonths: ayOlarak(n, birim) } }) },
    { desen: /(?:dış kalite|bağımsız dış değerlendirme)[^.\n]{0,80}?(\d+)\s*yıl/, sinir: [1, 10], degisiklik: n => ({ samplingAndRisk: { externalQualityReviewYears: n } }) },
    { desen: /(?:iç kalite|periyodik iç değerlendirme)[^.\n]{0,80}?(\d+)\s*yıl/, sinir: [1, 10], degisiklik: n => ({ samplingAndRisk: { internalQualityReviewYears: n } }) },
    { desen: /(?:aksiyon plan[ıi]|mutabakat yanıt)[^.\n]{0,80}?(\d+)\s*(?:iş )?gün/, sinir: [1, 60], degisiklik: n => ({ findingPolicy: { unitResponseDeadlineDays: n } }) },
    { desen: /(?:sürekli|mesleki) eğitim[^.\n]{0,80}?(\d+)\s*saat/, sinir: [1, 500], degisiklik: n => ({ samplingAndRisk: { annualCpeTargetHours: n } }) },
    { desen: /şube denetim[^.\n]{0,80}?(?:azami|en fazla)\s*(\d+)\s*gün/, sinir: [1, 1095], degisiklik: n => ({ findingPolicy: { branchMaxDays: n } }) },
];

/** Prosedürde yazan süreleri yürürlükteki parametrelerle karşılaştırır; farklı olanları önerir. Hiçbirini kendiliğinden uygulamaz. */
export function prosedurdekiKurallar(metin: string): RuleDiffProposal[] {
    const ozgun = (metin ?? '').replace(/\s+/g, ' '), kucuk = ozgun.toLocaleLowerCase('tr-TR'), yururlukte = getActiveGovernanceConfig();
    const bulunan: { degisiklik: any; cumle: string }[] = [];
    const ekle = (e: RegExpMatchArray, degisiklik: any) => bulunan.push({ degisiklik, cumle: ozgun.slice(e.index!, e.index! + e[0].length).trim() });

    for (const k of KURALLAR) {
        const e = kucuk.match(k.desen), sayi = Number(e?.[1]);
        if (e && sayi >= k.sinir[0] && sayi <= k.sinir[1]) ekle(e, k.degisiklik(sayi, e[2]));
    }
    const donem = kucuk.match(new RegExp(`(\\d{1,2}) ${AY}\\s*(?:-|–|—|ile|ila)\\s*(\\d{1,2}) ${AY}`));
    if (donem) ekle(donem, { findingPolicy: { yearEndBlackoutStartDay: Number(donem[1]), yearEndBlackoutStartMonth: AYLAR.indexOf(donem[2]) + 1, yearEndBlackoutEndDay: Number(donem[3]), yearEndBlackoutEndMonth: AYLAR.indexOf(donem[4]) + 1 } });

    return bulunan.flatMap(({ degisiklik, cumle }) => {
        const farklar = parametreFarki(yururlukte, birlestir(yururlukte, degisiklik));
        return farklar.length ? [{
            path: farklar.map(f => f.yol).join(' '), label: farklar.map(f => f.ad).join(', '), currentValue: farklar.map(f => f.eski).join(', '),
            proposedValue: farklar.map(f => f.yeni).join(', '), evidenceSnippet: cumle, degisiklik,
        }] : [];
    });
}
