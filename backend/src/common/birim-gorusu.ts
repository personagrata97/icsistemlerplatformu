import { BadRequestException } from '@nestjs/common';

export const GORUS = { KATILIYOR: 'KATILIYOR', KISMEN: 'KISMEN_KATILIYOR', KATILMIYOR: 'KATILMIYOR' } as const;
export type Gorus = (typeof GORUS)[keyof typeof GORUS];
export const GORUS_ADI: Record<string, string> = { KATILIYOR: 'Katılıyor', KISMEN_KATILIYOR: 'Kısmen katılıyor', KATILMIYOR: 'Katılmıyor' };
/** Limit aşımı bir ölçümdür; birime katılıp katılmadığı değil, ölçülen değerin doğru olup olmadığı sorulur. */
export const OLCUM_GORUSU: Record<string, string> = { ...GORUS_ADI, KATILIYOR: 'Ölçülen değer doğru', KATILMIYOR: 'Ölçülen değer hatalı' };

/** Kısmen katılan birimin itiraz edebileceği noktalar */
export const NOKTA_ADI = { TESPIT: 'Tespitin bir bölümü', RISK: 'Risk seviyesi', ONEM: 'Önem derecesi', DAYANAK: 'Dayanak', KOK_NEDEN: 'Kök neden', ONERI: 'Öneri' } as const;
export type Nokta = keyof typeof NOKTA_ADI;
export interface KatilmamaNoktasi { nokta: Nokta; gerekce: string }
export const NOKTA_EN_AZ = 20;

export const bulguGorusu = (b: { isAgreed: boolean | null; disagreementReason: string | null }): Gorus | null =>
    (b.isAgreed === null ? null : !b.isAgreed ? GORUS.KATILMIYOR : b.disagreementReason ? GORUS.KISMEN : GORUS.KATILIYOR);

export const noktalariOku = (kayit: string | null): KatilmamaNoktasi[] => (kayit ? JSON.parse(kayit) : []);

/** Birimin yanıt metni. Kısmen katılan birim katılmadığı her noktayı ayrı ayrı gerekçelendirir, ötekiler açıklama yazar. */
export function yanitMetni(gorus: Gorus, aciklama: string | undefined, noktalar: KatilmamaNoktasi[] | undefined, secilebilir: Nokta[]): { metin: string | null; noktalar: string | null } {
    if (gorus !== GORUS.KISMEN) {
        const metin = aciklama?.trim() || null;
        if (gorus === GORUS.KATILMIYOR && (metin?.length ?? 0) < NOKTA_EN_AZ) throw new BadRequestException(`Katılmama gerekçenizi en az ${NOKTA_EN_AZ} karakterle yazın.`);
        return { metin, noktalar: null };
    }
    if (!noktalar?.length) throw new BadRequestException('Katılmadığınız noktaları seçin.');
    if (new Set(noktalar.map(n => n.nokta)).size !== noktalar.length || noktalar.some(n => !secilebilir.includes(n.nokta))) throw new BadRequestException('Seçtiğiniz nokta bu kayıtta yok. Sayfayı yenileyin.');
    const eksik = noktalar.find(n => n.gerekce.length < NOKTA_EN_AZ);
    if (eksik) throw new BadRequestException(`"${NOKTA_ADI[eksik.nokta]}" için gerekçenizi en az ${NOKTA_EN_AZ} karakterle yazın.`);
    return { metin: noktalar.map(n => `${NOKTA_ADI[n.nokta]}: ${n.gerekce}`).join('\n'), noktalar: JSON.stringify(noktalar) };
}

/** Kısmen katılan birimin itiraz ettiği noktalar yazılı değerlendirilmeden plan kabul edilmez. */
export const KISMI_NOT = { etiket: 'Birimin katılmadığı noktalar hakkında görüşünüz', zorunlu: true, enAz: NOKTA_EN_AZ };
/** Hem ekipte hem birimde görevli olan kişi kendi yanıtını değerlendiremez. */
export const yanitSahibiEngeli = (yanitlayanId: string | null | undefined, kullaniciId?: string) =>
    (yanitlayanId && yanitlayanId === kullaniciId ? 'Birimin yanıtını siz verdiniz. Bu işlemi başka bir yetkili yapabilir.' : null);
