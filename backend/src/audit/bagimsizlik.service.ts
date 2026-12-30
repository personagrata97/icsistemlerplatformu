import { Injectable } from '@nestjs/common';
import { getActiveGovernanceConfig } from '../common/governance-config.types';
import { ORG } from '../common/org-config';
import { ozellikliler } from '../common/listeler/listeler';
import { PrismaService } from '../common/prisma.service';
import { calismaDonemleri, engelleyenDonem, ilgiliBirimler, sade, yilEkle } from './bagimsizlik';
import { BEYAN, KAPATAN_BEYAN, kapaliBirimler } from './beyan';
import { DENETIM } from './denetim-durumu';
import { tarihYaz } from '../common/tarih';

export interface BagimsizlikHedefi { auditId?: string; tur: string; birim: string | null; birimId: string | null; baslangic: Date | null; bitis: Date | null }


/** Kişinin bir denetimde görev almasını engelleyen bağımsızlık nedenleri. Atama, ekip ekranı ve kişi seçimi aynı sonucu kullanır. */
@Injectable()
export class BagimsizlikService {
    constructor(private readonly prisma: PrismaService) { }

    /** Kişi kimliği → görevlendirilememe nedeni. Engeli olmayan kişi listede yer almaz. */
    async engeller(kisiler: string[], h: BagimsizlikHedefi): Promise<Map<string, string>> {
        const nedenler = new Map<string, string>();
        if (!kisiler.length) return nedenler;
        const secilen = { in: kisiler }, bas = h.baslangic ?? new Date(), wf = getActiveGovernanceConfig().workflow, danismanlik = ozellikliler('DENETIM_TURU', 'DANISMANLIK');
        const [beyanlar, kapali, kayitlar, sema, danismanliklar] = await Promise.all([
            h.auditId ? this.prisma.independenceDeclaration.findMany({ where: { userId: secilen, auditId: h.auditId, status: { in: KAPATAN_BEYAN } }, select: { userId: true, status: true } }) : [],
            h.birim ? kapaliBirimler(this.prisma, kisiler) : new Map<string, string[]>(),
            this.prisma.user.findMany({
                where: { id: secilen }, select: {
                    id: true, department: true,
                    promotions: { where: { isDeleted: false }, select: { type: true, department: true, previousDepartment: true, promotionDate: true, endDate: true } },
                    experiences: { where: { isDeleted: false }, select: { companyName: true, department: true, startDate: true, endDate: true } },
                },
            }),
            h.birim ? this.prisma.orgUnit.findMany({ select: { id: true, name: true, parentId: true } }) : [],
            h.birim && !danismanlik.includes(h.tur) ? this.prisma.audit.findMany({
                where: { type: { in: danismanlik }, isDeleted: false, status: { notIn: [DENETIM.IPTAL, DENETIM.TASLAK] }, ...(h.auditId && { id: { not: h.auditId } }), teamMembers: { some: { userId: secilen, aktif: true } } },
                select: { auditCode: true, title: true, department: true, auditableUnitId: true, status: true, plannedEndDate: true, actualEndDate: true, teamMembers: { where: { userId: secilen, aktif: true }, select: { userId: true } } },
            }) : [],
        ]);
        // Beyanın içeriği kişiseldir; ayrıntıyı yalnızca beyanı inceleyen yönetici kendi ekranında görür.
        for (const b of beyanlar) {
            nedenler.set(b.userId, b.status === BEYAN.INCELEMEDE ? 'bağımsızlık beyanı inceleniyor' : 'bağımsızlık beyanı görev almasına uygun değil');
        }
        if (!h.birim) return nedenler;
        for (const [kisi, birimler] of kapali) if (birimler.some(b => sade(b) === sade(h.birim))) nedenler.set(kisi, 'bu birim için çıkar çatışması bildirdi');

        const ilgili = ilgiliBirimler(h.birim, sema), gorevYili = wf.coolingOffAssignmentYears ?? 2, danismanlikYili = wf.coolingOffConsultingYears ?? 1;
        for (const k of kayitlar) {
            if (nedenler.has(k.id)) continue;
            const donem = engelleyenDonem(calismaDonemleri(k.promotions, k.experiences, [ORG.companyFullName.replace(/\s*A\.?Ş\.?$/i, '')], k.department), ilgili, { bas, son: h.bitis }, gorevYili);
            if (donem) nedenler.set(k.id, donem.son && donem.son <= new Date()
                ? `${donem.birim} biriminde ${tarihYaz(donem.son)} tarihine kadar çalıştı, ${tarihYaz(yilEkle(donem.son, gorevYili))} tarihine kadar bu birimi denetleyemez`
                : donem.son ? `${donem.birim} biriminde ${tarihYaz(donem.son)} tarihine kadar görevli` : `${donem.birim} biriminde görevli`);
        }
        for (const d of danismanliklar) {
            if (!(d.auditableUnitId && d.auditableUnitId === h.birimId) && !(d.department && ilgili.has(sade(d.department)))) continue;
            // Süren danışmanlığın bitişi yoktur; biten ama gerçekleşen tarihi yazılmamış olanda planlanan bitişe bakılır.
            const bitis = d.status === DENETIM.TAMAMLANDI ? d.actualEndDate ?? d.plannedEndDate : null;
            if (bitis && yilEkle(bitis, danismanlikYili) <= bas) continue;
            for (const { userId } of d.teamMembers) if (!nedenler.has(userId)) {
                nedenler.set(userId, `bu birime danışmanlık ${bitis ? `verdi (${d.auditCode ?? d.title}), ${tarihYaz(yilEkle(bitis, danismanlikYili))} tarihine kadar denetleyemez` : `veriyor (${d.auditCode ?? d.title})`}`);
            }
        }
        return nedenler;
    }
}
