import { Prisma, PrismaClient } from '@prisma/client';
import { UYARI_BITTI } from '../alert-system/uyari-akisi';
import { DENETIM_ETKIN, DENETIM } from '../audit/denetim-durumu';
import { ETIK_INCELEYENDE } from '../audit/etik-akisi';
import { SONUCLANMIS } from '../audit/finding-workflow';
import { ADIM } from '../audit/program/program-akisi';
import { YetkiKodu } from '../auth/permission-catalog';
import { NotificationService } from '../common/notification/notification.service';
import { EKSIKLIK_ACIK } from '../control/eksiklik-akisi';
import { TEST } from '../control/test-akisi';
import { INCELEME } from '../sanction/inceleme/inceleme-akisi';
import { VAKA_ACIK } from '../sanction/vaka/vaka-akisi';

export interface AcikIs { modul: 'AUDIT' | 'CONTROL' | 'RISK' | 'SANCTION' | 'ETHICS' | 'ADMIN'; ad: string; sayi: number }

/** Kişinin üzerinde duran, tamamlanmamış işlerin sayısı. Kayıtların kendisi verilmez; sistem yöneticisi modül kayıtlarını göremez. */
export async function acikIsler(prisma: Pick<PrismaClient, 'audit' | 'finding' | 'auditTest' | 'controlItem' | 'controlTest' | 'controlDeficiency' | 'uyari' | 'masakVaka' | 'musteriIncelemesi' | 'ethicsReport' | 'orgUnit'>, id: string): Promise<AcikIs[]> {
    const denetim: Prisma.AuditWhereInput = { isDeleted: false, status: { in: [DENETIM.TASLAK, ...DENETIM_ETKIN] } };
    const isler: [AcikIs['modul'], string, Promise<number>][] = [
        ['AUDIT', 'denetim görevi', prisma.audit.count({ where: { ...denetim, OR: [{ supervisorId: id }, { teamMembers: { some: { userId: id, aktif: true } } }] } })],
        ['AUDIT', 'test adımı', prisma.auditTest.count({ where: { assigneeId: id, status: { not: ADIM.ONAYLANDI }, program: { audit: denetim } } })],
        ['AUDIT', 'bulgu takibi', prisma.finding.count({ where: { assignedUserId: id, isDeleted: false, status: { notIn: SONUCLANMIS } } })],
        ['CONTROL', 'kontrol sorumluluğu', prisma.controlItem.count({ where: { ownerId: id, status: 'Aktif' } })],
        ['CONTROL', 'tamamlanmamış test', prisma.controlTest.count({ where: { testerId: id, status: { in: [TEST.TASLAK, TEST.IADE] } } })],
        ['CONTROL', 'eksiklik sorumluluğu', prisma.controlDeficiency.count({ where: { responsibleUserId: id, status: { in: EKSIKLIK_ACIK } } })],
        ['RISK', 'risk uyarısı', prisma.uyari.count({ where: { atananId: id, durum: { notIn: UYARI_BITTI } } })],
        ['SANCTION', 'uyum incelemesi', Promise.all([
            prisma.masakVaka.count({ where: { sorumluId: id, durum: { in: VAKA_ACIK } } }),
            prisma.musteriIncelemesi.count({ where: { sorumluId: id, durum: { not: INCELEME.SONUCLANDI } } }),
        ]).then(([a, b]) => a + b)],
        ['ETHICS', 'etik bildirim', prisma.ethicsReport.count({ where: { assigneeId: id, status: { in: ETIK_INCELEYENDE } } })],
        ['ADMIN', 'birim sorumluluğu', prisma.orgUnit.count({ where: { isActive: true, OR: [{ sorumluId: id }, { vekilId: id }] } })],
    ];
    const sayilar = await Promise.all(isler.map(([, , s]) => s));
    return isler.map(([modul, ad], i) => ({ modul, ad, sayi: sayilar[i] })).filter(i => i.sayi > 0);
}

const YONETICI: Record<AcikIs['modul'], [YetkiKodu, string]> = {
    AUDIT: ['AUDIT:STAFF_MANAGE', 'audit'], CONTROL: ['CONTROL:STAFF_MANAGE', 'control'], RISK: ['RISK:STAFF_MANAGE', 'risk'],
    SANCTION: ['SANCTION:MATCH_APPROVE', 'sanction'], ETHICS: ['ETHICS:ASSIGN', 'audit'], ADMIN: ['ADMIN:ORG_MANAGE', 'settings'],
};
/** Hesabı kapanan kişinin işleri sahipsiz kalmasın diye her modülün yöneticisine kendi modülündeki sayı yazılır. */
export async function devirBildir(bildirimler: Pick<NotificationService, 'notifyByPermission'>, kisi: { id: string; ad: string }, isler: AcikIs[]) {
    for (const modul of new Set(isler.map(i => i.modul))) {
        const [yetki, module] = YONETICI[modul];
        await bildirimler.notifyByPermission(yetki, {
            title: 'Devredilecek iş var', type: 'warning', category: 'Personel', module,
            link: modul === 'ADMIN' ? '/settings/organization' : `/${module}/staff?devir=${kisi.id}`,
            description: `${kisi.ad} pasife alındı. Üzerinde ${isler.filter(i => i.modul === modul).map(i => `${i.sayi} ${i.ad}`).join(', ')} var.`,
        });
    }
}
