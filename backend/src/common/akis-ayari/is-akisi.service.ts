import { randomUUID } from 'crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { IsAkisiSurumu } from '@prisma/client';
import type { YetkiKodu } from '../../auth/permission-catalog';
import { etkinYetkili, yetkiliMi } from '../../auth/permission.util';
import { gunAnahtari } from '../is-gunu';
import { AuditLogService } from '../logs/audit-log.service';
import { NotificationService } from '../notification/notification.service';
import { PrismaService } from '../prisma.service';
import { tarihYaz } from '../tarih';
import type { AkisKaydetDto, AkisOnizleDto } from './akis.dto';
import { akisAyarlariniOku } from './ek-durum';
import { akisBaglantisi } from './ilerleme';
import { type AkisAyari, akisBul, type AkisKurali, type AkisModulu, akislar, ayariOku, BOS_AYAR, isBekleyenDurumlar, type KayitliAkis, notuAyarlanir } from './tanim';

/** frontend/lib/is-akisi-api.ts ile aynı tutulur. */
export const SURUM = { ONAYDA: 'ONAYDA', ONAYLI: 'ONAYLI', GERI_CEVRILDI: 'GERI_CEVRILDI', GERI_CEKILDI: 'GERI_CEKILDI' } as const;
/** Akışı kim hazırlar, kim onaylar */
const YETKI: Record<AkisModulu, { hazirlar: YetkiKodu[]; onaylar: YetkiKodu }> = {
    audit: { hazirlar: ['AUDIT:GOVERNANCE_EDIT', 'AUDIT:GOVERNANCE_PUBLISH'], onaylar: 'AUDIT:GOVERNANCE_PUBLISH' },
    control: { hazirlar: ['CONTROL:STAFF_MANAGE'], onaylar: 'CONTROL:STAFF_MANAGE' },
    risk: { hazirlar: ['RISK:STAFF_MANAGE'], onaylar: 'RISK:STAFF_MANAGE' },
    sanction: { hazirlar: ['SANCTION:PARAM_EDIT'], onaylar: 'SANCTION:PARAM_EDIT' },
};
export const AKIS_YONETENLER = [...new Set(Object.values(YETKI).flatMap(y => y.hazirlar))] as [YetkiKodu, ...YetkiKodu[]];
const EN_COK_EK_ONAY = 3;

export interface Rol { kod: string; ad: string; kisiSayisi: number; gizliGorur: boolean }
type RolBilgisi = Omit<Rol, 'gizliGorur'> & { kisiler: string[]; yetkiler: string[] };
export interface AkisFarki { ad: string; eski: string; yeni: string }

/** Türkiye saatiyle günün başlangıcı */
const gunBasi = (gun: string) => new Date(`${gun.slice(0, 10)}T00:00:00+03:00`);

/**
 * İş akışlarına ekrandan eklenen kurallar: ek onay, zorunlu not ve hatırlatma. Her modülün akışını o modülün yöneticisi değiştirir.
 * Değişikliği hazırlayandan başka bir yetkili onaylar; yetki tek kişideyse değişiklik doğrudan yürürlüğe girer.
 */
@Injectable()
export class IsAkisiService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService) { }

    private bul(kod: string, user: any): KayitliAkis {
        const akis = akisBul(kod);
        if (!akis) throw new NotFoundException('İş akışı bulunamadı.');
        if (!yetkiliMi(user, ...YETKI[akis.tanim.modul].hazirlar)) throw new ForbiddenException('Bu iş akışını ilgili modülün yöneticisi değiştirir.');
        return akis;
    }

    private onaylayan = (akis: KayitliAkis) => YETKI[akis.tanim.modul].onaylar;
    private digerOnaylayanlar = (akis: KayitliAkis, user: any) =>
        this.prisma.user.findMany({ where: { AND: [etkinYetkili(this.onaylayan(akis)), { id: { not: user.id } }] }, select: { id: true } });
    private onayGerekir = async (akis: KayitliAkis, user: any) => !yetkiliMi(user, this.onaylayan(akis)) || (await this.digerOnaylayanlar(akis, user)).length > 0;

    /** Onaylanmış en yeni sürüm; yürürlük günü ileride olabilir */
    private sonSurum = (kod: string) => this.prisma.isAkisiSurumu.findFirst({ where: { akis: kod, durum: SURUM.ONAYLI }, orderBy: { surumNo: 'desc' } });
    private ayari = (s: { ayar: string } | null): AkisAyari => (s ? ayariOku(s.ayar) : BOS_AYAR);

    async liste(user: any) {
        const gorunen = akislar().filter(a => yetkiliMi(user, ...YETKI[a.tanim.modul].hazirlar));
        const surumler = await this.prisma.isAkisiSurumu.findMany({ where: { akis: { in: gorunen.map(a => a.tanim.kod) }, durum: { in: [SURUM.ONAYLI, SURUM.ONAYDA] } }, orderBy: { surumNo: 'desc' } });
        return gorunen.map(({ tanim, durumAdlari }) => {
            const son = surumler.find(s => s.akis === tanim.kod && s.durum === SURUM.ONAYLI), ayar = this.ayari(son ?? null);
            return {
                kod: tanim.kod, ad: tanim.ad, modul: tanim.modul, asamalar: tanim.yol.map(d => durumAdlari[d] ?? d), ekOnay: ayar.ekOnaylar.length, not: Object.keys(ayar.notlar).length,
                hatirlatma: Object.keys(ayar.hatirlatmalar).length, kural: Object.keys(ayar.kurallar).length, degisme: son?.kararTarihi ?? son?.created_at ?? null, yururluk: son?.yururluk ?? null, onayBekliyor: surumler.some(s => s.akis === tanim.kod && s.durum === SURUM.ONAYDA),
            };
        });
    }

    /** Etkin roller, kişi sayıları ve yetkileri */
    private async roller(): Promise<RolBilgisi[]> {
        const roller = await this.prisma.role.findMany({
            where: { isDeleted: false }, orderBy: { name: 'asc' },
            select: { code: true, name: true, permissions: { select: { permission: { select: { module: true, action: true } } } }, users: { where: { user: { isDeleted: false, isActive: true } }, select: { userId: true } } },
        });
        return roller.map(r => ({ kod: r.code, ad: r.name, kisiSayisi: r.users.length, kisiler: r.users.map(u => u.userId), yetkiler: r.permissions.map(p => `${p.permission.module}:${p.permission.action}`) }));
    }

    async getir(kod: string, user: any) {
        const akis = this.bul(kod, user), { tanim, tablo, durumAdlari } = akis, bekleyenDurumlar = isBekleyenDurumlar(akis);
        const [roller, surumler, dogrudan, acik] = await Promise.all([
            this.roller(), this.prisma.isAkisiSurumu.findMany({ where: { akis: kod }, orderBy: { surumNo: 'desc' }, take: 200, include: { hazirlayan: { select: { displayName: true } }, kararVeren: { select: { displayName: true } } } }),
            this.onayGerekir(akis, user).then(g => !g), akisBaglantisi(tanim.kod)?.bekleyenler(bekleyenDurumlar).then(b => b.length) ?? 0,
        ]);
        const son = surumler.find(s => s.durum === SURUM.ONAYLI) ?? null, simdi = new Date();
        const durumlar = [...new Set([...tanim.yol, ...Object.values(tablo).flatMap(t => t.kaynak)])];
        return {
            kod, ad: tanim.ad, modul: tanim.modul, ayar: this.ayari(son), acikKayit: acik, dogrudan, bekleyen: surumler.find(s => s.durum === SURUM.ONAYDA)?.id ?? null,
            gelecek: son && son.yururluk > simdi ? son.yururluk : null,
            durumlar: durumlar.map(d => ({ kod: d, ad: durumAdlari[d] ?? d, yolda: tanim.yol.includes(d), hatirlatilir: bekleyenDurumlar.includes(d) })),
            islemler: Object.entries(tablo).map(([islem, t]) => ({
                islem, ad: t.ad, kaynak: t.kaynak, gorunum: t.gorunum, roller: roller.filter(r => t.yetki.some(y => r.yetkiler.includes(y))).map(r => ({ ad: r.ad, kisiSayisi: r.kisiSayisi })),
                gozetimSorumlusu: !!t.gorevliYapabilir, ekOnayAlir: !!t.ekOnay,
                not: t.not && { etiket: t.not.etiket, zorunlu: typeof t.not.zorunlu === 'function' ? null : t.not.zorunlu, enAz: t.not.enAz ?? 1, ayarlanir: notuAyarlanir(t) },
            })),
            kurallar: tanim.kurallar ?? [], roller: this.onayRolleri(akis, roller),
            surumler: surumler.map((s, i) => ({
                id: s.id, surumNo: s.surumNo, durum: s.durum, gerekce: s.gerekce, yururluk: s.yururluk, acikKayitlar: s.acikKayitlar, hazirlayan: s.hazirlayan.displayName, tarih: s.created_at,
                kararVeren: s.kararVeren?.displayName ?? null, kararTarihi: s.kararTarihi, kararNotu: s.kararNotu, ayar: this.ayari(s),
                farklar: this.farklar(akis, this.ayari(surumler.slice(i + 1).find(x => x.durum === SURUM.ONAYLI) ?? null), this.ayari(s), roller),
                onaylayabilir: s.durum === SURUM.ONAYDA && yetkiliMi(user, this.onaylayan(akis)) && (s.hazirlayanId !== user.id || dogrudan),
                geriCekebilir: (s.durum === SURUM.ONAYDA && s.hazirlayanId === user.id) || (s.id === son?.id && s.yururluk > simdi),
            })),
        };
    }

    /** Ek onay, kaydı açabilen rollere verilir. */
    private onayRolleri = ({ tanim }: KayitliAkis, roller: RolBilgisi[]): Rol[] => roller
        .filter(r => tanim.gorur.some(y => r.yetkiler.includes(y)))
        .map(r => ({ kod: r.kod, ad: r.ad, kisiSayisi: r.kisiSayisi, gizliGorur: tanim.modul !== 'audit' || r.yetkiler.includes('AUDIT:CONFIDENTIAL_VIEW') }));

    private farklar({ tanim, tablo, durumAdlari }: KayitliAkis, eski: AkisAyari, yeni: AkisAyari, roller: { kod: string; ad: string }[]): AkisFarki[] {
        const rolAdlari = (l: string[]) => l.map(k => roller.find(r => r.kod === k)?.ad ?? k).join(', ');
        const onaylar = (a: AkisAyari, islem: string) => a.ekOnaylar.filter(o => o.islem === islem).map(o => `${o.ad} (${rolAdlari(o.roller)})`).join(', ') || 'Yok';
        const not = (a: AkisAyari, islem: string) => (a.notlar[islem] ? `Zorunlu, en az ${a.notlar[islem]} karakter` : 'Standart');
        const gun = (a: AkisAyari, durum: string) => (a.hatirlatmalar[durum] ? `${a.hatirlatmalar[durum]} iş günü` : 'Yok');
        const kural = (a: AkisAyari, { kod, varsayilan, birim, acKapa }: AkisKurali) => { const d = a.kurallar[kod] ?? varsayilan; return acKapa ? (d ? 'Evet' : 'Hayır') : [d, birim].filter(x => x !== undefined).join(' '); };
        return [
            ...(tanim.kurallar ?? []).map(k => ({ ad: k.ad, eski: kural(eski, k), yeni: kural(yeni, k) })),
            ...Object.entries(tablo).map(([i, t]) => ({ ad: `"${t.ad}" işleminden önceki ek onay`, eski: onaylar(eski, i), yeni: onaylar(yeni, i) })),
            ...Object.entries(tablo).filter(([, t]) => t.not).map(([i, t]) => ({ ad: `"${t.ad}" işleminde ${t.not!.etiket.toLocaleLowerCase('tr-TR')}`, eski: not(eski, i), yeni: not(yeni, i) })),
            ...[...new Set(Object.values(tablo).flatMap(t => t.kaynak))].map(d => ({ ad: `"${durumAdlari[d] ?? d}" durumunda hatırlatma`, eski: gun(eski, d), yeni: gun(yeni, d) })),
        ].filter(f => f.eski !== f.yeni);
    }

    /** Her onayı ayrı kişi verir; seçilen rollerde o kadar kişi yoksa kayıtlar onayda kalırdı. */
    private kisilerYeter({ tanim, tablo }: KayitliAkis, ekOnaylar: AkisAyari['ekOnaylar'], roller: RolBilgisi[]) {
        const kisiler = (uygun: (r: RolBilgisi) => boolean) => [...new Set(roller.filter(uygun).flatMap(r => r.kisiler))];
        const dagitilir = ([ilk, ...kalan]: string[][], alinan: string[]): boolean => !ilk || ilk.some(k => !alinan.includes(k) && dagitilir(kalan, [...alinan, k]));
        for (const islem of new Set(ekOnaylar.map(o => o.islem))) {
            // Görevi nedeniyle yapabilen kişi (denetimin gözetim sorumlusu gibi) kaydı görebilen herkes olabilir.
            const yetki = tablo[islem].gorevliYapabilir ? tanim.gorur : tablo[islem].yetki;
            const adimlar = [...ekOnaylar.filter(o => o.islem === islem).map(o => kisiler(r => o.roller.includes(r.kod))), kisiler(r => yetki.some(y => r.yetkiler.includes(y)))];
            if (!dagitilir(adimlar, [])) throw new BadRequestException(`"${tablo[islem].ad}" işlemi ile ek onaylarını ${adimlar.length} ayrı kişi yapar. Seçilen rollerde bu kadar etkin kullanıcı yok.`);
        }
    }

    /** Gönderilen ayarı akışın kurallarıyla karşılaştırır, saklanacak hâline getirir. */
    private denetle(akis: KayitliAkis, gelen: AkisOnizleDto['ayar'], onceki: AkisAyari, butunRoller: RolBilgisi[]): AkisAyari {
        const { tablo } = akis, roller = this.onayRolleri(akis, butunRoller), var_ = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
        const ekOnaylar = (gelen.ekOnaylar ?? []).map(({ id, islem, ad, roller: kodlar }) => {
            if (!var_(tablo, islem) || !tablo[islem].ekOnay) throw new BadRequestException('Seçilen işlemin önüne ek onay konmaz.');
            const secilen = kodlar.map(k => roller.find(r => r.kod === k));
            if (secilen.some(r => !r)) throw new BadRequestException(`"${ad}" için seçilen rol bu kaydı açamıyor ya da pasif.`);
            if (!secilen.some(r => r!.kisiSayisi)) throw new BadRequestException(`"${ad}" için seçilen rolde etkin kullanıcı yok. Önce rolü bir kişiye verin.`);
            return { id: onceki.ekOnaylar.some(o => o.id === id) ? id! : randomUUID().slice(0, 8), islem, ad, roller: [...new Set(kodlar)] };
        });
        for (const islem of new Set(ekOnaylar.map(o => o.islem))) {
            if (ekOnaylar.filter(o => o.islem === islem).length > EN_COK_EK_ONAY) throw new BadRequestException(`Bir işlemden önce en çok ${EN_COK_EK_ONAY} ek onay istenir.`);
        }
        const adlar = [...ekOnaylar.map(o => o.ad), ...Object.values(tablo).filter(t => t.ekOnay).map(t => t.ad.replace(/ Ver$/, ''))].map(a => a.toLocaleLowerCase('tr-TR'));
        const ayni = adlar.find((a, i) => adlar.indexOf(a) !== i);
        if (ayni) throw new BadRequestException(`Bu akışta "${ekOnaylar.find(o => o.ad.toLocaleLowerCase('tr-TR') === ayni)?.ad}" adlı başka bir onay var.`);
        this.kisilerYeter(akis, ekOnaylar, butunRoller);
        const notlar: AkisAyari['notlar'] = {}, hatirlatmalar: AkisAyari['hatirlatmalar'] = {};
        for (const [islem, enAz] of Object.entries(gelen.notlar ?? {})) {
            if (!var_(tablo, islem) || !notuAyarlanir(tablo[islem])) throw new BadRequestException('Bu işlemin notu buradan ayarlanmaz.');
            const { zorunlu, enAz: asil = 1 } = tablo[islem].not!;
            if (zorunlu === true && enAz < asil) throw new BadRequestException(`"${tablo[islem].ad}" işleminde not en az ${asil} karakter olur, daha kısa ayarlanamaz.`);
            if (zorunlu !== true || enAz > asil) notlar[islem] = enAz;
        }
        const beklenen = isBekleyenDurumlar(akis);
        for (const [durum, gun] of Object.entries(gelen.hatirlatmalar ?? {})) {
            if (!beklenen.includes(durum)) throw new BadRequestException('Bu durumda işlem beklenmediği için hatırlatma konmaz.');
            hatirlatmalar[durum] = gun;
        }
        const kurallar: AkisAyari['kurallar'] = {};
        for (const [kod, deger] of Object.entries(gelen.kurallar ?? {})) {
            const k = akis.tanim.kurallar?.find(x => x.kod === kod);
            if (!k) throw new BadRequestException('Bu akışta böyle bir kural yok.');
            if (deger < k.enAz || deger > k.enCok) throw new BadRequestException(`"${k.ad}" ${k.enAz} ile ${k.enCok} arasında olabilir.`);
            if (deger !== k.varsayilan) kurallar[kod] = deger;
        }
        return { ekOnaylar, notlar, hatirlatmalar, kurallar };
    }

    private async hazirla(kod: string, gelen: AkisOnizleDto['ayar'], user: any) {
        const akis = this.bul(kod, user), [son, roller] = await Promise.all([this.sonSurum(kod), this.roller()]), onceki = this.ayari(son);
        const ayar = this.denetle(akis, gelen, onceki, roller);
        return { akis, son, ayar, farklar: this.farklar(akis, onceki, ayar, roller) };
    }

    async onizle(kod: string, dto: AkisOnizleDto, user: any) {
        const { akis, farklar } = await this.hazirla(kod, dto.ayar, user);
        return { farklar, dogrudan: !(await this.onayGerekir(akis, user)) };
    }

    async kaydet(kod: string, dto: AkisKaydetDto, user: any) {
        const { akis, son, ayar, farklar } = await this.hazirla(kod, dto.ayar, user);
        if (!farklar.length) throw new BadRequestException('Değiştirilmiş bir kural yok.');
        if (await this.prisma.isAkisiSurumu.count({ where: { akis: kod, durum: SURUM.ONAYDA } })) throw new ConflictException('Bu akış için onay bekleyen bir değişiklik var. Önce o sonuçlanır.');
        const simdi = new Date(), bugun = gunAnahtari(simdi), gun = dto.yururluk?.slice(0, 10) ?? bugun;
        if (gun < bugun) throw new BadRequestException('Yürürlük tarihi geçmiş bir gün olamaz.');
        if (son && gunAnahtari(son.yururluk) > gun) throw new BadRequestException(`${tarihYaz(son.yururluk)} tarihinde yürürlüğe girecek bir sürüm var. Yeni değişiklik için bu tarihi ya da sonrasını seçin.`);
        const dogrudan = !(await this.onayGerekir(akis, user)), yururluk = gun === bugun ? simdi : gunBasi(gun);
        const surumNo = ((await this.prisma.isAkisiSurumu.aggregate({ where: { akis: kod }, _max: { surumNo: true } }))._max.surumNo ?? 0) + 1;
        const s = await this.prisma.isAkisiSurumu.create({
            data: {
                akis: kod, surumNo, durum: dogrudan ? SURUM.ONAYLI : SURUM.ONAYDA, ayar: JSON.stringify(ayar), acikKayitlar: dto.acikKayitlar, yururluk, gerekce: dto.gerekce, hazirlayanId: user.id,
                ...(dogrudan && { kararVerenId: user.id, kararTarihi: simdi }),
            },
        }).catch(e => { throw e?.code === 'P2002' ? new ConflictException('Bu akışı az önce başka biri değiştirdi. Sayfayı yenileyin.') : e; });
        await this.logla(akis, `İş akışı ${dogrudan ? 'değiştirildi' : 'değişikliği onaya gönderildi'}`, `${surumNo}. sürüm. ${farklar.map(f => `${f.ad}: ${f.eski} yerine ${f.yeni}`).join(', ')}. Yürürlük: ${tarihYaz(yururluk)}${dto.acikKayitlar ? ', açık kayıtlar dahil' : ''}. Gerekçe: ${dto.gerekce}`);
        if (dogrudan) await akisAyarlariniOku(this.prisma);
        else for (const k of await this.digerOnaylayanlar(akis, user)) await this.haberVer(k.id, akis, 'İş akışı değişikliği onayınızı bekliyor', `${akis.tanim.ad}: ${dto.gerekce}`);
        return { id: s.id, dogrudan };
    }

    private async surum(id: string, user: any): Promise<{ s: IsAkisiSurumu; akis: KayitliAkis }> {
        const s = await this.prisma.isAkisiSurumu.findUnique({ where: { id } });
        if (!s) throw new NotFoundException('Sürüm bulunamadı.');
        return { s, akis: this.bul(s.akis, user) };
    }

    async onayla(id: string, user: any) {
        const { s, akis } = await this.surum(id, user), simdi = new Date();
        if (!yetkiliMi(user, this.onaylayan(akis))) throw new ForbiddenException('Bu değişikliği onaylama yetkiniz yok.');
        if (s.hazirlayanId === user.id && await this.onayGerekir(akis, user)) throw new ForbiddenException('Hazırladığınız değişikliği başka bir yetkili onaylar.');
        // Hazırlanırken uygun olan rol bu arada boşalmış ya da pasife alınmış olabilir.
        this.denetle(akis, this.ayari(s), this.ayari(s), await this.roller());
        const { count } = await this.prisma.isAkisiSurumu.updateMany({ where: { id, durum: SURUM.ONAYDA }, data: { durum: SURUM.ONAYLI, yururluk: s.yururluk > simdi ? s.yururluk : simdi, kararVerenId: user.id, kararTarihi: simdi } });
        if (!count) throw new ConflictException('Bu değişiklik daha önce sonuçlandırılmış.');
        await akisAyarlariniOku(this.prisma);
        await this.logla(akis, 'İş akışı değişikliği onaylandı', `${s.surumNo}. sürüm.`);
        if (s.hazirlayanId !== user.id) await this.haberVer(s.hazirlayanId, akis, 'İş akışı değişikliğiniz onaylandı', `${akis.tanim.ad}, ${s.surumNo}. sürüm.`);
        return { success: true };
    }

    /** Onaylayan geri çevirir, hazırlayan geri çeker. Onaylanmış ama yürürlük günü gelmemiş sürüm de geri çekilir. */
    async geriCevir(id: string, gerekce: string, user: any) {
        const { s, akis } = await this.surum(id, user), simdi = new Date(), gelecekte = s.durum === SURUM.ONAYLI && s.yururluk > simdi;
        const cekme = gelecekte || s.hazirlayanId === user.id;
        if (!cekme && !yetkiliMi(user, this.onaylayan(akis))) throw new ForbiddenException('Bu değişikliği yalnızca hazırlayan ya da onaylayan kapatabilir.');
        const { count } = await this.prisma.isAkisiSurumu.updateMany({
            where: { id, OR: [{ durum: SURUM.ONAYDA }, { durum: SURUM.ONAYLI, yururluk: { gt: simdi } }] }, data: { durum: cekme ? SURUM.GERI_CEKILDI : SURUM.GERI_CEVRILDI, kararNotu: gerekce, kararVerenId: user.id, kararTarihi: simdi },
        });
        if (!count) throw new ConflictException('Bu değişiklik daha önce sonuçlandırılmış ya da yürürlüğe girmiş.');
        if (gelecekte) await akisAyarlariniOku(this.prisma);
        await this.logla(akis, `İş akışı değişikliği ${cekme ? 'geri çekildi' : 'geri çevrildi'}`, `${s.surumNo}. sürüm. Gerekçe: ${gerekce}`);
        if (s.hazirlayanId !== user.id) await this.haberVer(s.hazirlayanId, akis, `İş akışı değişikliğiniz ${cekme ? 'geri çekildi' : 'geri çevrildi'}`, gerekce);
        return { success: true };
    }

    private haberVer = (userId: string, { tanim }: KayitliAkis, title: string, description: string) =>
        this.bildirimler.create({ userId, title, description, type: 'info', category: 'Ayarlar', module: tanim.modul, link: `/settings/workflows/${tanim.kod}?tab=surumler` }).catch(() => undefined);
    private logla = ({ tanim }: KayitliAkis, action: string, details: string) =>
        this.kayitlar.createLog({ action, details: `${tanim.ad}: ${details}`, targetType: AKIS_KAYDI[tanim.modul], targetId: tanim.kod });
}
/** İşlem kaydı, akışın modülünün kayıtlarında görünür. */
const AKIS_KAYDI: Record<AkisModulu, string> = { audit: 'IsAkisiAudit', control: 'IsAkisiControl', risk: 'IsAkisiRisk', sanction: 'IsAkisiSanction' };
