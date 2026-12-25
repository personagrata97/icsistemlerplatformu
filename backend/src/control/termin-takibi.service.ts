import { Injectable } from '@nestjs/common';
import { bitmemis } from '../common/aksiyon';
import { birimeBildir } from '../common/birim-yanit';
import { gunAnahtari } from '../common/is-gunu';
import { NotificationPayload, NotificationService } from '../common/notification/notification.service';
import { PrismaService } from '../common/prisma.service';
import { ZamanlanmisGorev } from '../common/request-context';
import { DEGERLENDIRME } from './degerlendirme-akisi';
import { EKSIKLIK } from './eksiklik-akisi';
import { TEST_DURUMU } from './kontrol.service';

const GUN = 86400000;
export const kalanGun = (termin: Date, bugun = new Date()) => (Date.parse(gunAnahtari(termin)) - Date.parse(gunAnahtari(bugun))) / GUN;
/** Her gün yinelenmez: terminden yedi gün önce, geçtiği ilk gün ve sonra haftada bir hatırlatılır. */
export const hatirlatilir = (kalan: number) => kalan === 7 || (kalan < 0 && (-kalan - 1) % 7 === 0);
const sure = (kalan: number) => (kalan > 0 ? `${kalan} gün kaldı` : `${-kalan} gün geçti`);

/** İç kontrol kayıtlarının süre hatırlatmaları. Yalnızca bildirim gönderir, kaydın durumunu değiştirmez. */
@Injectable()
export class TerminTakibiService {
    constructor(private prisma: PrismaService, private bildirimler: NotificationService) { }

    @ZamanlanmisGorev('15 8 * * *', 'İç kontrol termin takibi')
    async hatirlat() {
        const [yanitlar, aksiyonlar, degerlendirmeler] = await Promise.all([
            this.prisma.controlDeficiency.findMany({ where: { status: EKSIKLIK.BIRIMDE, replyDeadline: { not: null } } }),
            this.prisma.controlAction.findMany({ where: { ...bitmemis(), eksiklik: { status: EKSIKLIK.AKSIYONDA } }, include: { eksiklik: true } }),
            this.prisma.controlAssessment.findMany({ where: { status: DEGERLENDIRME.BIRIMDE } }),
        ]);
        for (const e of yanitlar) await this.gonder(e.replyDeadline!, e.responsibleUnit, e.responsibleUserId, 'Eksiklik Yanıtı', `${e.code} ${e.title}`, `/portal/KONTROL/${e.id}`, `/control/deficiencies/${e.id}`);
        for (const { eksiklik: e, ...a } of aksiyonlar) await this.gonder(a.terminTarihi, e.responsibleUnit, e.responsibleUserId, 'Aksiyon', `${e.code}: ${a.aksiyonTanimi}`, `/portal/KONTROL/${e.id}`, `/control/deficiencies/${e.id}`);
        for (const d of degerlendirmeler) await this.gonder(d.sonTarih, d.department, null, 'Öz Değerlendirme', d.donem, `/portal/degerlendirme/${d.id}`, `/control/rcsa/${d.id}`);
    }

    /** Süresi geçen kaydı İç Kontrol de öğrenir. */
    private async gonder(termin: Date, birim: string, kisiId: string | null, tur: string, konu: string, portal: string, ekran: string) {
        const kalan = kalanGun(termin);
        if (!hatirlatilir(kalan)) return;
        const veri: NotificationPayload = { title: kalan > 0 ? `${tur} Süresi Yaklaşıyor` : `${tur} Süresi Geçti`, description: `${konu}. ${sure(kalan)}.`, type: kalan > 0 ? 'info' : 'warning', module: 'control' };
        await birimeBildir(this.prisma, this.bildirimler, 'CONTROL:UNIT_RESPOND', birim, kisiId, { ...veri, link: portal });
        if (kalan < 0) await this.bildirimler.notifyByPermission('CONTROL:DEFICIENCY_DECIDE', { ...veri, description: `${birim}: ${konu}. ${sure(kalan)}.`, link: ekran });
    }

    @ZamanlanmisGorev('15 8 * * 1', 'Kontrol testi takvimi')
    async testleriHatirlat() {
        const geciken = await this.prisma.controlItem.count({ where: TEST_DURUMU.GECIKEN() });
        if (geciken) await this.bildirimler.notifyByPermission('CONTROL:TEST_EXECUTE', { title: 'Test Zamanı Geçen Kontroller', description: `${geciken} kontrolün test zamanı geçti.`, type: 'warning', module: 'control', link: '/control/inventory?test=GECIKEN' });
    }
}
