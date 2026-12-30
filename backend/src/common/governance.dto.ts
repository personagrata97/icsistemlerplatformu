import { EvetHayir, Kimlik, Kismi, Liste, Metin, Metinler, Nesne, Sayi, SayiListesi, SayiTablosu, Secenek } from './alanlar';
import { YAZI_TIPLERI, type YaziTipi } from './belge/yazi-tipleri';
import type { GecikmeKademesi, GovernanceConfig, GovernanceEvrenRiskiConfig } from './governance-config.types';

export class OrnekBelgeDto {
    @Secenek('Yazı tipi', Object.keys(YAZI_TIPLERI), { zorunlu: true }) fontFamily: YaziTipi;
    @Sayi('Metin boyutu', { zorunlu: true, tam: true, enAz: 8, enCok: 14 }) bodyFontSizePt: number;
    @Secenek('Paragraf hizası', ['justify', 'left'], { zorunlu: true }) textAlign: 'justify' | 'left';
}

class KurumDto extends OrnekBelgeDto {
    @Metin('Kurum ünvanı', { zorunlu: true, enFazla: 150 }) companyFullName: string;
    @Metin('Teftiş biriminin adı', { zorunlu: true, enFazla: 150 }) departmentName: string;
    @Metin('Teftiş birimi yöneticisinin ünvanı', { zorunlu: true, enFazla: 150 }) headTitle: string;
    @Metin('Gizlilik ibaresi', { zorunlu: true, enFazla: 150 }) confidentiality: string;
    @Metin('Logo', { enFazla: 60 }) logoFile: string;
    @Metin('Simge', { enFazla: 60 }) iconFile: string;
    @Metin('Kurum rengi', { zorunlu: true, enFazla: 7 }) primaryColor: string;
    @Metinler('E-posta uzantıları', { enCok: 10, enFazla: 100 }) emailDomains: string[];
    @Metinler('Ortak klasörler', { enCok: 20, enFazla: 300 }) sharedFolders: string[];
    @EvetHayir('Kutlamalar', { zorunlu: true }) celebrationsEnabled: boolean;
}

class DenetimKurallariDto {
    @Sayi('Eski birimini denetleme yasağı', { zorunlu: true, tam: true, enAz: 0, enCok: 120 }) coolingOffAssignmentMonths: number;
    @Sayi('Danışmanlık verilen birimi denetleme yasağı', { zorunlu: true, tam: true, enAz: 0, enCok: 120 }) coolingOffConsultingMonths: number;
    @EvetHayir('Yıllık bağımsızlık beyanı', { zorunlu: true }) requireIndependenceDeclaration: boolean;
    @EvetHayir('Denetim öncesi bağımsızlık beyanı', { zorunlu: true }) requireAuditDeclaration: boolean;
    @EvetHayir('Beyan onayı', { zorunlu: true }) requireApprovalForCleanDeclaration: boolean;
    @Metin('Yıllık beyan metni', { zorunlu: true, enAz: 50, enFazla: 3000 }) yillikBeyanMetni: string;
    @Metin('Denetim öncesi beyan metni', { zorunlu: true, enAz: 50, enFazla: 3000 }) denetimBeyanMetni: string;
    @EvetHayir('Denetim programı onayı', { zorunlu: true }) requireApprovedProgramForFieldwork: boolean;
    @EvetHayir('Çalışma kâğıdı onayı', { zorunlu: true }) requireWorkpaperSupervisorSignOff: boolean;
    @EvetHayir('Tebliğ onayı', { zorunlu: true }) requireManagerApprovalForNotification: boolean;
    @EvetHayir('İade gerekçesi', { zorunlu: true }) requireJustificationOnStatusReturn: boolean;
    @EvetHayir('Kapanış koşulu', { zorunlu: true }) closingRequiresAllFindingsApproved: boolean;
    @EvetHayir('Yönetici imzası', { zorunlu: true }) managerSignsAuditReport: boolean;
    @Secenek('İmza yöntemi', ['SISTEM', 'DISARIDA'], { zorunlu: true }) signatureMethod: 'SISTEM' | 'DISARIDA';
    @Secenek('Kapatma yetkisi', ['AUDIT_SUPERVISOR', 'AUDIT_MANAGER'], { zorunlu: true }) criticalHighCloseMinRole: 'AUDIT_SUPERVISOR' | 'AUDIT_MANAGER';
}

class GecikmeKademesiDto implements GecikmeKademesi {
    @Sayi('Gecikme günü', { zorunlu: true, tam: true, enAz: 1, enCok: 365 }) gun: number;
    @Secenek('Bildirilecek yer', ['TEFTIS', 'UST_BIRIM', 'BIRIM'], { zorunlu: true }) alici: GecikmeKademesi['alici'];
    @Kimlik('Birim') birimId?: string | null;
    @Metin('Birim adı') birimAdi?: string | null;
}

class BulguSureleriDto {
    @Metinler('Çözüm kategorileri', { zorunlu: true, enCok: 15, enFazla: 120 }) solutionCategories: string[];
    @SayiTablosu('Bulgu süreleri', { enCok: 1095, derinlik: 2 }) maxDaysMatrix: Record<string, Record<string, number>>;
    @Sayi('Şube bulgularında en uzun süre', { zorunlu: true, tam: true, enAz: 1, enCok: 1095 }) branchMaxDays: number;
    @Sayi('Sürelerin üzerine kabul edilen pay', { zorunlu: true, tam: true, enCok: 30 }) toleranceDays: number;
    @EvetHayir('Yıl sonu dönemi', { zorunlu: true }) yearEndBlackoutEnabled: boolean;
    @Sayi('Yıl sonu döneminin başladığı ay', { zorunlu: true, tam: true, enAz: 1, enCok: 12 }) yearEndBlackoutStartMonth: number;
    @Sayi('Yıl sonu döneminin başladığı gün', { zorunlu: true, tam: true, enAz: 1, enCok: 31 }) yearEndBlackoutStartDay: number;
    @Sayi('Yıl sonu döneminin bittiği ay', { zorunlu: true, tam: true, enAz: 1, enCok: 12 }) yearEndBlackoutEndMonth: number;
    @Sayi('Yıl sonu döneminin bittiği gün', { zorunlu: true, tam: true, enAz: 1, enCok: 31 }) yearEndBlackoutEndDay: number;
    @Sayi('Birimin yanıt süresi', { zorunlu: true, tam: true, enAz: 1, enCok: 60 }) unitResponseDeadlineDays: number;
    @SayiListesi('Terminden önce hatırlatma günleri', { enCok: 60, enFazla: 5 }) reminderDaysBefore: number[];
    @SayiListesi('Hatırlatma günleri', { enCok: 365, enFazla: 10 }) overdueReminderDays: number[];
    @Liste('Gecikme bildirimleri', () => GecikmeKademesiDto, { zorunlu: true, enCok: 5 }) escalations: GecikmeKademesi[];
    @Sayi('Süre uzatma sayısı', { zorunlu: true, tam: true, enCok: 10 }) maxExtensions: number;
    @SayiTablosu('Süre uzatma günleri', { enAz: 1, enCok: 1095 }) extensionDays: Record<string, number>;
    @EvetHayir('Uzatma onayı', { zorunlu: true }) secondExtensionNeedsApproval: boolean;
}

class SiklikDto {
    @SayiTablosu('Denetim aralığı', { enAz: 1, enCok: 20, derinlik: 2 }) auditFrequencyYears: GovernanceConfig['samplingAndRisk']['auditFrequencyYears'];
    @SayiTablosu('Örneklem sayısı', { enAz: 1, enCok: 1000 }) minSampleSizes: Record<string, number>;
    @Sayi('İç kalite değerlendirmesinin aralığı', { zorunlu: true, tam: true, enAz: 1, enCok: 10 }) internalQualityReviewYears: number;
    @Sayi('Dış kalite değerlendirmesinin aralığı', { zorunlu: true, tam: true, enAz: 1, enCok: 10 }) externalQualityReviewYears: number;
    @Sayi('Yıllık eğitim hedefi', { zorunlu: true, tam: true, enCok: 500 }) annualCpeTargetHours: number;
}

class EvrenRiskiDto {
    @SayiTablosu('Etken ağırlıkları', { enCok: 10 }) agirliklar: GovernanceEvrenRiskiConfig['agirliklar'];
    @SayiTablosu('Çalışan sayısı sınırları', { enAz: 1, enCok: 100000 }) calisanEsikleri: GovernanceEvrenRiskiConfig['calisanEsikleri'];
    @Sayi('Değişimin artırdığı oran', { zorunlu: true, tam: true, enCok: 100 }) degisimArtisi: number;
    @SayiTablosu('Kalan risk oranı', { enCok: 100 }) kalanRiskOrani: GovernanceEvrenRiskiConfig['kalanRiskOrani'];
    @SayiTablosu('Açık bulgu puanı', { enCok: 100 }) acikBulguPuani: GovernanceEvrenRiskiConfig['acikBulguPuani'];
    @Sayi('Açık bulgularda en çok puan', { zorunlu: true, tam: true, enCok: 100 }) acikBulguTavani: number;
    @SayiTablosu('Kapanan bulgu puanı', { enCok: 100 }) kapananBulguPuani: GovernanceEvrenRiskiConfig['kapananBulguPuani'];
    @Sayi('Kapanan bulgularda en çok puan', { zorunlu: true, tam: true, enCok: 100 }) kapananBulguTavani: number;
    @Sayi('Kapanan bulguların etkisi', { zorunlu: true, tam: true, enAz: 1, enCok: 10 }) kapananBulguYili: number;
    @Sayi('Etkin olmayan kontrolün puanı', { zorunlu: true, tam: true, enCok: 100 }) kontrolPuani: number;
    @Sayi('Etkin olmayan kontrollerde en çok puan', { zorunlu: true, tam: true, enCok: 100 }) kontrolTavani: number;
    @Sayi('Risk uyarısının puanı', { zorunlu: true, tam: true, enCok: 100 }) uyariPuani: number;
    @Sayi('Risk uyarılarında en çok puan', { zorunlu: true, tam: true, enCok: 100 }) uyariTavani: number;
    @SayiTablosu('Risk seviyesi sınırları', { enAz: 1, enCok: 100 }) seviyeEsikleri: GovernanceEvrenRiskiConfig['seviyeEsikleri'];
    @Sayi('Risk değerlendirmesinin aralığı', { zorunlu: true, tam: true, enAz: 1, enCok: 60 }) degerlendirmeAyi: number;
}

/** Yalnızca değişen alanlar gönderilir. */
class ParametreDegisikligiDto {
    @Nesne('Kurum bilgileri', () => Kismi(KurumDto)) identity?: Partial<KurumDto>;
    @Nesne('Denetim kuralları', () => Kismi(DenetimKurallariDto)) workflow?: Partial<DenetimKurallariDto>;
    @Nesne('Bulgu süreleri', () => Kismi(BulguSureleriDto)) findingPolicy?: Partial<BulguSureleriDto>;
    @Nesne('Sıklık ve kalite', () => Kismi(SiklikDto)) samplingAndRisk?: Partial<SiklikDto>;
    @Nesne('Risk değerlendirmesi', () => Kismi(EvrenRiskiDto)) evrenRiski?: Partial<EvrenRiskiDto>;
}
export class ParametreOnizlemeDto {
    @Nesne('Değişiklik', () => ParametreDegisikligiDto, { zorunlu: true }) config: ParametreDegisikligiDto;
}
export class ParametreKaydiDto extends ParametreOnizlemeDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 5, enFazla: 1000 }) gerekce: string;
    @Kimlik('Kaynak belge') sourceDocumentId?: string;
}
export class ParametreGerekcesiDto {
    @Metin('Gerekçe', { zorunlu: true, enAz: 5, enFazla: 1000 }) gerekce: string;
}
