import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Evidence, Prisma } from '@prisma/client';
import * as path from 'path';
import type { YetkiKodu } from '../../auth/permission-catalog';
import { yetkiliMi } from '../../auth/permission.util';
import { farkliKisiOlmali } from '../four-eyes.util';
import { AuditLogService } from '../logs/audit-log.service';
import { NotificationService } from '../notification/notification.service';
import { PrismaService } from '../prisma.service';
import { dosyayiSakla, saklananDosya, saklananDosyayiSil } from '../yuklenen-dosya';
import { KanitBilgisiDto } from './kanit.dto';

/** Kanıt dosyası en fazla 25 MB olabilir. */
export const KANIT_YUKLEME = { limits: { fileSize: 25 * 1024 * 1024 } };
/** frontend/lib/kanit-api.ts KANIT_DOSYALARI ile aynı tutulur. */
export const KANIT_UZANTILARI = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.png', '.jpg', '.jpeg', '.zip', '.msg', '.eml'];
export const VARSAYILAN_KLASOR = 'evidence';

/** Kanıtın bağlı olduğu ana kayıt; kararın geçmişi buraya yazılır. */
export interface KanitKaydi {
    tur: string;
    id: string;
    ad: string;
    module: string;
    /** Yükleyen kişinin kaydı açacağı adres. Birimin ilettiği belgede birim ekranına gider. */
    adres: (birimden: boolean) => string;
}

/** `birimden` istekten alınmaz, yalnızca birim ekranının uçları yazar. */
export type KanitGirdisi = KanitBilgisiDto & { birimden?: boolean };

/** Kanıt bağlanabilen kayıt türü. Her modül kendi türünü tanımlar; saklama, indirme ve karar kuralları ortaktır. */
export interface KanitKaynagi {
    /** Kullanıcı kaydı, dolayısıyla kanıtını görebilir mi? */
    gorur: (kaynakId: string, kullanici: any) => Promise<boolean>;
    kararYetkisi: YetkiKodu;
    /** Yetkisi olmasa da kayıttaki görevi nedeniyle karar verebilen kişi */
    gorevliKararVerir?: (kaynakId: string, kullanici: any) => Promise<boolean>;
    kayit: (kaynakId: string) => Promise<KanitKaydi | null>;
    /** Karar verilemiyorsa nedeni */
    kararEngeli?: (kaynakId: string) => Promise<string | null>;
    kararSonrasi?: (kaynakId: string, kabul: boolean, kanitAdi: string) => Promise<void>;
    /** Yanlış yüklenen kanıtın silinebildiği aşama; verilmezse kanıt silinmez */
    silinebilir?: (kaynakId: string) => Promise<boolean>;
    silmeSonrasi?: (kaynakId: string) => Promise<void>;
    klasor?: string;
}

/** Bütün modüllerin kanıtları: saklama, indirme, doğrulama ve geçersiz kılma. */
@Injectable()
export class KanitService {
    private readonly kaynaklar = new Map<string, KanitKaynagi>();

    constructor(
        private prisma: PrismaService,
        private auditLogService: AuditLogService,
        private bildirim: NotificationService,
    ) { }

    kaynakTanimla(tur: string, kaynak: KanitKaynagi) {
        this.kaynaklar.set(tur, kaynak);
    }

    private kaynak(tur: string): KanitKaynagi {
        const k = this.kaynaklar.get(tur);
        if (!k) throw new NotFoundException('Kanıt kaydı bulunamadı.');
        return k;
    }

    /** Kanıt, bağlı olduğu kaydı görebilen kişiye açıktır. */
    private async gorulebilir(id: string, user: any) {
        const kanit = await this.prisma.evidence.findUnique({ where: { id } });
        if (!kanit || !(await this.kaynaklar.get(kanit.kaynakTuru)?.gorur(kanit.kaynakId, user))) throw new NotFoundException('Kanıt kaydı bulunamadı.');
        return kanit;
    }

    async dosya(id: string, user: any) {
        return this.dosyaYolu(await this.gorulebilir(id, user));
    }

    /** Görünürlüğü çağıran denetler. */
    dosyaYolu(kanit: Pick<Evidence, 'kaynakTuru' | 'dosyaId' | 'ad'>): { yol: string; ad: string } {
        const yol = saklananDosya(this.kaynak(kanit.kaynakTuru).klasor ?? VARSAYILAN_KLASOR, kanit.dosyaId);
        if (!yol) throw new NotFoundException('Kanıt dosyası bulunamadı.');
        const uzanti = path.extname(yol);
        return { yol, ad: kanit.ad.toLowerCase().endsWith(uzanti.toLowerCase()) ? kanit.ad : kanit.ad + uzanti };
    }

    async dogrula(id: string, user: any) {
        const kanit = await this.kararaUygun(id, user, 'Kendi yüklediğiniz kanıtı doğrulayamazsınız.');
        if (kanit.gecersizMi) throw new BadRequestException('Geçersiz sayılan kanıt doğrulanamaz.');
        return this.karar(kanit, { dogrulandiMi: true, dogrulayanId: user.id, dogrulamaTarihi: new Date() }, { dogrulandiMi: false, gecersizMi: false }, null);
    }

    async gecersizKil(id: string, gerekce: string, user: any) {
        const kanit = await this.kararaUygun(id, user, 'Kendi yüklediğiniz kanıtı geçersiz kılamazsınız.');
        const metin = gerekce?.trim();
        if (!metin) throw new BadRequestException('Kanıtın neden geçersiz sayıldığını yazın.');
        return this.karar(kanit, { gecersizMi: true, gecersizlikGerekcesi: metin, dogrulandiMi: false }, { gecersizMi: false }, metin);
    }

    private async kararaUygun(id: string, user: any, kendiIletisi: string) {
        const kanit = await this.gorulebilir(id, user);
        const kaynak = this.kaynak(kanit.kaynakTuru);
        if (!yetkiliMi(user, kaynak.kararYetkisi) && !(await kaynak.gorevliKararVerir?.(kanit.kaynakId, user))) throw new ForbiddenException('Bu kanıt hakkında karar verme yetkiniz yok.');
        farkliKisiOlmali([kanit.yukleyenId], user.id, kendiIletisi);
        const engel = await kaynak.kararEngeli?.(kanit.kaynakId);
        if (engel) throw new BadRequestException(engel);
        return kanit;
    }

    /** Kararı bir kez yazar, kaydın geçmişine işler, aksiyona yansıtır; kabul edilmeyen belgeyi yükleyene bildirir. */
    private async karar(kanit: Evidence, data: Prisma.EvidenceUncheckedUpdateManyInput, beklenen: Prisma.EvidenceWhereInput, gerekce: string | null) {
        const { count } = await this.prisma.evidence.updateMany({ where: { id: kanit.id, ...beklenen }, data });
        if (count === 0) throw new ConflictException('Bu kanıt hakkında daha önce karar verilmiş. Sayfayı yenileyin.');

        const kaynak = this.kaynak(kanit.kaynakTuru);
        const kayit = await kaynak.kayit(kanit.kaynakId);
        await this.auditLogService.createLog({
            action: gerekce ? 'Kanıt geçersiz kılındı' : 'Kanıt doğrulandı',
            details: `"${kanit.ad}" kanıtı ${gerekce ? `geçersiz kılındı. Gerekçe: ${gerekce}` : 'doğrulandı.'}`,
            targetType: kayit?.tur ?? 'Evidence', targetId: kayit?.id ?? kanit.id,
        });
        await kaynak.kararSonrasi?.(kanit.kaynakId, !gerekce, kanit.ad);
        if (gerekce && kayit) {
            await this.bildirim.create({
                userId: kanit.yukleyenId, title: 'Belgeniz kabul edilmedi', description: `${kayit.ad}: "${kanit.ad}". Gerekçe: ${gerekce}`,
                type: 'warning', module: kayit.module, link: kayit.adres(kanit.birimden),
            });
        }
        return { success: true };
    }

    /** Kaydın kanıtları; görünürlüğü çağıran denetler. */
    async kaynaginKanitlari(kaynakTuru: string, kaynakIdler: string[], user?: any) {
        const kisi = { select: { id: true, displayName: true, title: true } };
        const kanitlar = await this.prisma.evidence.findMany({
            where: { kaynakTuru, kaynakId: { in: kaynakIdler } }, include: { yukleyen: kisi, dogrulayan: kisi }, orderBy: { createdAt: 'desc' },
        });
        const { gorevliKararVerir } = this.kaynak(kaynakTuru);
        if (!user || !gorevliKararVerir || !kanitlar.length) return kanitlar;
        const gorevli = new Map(await Promise.all([...new Set(kanitlar.map(k => k.kaynakId))].map(async id => [id, await gorevliKararVerir(id, user)] as const)));
        return kanitlar.map(k => ({ ...k, kararVerebilir: gorevli.get(k.kaynakId) }));
    }

    kararBekleyen(kaynakTuru: string, kaynakId: string): Promise<number> {
        return this.prisma.evidence.count({ where: { kaynakTuru, kaynakId, dogrulandiMi: false, gecersizMi: false } });
    }

    /** Dosyayı saklar ve kanıt kaydını açar; kaydın çalışmaya açık olduğunu çağıran denetler. */
    async ekle(kaynakTuru: string, kaynakId: string, dosya: Express.Multer.File | undefined, bilgi: KanitGirdisi, user: { id: string }) {
        const klasor = this.kaynak(kaynakTuru).klasor ?? VARSAYILAN_KLASOR;
        const saklanan = dosyayiSakla(dosya, klasor, KANIT_UZANTILARI);
        try {
            return await this.prisma.evidence.create({
                data: {
                    kaynakTuru, kaynakId, dosyaId: saklanan.dosya, ad: bilgi.ad?.trim() || saklanan.ad, aciklama: bilgi.aciklama?.trim() || null,
                    kanitTuru: bilgi.kanitTuru || 'Belge', eldeEdilmeYontemi: bilgi.eldeEdilmeYontemi?.trim() || null, kaynagi: bilgi.kaynagi?.trim() || null, yukleyenId: user.id, birimden: bilgi.birimden ?? false,
                },
            });
        } catch (hata) {
            saklananDosyayiSil(klasor, saklanan.dosya);
            throw hata;
        }
    }

    /** Kaydı silinen kaynağın bütün kanıtlarını dosyalarıyla kaldırır; silme yetkisini çağıran denetler. */
    async kaynagiSil(kaynakTuru: string, kaynakId: string) {
        const klasor = this.kaynak(kaynakTuru).klasor ?? VARSAYILAN_KLASOR;
        const kanitlar = await this.prisma.evidence.findMany({ where: { kaynakTuru, kaynakId }, select: { dosyaId: true } });
        await this.prisma.evidence.deleteMany({ where: { kaynakTuru, kaynakId } });
        kanitlar.forEach(k => saklananDosyayiSil(klasor, k.dosyaId));
    }

    /** Yerine yenisi yüklenen belgeleri kaldırır. Yetkiyi çağıran denetler. */
    async belgeleriSil(kaynakTuru: string, idler: string[]) {
        const kanitlar = await this.prisma.evidence.findMany({ where: { kaynakTuru, id: { in: idler } }, select: { dosyaId: true } });
        await this.prisma.evidence.deleteMany({ where: { kaynakTuru, id: { in: idler } } });
        kanitlar.forEach(k => saklananDosyayiSil(this.kaynak(kaynakTuru).klasor ?? VARSAYILAN_KLASOR, k.dosyaId));
    }

    /** Yanlış yüklenen kanıtı, hakkında karar verilmeden yükleyen kişi silebilir; hangi aşamada silinebileceğini kaydın modülü belirler. */
    async sil(id: string, user: any) {
        const kanit = await this.gorulebilir(id, user);
        const kaynak = this.kaynak(kanit.kaynakTuru);
        if (!(await kaynak.silinebilir?.(kanit.kaynakId))) throw new BadRequestException('Bu kanıt silinemez.');
        if (kanit.yukleyenId !== user.id) throw new BadRequestException('Kanıtı yalnızca yükleyen kişi silebilir.');
        const { count } = await this.prisma.evidence.deleteMany({ where: { id, dogrulandiMi: false, gecersizMi: false } });
        if (count === 0) throw new ConflictException('Hakkında karar verilmiş kanıt silinemez.');
        saklananDosyayiSil(kaynak.klasor ?? VARSAYILAN_KLASOR, kanit.dosyaId);
        await kaynak.silmeSonrasi?.(kanit.kaynakId);
        const kayit = await kaynak.kayit(kanit.kaynakId);
        await this.auditLogService.createLog({
            action: 'Kanıt silindi', details: `"${kanit.ad}" silindi.`, targetType: kayit?.tur ?? 'Evidence', targetId: kayit?.id ?? id,
        });
        return { success: true };
    }
}
