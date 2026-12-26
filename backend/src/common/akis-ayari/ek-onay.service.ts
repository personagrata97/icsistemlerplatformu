import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../../auth/permission.util';
import { type OturumKullanicisi, oturumKullanicisi, ROLLERIYLE } from '../../auth/session-user';
import { isGunuSayisi } from '../is-gunu';
import { AuditLogService } from '../logs/audit-log.service';
import { NotificationService } from '../notification/notification.service';
import { PrismaService } from '../prisma.service';
import { istekBaglami, ZamanlanmisGorev } from '../request-context';
import { akisAyarlariniOku, gecerliSurum, surumleri } from './ek-durum';
import { akisBaglantisi, type AkisBaglantisi, type AkisKaydi, ilerlemeyiDinle } from './ilerleme';
import { akisBul, type AkisKodu, akislar, EK_ONAY, isBekleyenDurumlar, type KayitliAkis } from './tanim';

/** Kaydı kişiden bağımsız okumak için: kapsamı ve gizliliği aşan, hiçbir işlem yetkisi olmayan okuyucu */
const SISTEM = { id: '', roles: [], permissions: ['VIEW', 'CONFIDENTIAL_VIEW', 'PLAN_MANAGE'].map(action => ({ module: 'AUDIT', action, scope: 'ALL' })) };

/** İş akışına ekrandan eklenen onayların verilmesi ve bekleyen işlerin hatırlatılması */
@Injectable()
export class EkOnayService implements OnModuleInit {
    private readonly logger = new Logger(EkOnayService.name);

    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService) { }

    async onModuleInit() {
        await akisAyarlariniOku(this.prisma);
        ilerlemeyiDinle((kod, id) => this.ilerledi(kod, id));
    }

    private bul(kod: string): { akis: KayitliAkis; baglanti: AkisBaglantisi } {
        const akis = akisBul(kod), baglanti = akis && akisBaglantisi(akis.tanim.kod);
        if (!akis || !baglanti) throw new NotFoundException('İş akışı bulunamadı.');
        return { akis, baglanti };
    }

    async ver(kod: string, id: string, { islem, not }: { islem: string; not?: string }, user: any) {
        const { akis, baglanti } = this.bul(kod);
        if (!yetkiliMi(user, ...akis.tanim.gorur)) throw new ForbiddenException('Bu kaydı görme yetkiniz yok.');
        const { baglam, ayar, ad, hedefId, auditId } = await baglanti.oku(id, user);
        const adim = akis.ekOnayDenetle(islem, baglam, user, ayar ?? null), metin = not?.trim() || null;
        await this.prisma.ekOnay.create({
            data: { akis: kod, kayitId: id, islem, adim: adim.id, ad: adim.ad, durum: baglam.durum, acikAnahtar: `${kod}:${id}:${adim.id}`, onaylayanId: user.id, aciklama: baglanti.notYaz ? null : metin },
        }).catch(e => { throw e?.code === 'P2002' ? new ConflictException('Bu onay az önce verildi. Sayfayı yenileyin.') : e; });
        if (metin) await baglanti.notYaz?.(id, `${adim.ad} verildi`, metin, user.id);
        await this.kayitlar.createLog({ action: `${adim.ad} verildi`, details: `${ad}.${metin && !baglanti.notYaz ? ` Not: ${metin}` : ''}`, targetType: baglanti.targetType, targetId: hedefId ?? id, auditId });
        const guncel = await baglanti.oku(id, SISTEM), sonraki = akis.beklenenEkOnaylar(guncel.baglam).find(a => a.islem === islem);
        await this.haberVer(akis, baglanti, id, guncel, sonraki ? EK_ONAY + sonraki.id : islem, user.id);
        return { success: true };
    }

    /** Durumu değişen ya da içeriği yenilenen kayıtta önceki ek onaylar geçmez. */
    private async ilerledi(kod: AkisKodu, id: string) {
        const { akis, baglanti } = this.bul(kod);
        const aciklar = await this.prisma.ekOnay.findMany({ where: { akis: kod, kayitId: id, acik: true }, select: { id: true } });
        for (const o of aciklar) await this.prisma.ekOnay.updateMany({ where: { id: o.id }, data: { acik: false, acikAnahtar: o.id } });
        let kayit: AkisKaydi;
        try { kayit = await baglanti.oku(id, SISTEM); } catch (e) {
            if (!(e instanceof NotFoundException)) throw e;
            await this.prisma.bekleyenIs.deleteMany({ where: { akis: kod, kayitId: id } });
            return;
        }
        const { baglam } = kayit, ek = baglam.ek;
        if (!ek) return;
        if (Object.keys(ek.ayar.hatirlatmalar).length) {
            const onceki = await this.prisma.bekleyenIs.findUnique({ where: { akis_kayitId: { akis: kod, kayitId: id } } });
            if (onceki?.durum !== baglam.durum) await this.beklemeyeBasla(kod, id, baglam.durum, new Date());
        }
        for (const a of akis.beklenenEkOnaylar(baglam)) await this.haberVer(akis, baglanti, id, kayit, EK_ONAY + a.id, istekBaglami()?.userId);
    }

    private kullanicilar = async (where: Prisma.UserWhereInput) => (await this.prisma.user.findMany({ where, include: ROLLERIYLE })).map(oturumKullanicisi);
    /** Kaydı göremeyen kişiye adı da gitmez. */
    private gorenler = async (baglanti: AkisBaglantisi, id: string, kisiler: OturumKullanicisi[]) =>
        (await Promise.all(kisiler.map(k => baglanti.oku(id, k).then(() => k.id, () => null)))).filter((x): x is string => !!x);

    /** Sıradaki işi yapabilecek kişilere haber verir; hazırlayan gibi onay veremeyecek olana gitmez. */
    private async haberVer({ tanim, sunulan }: KayitliAkis, baglanti: AkisBaglantisi, id: string, { ad, link, baglam, ayar }: AkisKaydi, islem: string, haric?: string) {
        let isAdi = '';
        const kisiler = baglam.ek.adaylar.filter((k: OturumKullanicisi) => {
            if (k.id === haric) return false;
            const is = sunulan(baglam, k, ayar ?? null).find(i => i.islem === islem && !i.engel);
            isAdi ||= is?.ad ?? '';
            return !!is;
        });
        await Promise.allSettled((await this.gorenler(baglanti, id, kisiler)).map(userId => this.bildirimler.create({
            userId, title: baglanti.gizli ? 'Bekleyen işiniz var' : `Onayınızı bekleyen iş: ${tanim.ad.toLocaleLowerCase('tr-TR')}`, description: baglanti.gizli ? 'Sizden bir onay bekleniyor.' : `${ad}: ${isAdi}`, type: 'warning', module: tanim.modul, link,
        })));
    }

    private async beklemeyeBasla(akis: AkisKodu, kayitId: string, durum: string, giris: Date) {
        const data = { durum, giris, sonHatirlatma: null };
        await this.prisma.bekleyenIs.upsert({ where: { akis_kayitId: { akis, kayitId } }, create: { akis, kayitId, ...data }, update: data });
    }

    @ZamanlanmisGorev('45 8 * * *', 'Bekleyen işlerin hatırlatılması')
    async hatirlat(simdi = new Date()) {
        if (!isGunuSayisi(simdi, simdi)) return;
        for (const akis of akislar()) {
            // Bir akıştaki hata ötekilerin hatırlatmasını durdurmaz.
            try { await this.akisiHatirlat(akis, simdi); } catch (e: any) { this.logger.error(`${akis.tanim.ad} hatırlatmaları gönderilemedi`, e?.stack); }
        }
    }

    private async akisiHatirlat(akis: KayitliAkis, simdi: Date) {
        const { kod, gorur } = akis.tanim, surumler = surumleri(kod), baglanti = akisBaglantisi(kod);
        if (!baglanti || !surumler.some(s => Object.keys(s.ayar.hatirlatmalar).length)) return;
        const bekleyenler = await baglanti.bekleyenler(isBekleyenDurumlar(akis));
        const izlenen = new Map((await this.prisma.bekleyenIs.findMany({ where: { akis: kod } })).map(b => [b.kayitId, b]));
        const biten = [...izlenen.keys()].filter(id => !bekleyenler.some(b => b.id === id));
        for (let i = 0; i < biten.length; i += 500) await this.prisma.bekleyenIs.deleteMany({ where: { akis: kod, kayitId: { in: biten.slice(i, i + 500) } } });
        let adaylar: OturumKullanicisi[] | null = null;
        for (const b of bekleyenler) {
            const gun = gecerliSurum(surumler, b.created_at, simdi)?.ayar.hatirlatmalar[b.durum], onceki = izlenen.get(b.id);
            if (!gun) continue;
            if (onceki?.durum !== b.durum) {
                // Yeni açılan kayıt ilk durumuna açıldığı gün gelmiştir; eskilerde bekleme, kuralın konduğu günden sayılır.
                await this.beklemeyeBasla(kod, b.id, b.durum, !onceki && isGunuSayisi(b.created_at, simdi) <= 2 ? b.created_at : simdi);
                continue;
            }
            // Başlangıç günü sayılmaz: pazartesi gelen iş üç iş gününü perşembe doldurur.
            if (isGunuSayisi(onceki.sonHatirlatma ?? onceki.giris, simdi) - 1 < gun) continue;
            adaylar ??= await this.kullanicilar(etkinYetkili(...gorur));
            const kayit = await baglanti.oku(b.id, SISTEM), gecen = isGunuSayisi(onceki.giris, simdi) - 1;
            // Kimse yapamıyorsa (eksik bilgi, kendi işini onaylama) iş yine de o adımın sahiplerinde bekliyordur.
            const isleri = adaylar.map(k => ({ k, isler: akis.sunulan(kayit.baglam, k, kayit.ayar ?? null).filter(i => i.gorunum === 'birincil') })).filter(x => x.isler.length);
            const yapan = isleri.filter(x => x.isler.some(i => !i.engel)), yapabilen = (yapan.length ? yapan : isleri).map(x => x.k);
            await Promise.allSettled((await this.gorenler(baglanti, b.id, yapabilen)).map(userId => this.bildirimler.create({
                userId, title: baglanti.gizli ? 'Bekleyen işiniz var' : `Bekleyen iş: ${akis.tanim.ad.toLocaleLowerCase('tr-TR')}`,
                description: baglanti.gizli ? `${gecen} iş günüdür bekliyor.` : `${kayit.ad}, ${gecen} iş günüdür "${akis.durumAdlari[b.durum] ?? b.durum}" durumunda.`, type: 'warning', module: akis.tanim.modul, link: kayit.link,
            })));
            await this.prisma.bekleyenIs.updateMany({ where: { akis: kod, kayitId: b.id }, data: { sonHatirlatma: simdi } });
        }
    }
}
