import type { GecikmeKademesi, GovernanceConfig } from './governance-config.types';

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const gun = (v: any) => `${v} gün`, yil = (v: any) => `${v} yıl`, ay = (v: any) => AYLAR[v - 1] ?? String(v);
const yasak = (v: any) => (v ? `${v} ay` : 'Yasak yok');
const yuzde = (v: any) => `%${v}`, puan = (v: any) => `${v} puan`;
const secim = (s: Record<string, string>) => (v: any) => s[v] ?? String(v);

const GECIKME_ALICISI: Record<string, string> = { TEFTIS: 'Teftiş Kurulu', UST_BIRIM: 'bağlı olduğu birim' };

/** Parametrelerin ekranda ve değişiklik listesinde yazan adları. `*` kendi yerine geçen adı alır. */
const PARAMETRELER: Record<string, [ad: string, yaz?: (v: any) => string]> = {
    'identity.companyFullName': ['Kurum ünvanı'],
    'identity.departmentName': ['Teftiş biriminin adı'],
    'identity.headTitle': ['Teftiş birimi yöneticisinin ünvanı'],
    'identity.confidentiality': ['Gizlilik ibaresi'],
    'identity.fontFamily': ['Belge yazı tipi'],
    'identity.bodyFontSizePt': ['Metin boyutu', v => `${v} punto`],
    'identity.textAlign': ['Paragraf hizası', secim({ justify: 'İki yana yaslı', left: 'Sola yaslı' })],
    'identity.logoFile': ['Kurum logosu', v => (v ? 'Yüklenen logo' : 'Kurulumdaki logo')],
    'identity.iconFile': ['Sekme simgesi', v => (v ? 'Yüklenen simge' : 'Otomatik')],
    'identity.primaryColor': ['Kurum rengi'],
    'identity.emailDomains': ['Kurumun e-posta uzantıları'],
    'identity.sharedFolders': ['Ortak klasör adresleri'],
    'identity.celebrationsEnabled': ['Doğum günü, kıdem yılı ve terfi kutlaması'],
    'workflow.coolingOffAssignmentMonths': ['Eski birimini denetleme yasağı', yasak],
    'workflow.coolingOffConsultingMonths': ['Danışmanlık verilen birimi denetleme yasağı', yasak],
    'workflow.requireIndependenceDeclaration': ['Yıllık bağımsızlık beyanı'],
    'workflow.requireAuditDeclaration': ['Denetim öncesi bağımsızlık beyanı'],
    'workflow.requireApprovalForCleanDeclaration': ['Çatışma bildirilmeyen beyanın yönetici onayı'],
    'workflow.yillikBeyanMetni': ['Yıllık beyan metni'],
    'workflow.denetimBeyanMetni': ['Denetim öncesi beyan metni'],
    'workflow.requireApprovedProgramForFieldwork': ['Saha çalışmasından önce onaylı denetim programı'],
    'workflow.requireWorkpaperSupervisorSignOff': ['Çalışma kâğıtlarında gözetim onayı'],
    'workflow.requireManagerApprovalForNotification': ['Tebliğden önce müdür onayı'],
    'workflow.requireJustificationOnStatusReturn': ['İadede gerekçe'],
    'workflow.closingRequiresAllFindingsApproved': ['Kapanıştan önce bütün bulguların onayı'],
    'workflow.managerSignsAuditReport': ['Denetim raporunda birim yöneticisinin imzası'],
    'workflow.signatureMethod': ['Raporların imzalanması', secim({ SISTEM: 'Sistemde, şifreyle', DISARIDA: 'Sistem dışında' })],
    'workflow.criticalHighCloseMinRole': ['Kritik ve yüksek bulguyu kapatabilen', secim({ AUDIT_SUPERVISOR: 'Gözetim sorumlusu ve müdür', AUDIT_MANAGER: 'Yalnızca müdür' })],
    'findingPolicy.solutionCategories': ['Çözüm kategorileri'],
    'findingPolicy.maxDaysMatrix.*.*': ['* riskli bulgunun süresi, *', gun],
    'findingPolicy.branchMaxDays': ['Şube bulgularında en uzun süre', gun],
    'findingPolicy.toleranceDays': ['Sürelerin üzerine kabul edilen pay', gun],
    'findingPolicy.yearEndBlackoutEnabled': ['Yıl sonu döneminde termin verilmemesi'],
    'findingPolicy.yearEndBlackoutStartMonth': ['Yıl sonu döneminin başladığı ay', ay],
    'findingPolicy.yearEndBlackoutStartDay': ['Yıl sonu döneminin başladığı gün'],
    'findingPolicy.yearEndBlackoutEndMonth': ['Yıl sonu döneminin bittiği ay', ay],
    'findingPolicy.yearEndBlackoutEndDay': ['Yıl sonu döneminin bittiği gün'],
    'findingPolicy.unitResponseDeadlineDays': ['Birimin yanıt süresi', v => `${v} iş günü`],
    'findingPolicy.reminderDaysBefore': ['Termine kala hatırlatma günleri'],
    'findingPolicy.overdueReminderDays': ['Termin geçtikten sonra hatırlatma günleri'],
    'findingPolicy.escalations': ['Gecikmenin üst kademelere bildirilmesi', (v: GecikmeKademesi[]) => v.map(k => `${k.gun}. gün ${GECIKME_ALICISI[k.alici] ?? k.birimAdi}`).join(', ') || 'Bildirilmez'],
    'findingPolicy.maxExtensions': ['Bir bulguda en fazla süre uzatma'],
    'findingPolicy.extensionDays.*': ['* riskli bulguda ilk uzatma süresi', gun],
    'findingPolicy.secondExtensionNeedsApproval': ['Sonraki uzatmalarda üst yönetici onayı'],
    'samplingAndRisk.auditFrequencyYears.*.branch': ['* riskli şubelerin denetim aralığı', yil],
    'samplingAndRisk.auditFrequencyYears.*.hq': ['* riskli birimlerin denetim aralığı', yil],
    'samplingAndRisk.minSampleSizes.*': ['* kontrolde en az örneklem'],
    'samplingAndRisk.internalQualityReviewYears': ['İç kalite değerlendirmesinin aralığı', yil],
    'samplingAndRisk.externalQualityReviewYears': ['Dış kalite değerlendirmesinin aralığı', yil],
    'samplingAndRisk.annualCpeTargetHours': ['Kişi başı yıllık eğitim hedefi', v => `${v} saat`],
    'evrenRiski.agirliklar.maliEtki': ['Mali etkinin ağırlığı'],
    'evrenRiski.agirliklar.suistimal': ['Suistimale açıklığın ağırlığı'],
    'evrenRiski.agirliklar.islemHacmi': ['İşlem hacminin ağırlığı'],
    'evrenRiski.agirliklar.karmasiklik': ['İşin zorluğunun ağırlığı'],
    'evrenRiski.agirliklar.kritiklik': ['İş durursa etkisinin ağırlığı'],
    'evrenRiski.agirliklar.calisan': ['Çalışan sayısının ağırlığı'],
    'evrenRiski.calisanEsikleri.orta': ['Orta sayılan çalışan sayısı'],
    'evrenRiski.calisanEsikleri.yuksek': ['Yüksek sayılan çalışan sayısı'],
    'evrenRiski.degisimArtisi': ['Son bir yıldaki değişimin artırdığı oran', yuzde],
    'evrenRiski.kalanRiskOrani.*': ['Kontrol etkinliği * iken kalan risk', yuzde],
    'evrenRiski.acikBulguPuani.*': ['* riskli açık bulgu', puan],
    'evrenRiski.acikBulguTavani': ['Açık bulgulardan en çok', puan],
    'evrenRiski.kapananBulguPuani.*': ['* riskli kapanan bulgu', puan],
    'evrenRiski.kapananBulguTavani': ['Kapanan bulgulardan en çok', puan],
    'evrenRiski.kapananBulguYili': ['Kapanan bulguların puana girdiği süre', yil],
    'evrenRiski.kontrolPuani': ['Etkin olmayan kontrol', puan],
    'evrenRiski.kontrolTavani': ['Etkin olmayan kontrollerden en çok', puan],
    'evrenRiski.uyariPuani': ['Açık risk uyarısı', puan],
    'evrenRiski.uyariTavani': ['Risk uyarılarından en çok', puan],
    'evrenRiski.seviyeEsikleri.*': ['* seviyesinin başladığı puan'],
    'evrenRiski.degerlendirmeAyi': ['Risk değerlendirmesinin aralığı', (v: any) => `${v} ay`],
};
/** Çözüm kategorisi adında nokta geçebildiği için yollar bu işaretle ayrılır. */
const AYRAC = '§';
const DESENLER = Object.entries(PARAMETRELER).map(([d, tanim]) => [new RegExp(`^${d.split('.').map(p => (p === '*' ? '(.+)' : p)).join(AYRAC)}$`), tanim] as const);

const parametreAdi = (yol: string): string | null => {
    const [desen, tanim] = DESENLER.find(([d]) => d.test(yol)) ?? [];
    return desen ? yol.match(desen)!.slice(1).reduce((ad, yerine) => ad.replace('*', yerine), tanim![0]) : null;
};
const degerYaz = (yol: string, v: any): string => {
    const yaz = DESENLER.find(([d]) => d.test(yol))?.[1][1];
    if (v === undefined || v === null || (v === '' && !yaz)) return '-';
    if (typeof v === 'boolean') return v ? 'Açık' : 'Kapalı';
    if (Array.isArray(v) && !yaz) return v.join(', ') || '-';
    return yaz?.(v) ?? String(v);
};

const yapraklar = (v: any, yol = ''): [string, any][] =>
    (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).flatMap(([k, a]) => yapraklar(a, yol ? `${yol}${AYRAC}${k}` : k)) : [[yol, v]]);

/** Kurumun geneline ait değerler; bunları sistem yöneticisi değiştirir. Kalan her şey Teftiş Kurulu'nun kurallarıdır. */
export type Kapsam = 'KURUM' | 'DENETIM';
const TEFTIS_KIMLIGI = ['departmentName', 'headTitle'] as const;
export const kapsami = (yol: string): Kapsam => {
    const [bolum, alan] = yol.split(AYRAC);
    return (bolum === 'identity' && !(TEFTIS_KIMLIGI as readonly string[]).includes(alan)) || alan === 'signatureMethod' ? 'KURUM' : 'DENETIM';
};
export function kapsamDegerleri({ identity, workflow, findingPolicy, samplingAndRisk, evrenRiski }: GovernanceConfig, kapsam: Kapsam) {
    const { departmentName, headTitle, ...kurum } = identity, { signatureMethod, ...akis } = workflow;
    return kapsam === 'KURUM' ? { identity: kurum, workflow: { signatureMethod } } : { identity: { departmentName, headTitle }, workflow: akis, findingPolicy, samplingAndRisk, evrenRiski };
}

export interface ParametreFarki { yol: string; ad: string; eski: string; yeni: string }

export function parametreFarki(eski: GovernanceConfig, yeni: GovernanceConfig): ParametreFarki[] {
    const [a, b] = [new Map(yapraklar(eski)), new Map(yapraklar(yeni))];
    return [...new Set([...a.keys(), ...b.keys()])]
        .filter(y => parametreAdi(y) && JSON.stringify(a.get(y)) !== JSON.stringify(b.get(y)))
        .map(yol => {
            const [eskisi, yenisi] = [degerYaz(yol, a.get(yol)), degerYaz(yol, b.get(yol))];
            // Yüklenen görselin yerine yenisi gelince iki değer de aynı yazılır.
            return { yol, ad: parametreAdi(yol)!, eski: eskisi === yenisi ? 'Önceki görsel' : eskisi, yeni: eskisi === yenisi ? 'Yeni görsel' : yenisi };
        });
}
