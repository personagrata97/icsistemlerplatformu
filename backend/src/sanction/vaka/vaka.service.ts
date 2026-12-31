import { ekDurumu, ekOnayIster } from '../../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../../common/akis-ayari/ilerleme';
import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { MasakUyari, MasakVaka, Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../../auth/permission.util';
import { aramaKosulu } from '../../common/arama';
import { sifrele, sifreCoz } from '../../common/field-crypto';
import { gunAnahtari, isGunuEkle, isGunuFarki } from '../../common/is-gunu';
import { KanitBilgisiDto } from '../../common/kanit/kanit.dto';
import { KanitService } from '../../common/kanit/kanit.service';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { NotificationService } from '../../common/notification/notification.service';
import { NumaraService } from '../../common/numara/numara.service';
import { buildPaginatedResponse, parsePaginationParams } from '../../common/pagination.util';
import { PrismaService } from '../../common/prisma.service';
import { tarihYaz } from '../../common/tarih';
import { belgeyiSakla, dosyayiSakla, saklananDosya, saklananDosyayiSil } from '../../common/yuklenen-dosya';
import { ayarlariOku } from '../tarama-ayarlari';
import { musteriKunyesi } from '../musteri-kunyesi';
import { acik } from '../yaptirim-tarama.service';
import { bildirimBelgesi } from './bildirim-belgesi';
import { BildirimDosyasi, BOS_DOSYA, COKLU_ISLEM, dosyaSorunlari, dosyayiTemizle, ERTELEME, Satir, TEK_ISLEM } from './bildirim-formu';
import { ODEME_UYARILARI, Senaryo, SENARYOLAR, tutarYaz } from './senaryolar';
import { KARAR, KARAR_ADI, VAKA, VAKA_ACIK, VAKA_ADI, VAKA_ISLEMLERI, vakaAkisi, VakaBaglami, VakaIslemi } from './vaka-akisi';
import { BildirimDto, BildirimDuzeltmeDto, DosyaDto, gecerliTipler, OneriDto, SupheDto, VakaBilgisiDto, VakaIslemDto, VakaKarariDto, VakaListesiDto } from './vaka.dto';

export const VAKA_KANITI = 'MASAK_VAKASI';
const KLASOR = 'masak';
export const KAYNAK_ADI: Record<string, string> = { SENARYO: 'Tarama', YAPTIRIM: 'Yaptırım eşleşmesi', INCELEME: 'Müşteri incelemesi', IC_BILDIRIM: 'Çalışan bildirimi', ELLE: 'Elle açıldı' };
/** Vakayı görebilenler: inceleyen ve karar veren. Modülü görmek yetmez; bildirimin varlığı da gizlidir. */
export const vakaGorur = (user: any) => yetkiliMi(user, 'SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE');
/** Kalan iş günü bu sayıya inince süre yaklaşıyor sayılır */
const YAKLASAN = 2;

export interface YeniUyari { kaynak: string; anahtar: string; konu: string; musteriId: string | null; aciklama: string; senaryo?: Senaryo; tutar?: number | null; tarih?: Date | null; olusturanId?: string | null }
type VakaVerisi = Prisma.MasakVakaUncheckedUpdateManyInput;

/**
 * Şüpheli işlem vakaları. Açıklama, not ve bildirim dosyası şifreli saklanır. Bildirimlerde ve işlem kayıtlarında
 * müşteri, tutar ya da gerekçe yazmaz: vakanın varlığını yalnızca vakayı görebilenler bilir.
 */
@Injectable()
export class VakaService implements OnModuleInit {
    constructor(
        private prisma: PrismaService, private kayitlar: AuditLogService, private bildirimler: NotificationService, private kanitlar: KanitService, private numaralar: NumaraService,
    ) { }

    onModuleInit() {
        akisBagla('SUPHELI_ISLEM', {
            targetType: 'MasakVaka', gizli: true, notYaz: (vakaId, islem, not, yazanId) => this.prisma.masakNot.create({ data: { vakaId, islem, metin: sifrele(not)!, yazanId } }),
            oku: async id => { const v = await this.bul(id); return { baglam: await this.baglam(v, 0), ad: v.no, link: `/sanction/cases/${id}` }; },
            bekleyenler: durumlar => this.prisma.masakVaka.findMany({ where: { durum: { in: durumlar } }, select: { id: true, durum: true, created_at: true } }),
        });
        const acikMi = async (id: string) => VAKA_ACIK.includes((await this.prisma.masakVaka.findUnique({ where: { id }, select: { durum: true } }))?.durum ?? '');
        this.kanitlar.kaynakTanimla(VAKA_KANITI, {
            klasor: KLASOR, kararYetkisi: 'SANCTION:CASE_DECIDE', gorur: async (_id, user) => vakaGorur(user), silinebilir: acikMi,
            kayit: async id => {
                const v = await this.prisma.masakVaka.findUnique({ where: { id }, select: { no: true } });
                return v && { tur: 'MasakVaka', id, ad: `${v.no} numaralı vaka`, module: 'sanction', adres: () => `/sanction/cases/${id}` };
            },
            kararEngeli: async () => 'Vaka belgesi ayrıca onaylanmaz.',
        });
    }

    // ------------------------------------------------------------ Uyarılar

    /**
     * Uyarıları vakalara yerleştirir: aynı müşterinin açık vakası varsa ona eklenir, yoksa yeni vaka açılır.
     * Bildirilmiş ya da kapanmış vakaya uyarı eklenmez. Daha önce işlenmiş uyarı atlanır.
     */
    async uyariEkle(uyarilar: YeniUyari[]): Promise<{ yeniUyari: number; yeniVaka: number; vakaIds: string[] }> {
        const islenen = new Set<string>();
        for (let i = 0; i < uyarilar.length; i += 500) {
            const bulunan = await this.prisma.masakUyari.findMany({ where: { kaynakAnahtari: { in: uyarilar.slice(i, i + 500).map(u => u.anahtar) } }, select: { kaynakAnahtari: true } });
            bulunan.forEach(b => islenen.add(b.kaynakAnahtari));
        }
        const gruplar = new Map<string, YeniUyari[]>();
        for (const u of uyarilar) {
            if (islenen.has(u.anahtar)) continue;
            islenen.add(u.anahtar);
            const grup = u.musteriId ?? `:${u.anahtar}`;
            gruplar.set(grup, [...(gruplar.get(grup) ?? []), u]);
        }
        let yeniUyari = 0, yeniVaka = 0;
        const vakaIds: string[] = [];
        for (const grup of gruplar.values()) {
            const [ilk] = grup;
            const acikVaka = ilk.musteriId ? await this.prisma.masakVaka.findFirst({ where: { musteriId: ilk.musteriId, durum: { in: VAKA_ACIK } }, orderBy: { created_at: 'desc' } }) : null;
            const satirlar = grup.map(u => ({ kaynak: u.kaynak, senaryo: u.senaryo ?? null, kaynakAnahtari: u.anahtar, aciklama: sifrele(u.aciklama)!, tutar: u.tutar ?? null, islemTarihi: u.tarih ?? null, olusturanId: u.olusturanId ?? null }));
            const tipler = [...new Set([...tipleriOku(acikVaka?.tipler), ...grup.flatMap(u => (u.senaryo ? SENARYOLAR[u.senaryo].tipler : []))])];
            if (acikVaka) {
                await this.prisma.masakUyari.createMany({ data: satirlar.map(s => ({ ...s, vakaId: acikVaka.id })) });
                // Karara sunulmuş vakanın tipleri, kararı veren kişinin gördüğü gibi kalır.
                if (acikVaka.durum === VAKA.INCELEMEDE) await this.prisma.masakVaka.updateMany({ where: { id: acikVaka.id, durum: VAKA.INCELEMEDE }, data: { tipler: JSON.stringify(tipler) } });
                await this.kayitlar.createLog({ action: 'Vakaya uyarı eklendi', details: `${acikVaka.no}: ${grup.length} uyarı.`, targetType: 'MasakVaka', targetId: acikVaka.id });
                vakaIds.push(acikVaka.id);
            } else {
                const no = await this.numaralar.sonraki('SUPHELI_ISLEM');
                const v = await this.prisma.masakVaka.create({ data: { no, konu: ilk.konu, musteriId: ilk.musteriId, tipler: JSON.stringify(tipler), uyarilar: { create: satirlar } } });
                await this.kayitlar.createLog({ action: 'Vaka açıldı', details: no, targetType: 'MasakVaka', targetId: v.id });
                vakaIds.push(v.id);
                yeniVaka++;
            }
            yeniUyari += grup.length;
        }
        return { yeniUyari, yeniVaka, vakaIds };
    }

    /** Elle açılan vaka ve çalışan bildirimi. Çalışana vaka numarası verilmez; ne olduğu yalnızca vakayı görebilenlerce bilinir. */
    async supheEkle(dto: SupheDto, kaynak: 'ELLE' | 'IC_BILDIRIM', user: any): Promise<string> {
        const musteri = dto.musteriNo ? await this.prisma.musteri.findUnique({ where: { musteri_id: dto.musteriNo }, select: { musteri_id: true, ad_soyad: true } }) : null;
        if (dto.musteriNo && !musteri && kaynak === 'ELLE') throw new BadRequestException('Bu numarada müşteri bulunamadı. Müşteri değilse numara alanını boş bırakın.');
        if (dto.islemTarihi && dto.islemTarihi.slice(0, 10) > gunAnahtari(new Date())) throw new BadRequestException('İşlem tarihi ileri bir gün olamaz.');
        // Kayıtta olmayan numara çalışana söylenmez, açıklamaya yazılır; böylece müşteri numarası sorgulanamaz.
        const aciklama = dto.musteriNo && !musteri ? `${dto.aciklama}\nYazılan müşteri no: ${dto.musteriNo} (kayıtlarda yok)` : dto.aciklama;
        const { vakaIds: [id] } = await this.uyariEkle([{
            kaynak, anahtar: `${kaynak}-${user.id}-${Date.now()}`, konu: musteri?.ad_soyad ?? dto.konu, musteriId: musteri?.musteri_id ?? null, aciklama,
            tutar: dto.tutar, tarih: dto.islemTarihi ? new Date(dto.islemTarihi) : null, olusturanId: user.id,
        }]);
        await this.isBildir(id, user.id);
        return id;
    }

    /** Yeni iş bildirimi. Metin bilerek geneldir: bildirim ekranını yandaki kişi de görebilir. */
    async isBildir(vakaId: string | null, haric?: string | null, yetkiler: ('SANCTION:CASE_WORK' | 'SANCTION:CASE_DECIDE')[] = ['SANCTION:CASE_WORK', 'SANCTION:CASE_DECIDE'], metin = 'Bekleyen işiniz var.', onemli = true) {
        const kisiler = await this.prisma.user.findMany({ where: { AND: [etkinYetkili(...yetkiler), haric ? { id: { not: haric } } : {}] }, select: { id: true } });
        await Promise.allSettled(kisiler.map(k => this.kisiyeBildir(k.id, vakaId, metin, onemli)));
    }

    private kisiyeBildir(userId: string, vakaId: string | null, description: string, onemli = true) {
        return this.bildirimler.create({ userId, title: 'MASAK Uyum', description, type: onemli ? 'warning' : 'info', module: 'sanction', link: vakaId ? `/sanction/cases/${vakaId}` : '/sanction/cases' });
    }

    // ------------------------------------------------------------ Liste ve kayıt

    private sure(v: Pick<MasakVaka, 'durum' | 'supheTarihi' | 'created_at'>, gun: number) {
        if (!VAKA_ACIK.includes(v.durum)) return null;
        const sonGun = isGunuEkle(v.supheTarihi ?? v.created_at, gun), kalan = isGunuFarki(new Date(), new Date(sonGun));
        return { sonGun, kalan, durum: kalan < 0 ? 'GECIKTI' : kalan <= YAKLASAN ? 'YAKLASIYOR' : 'NORMAL' };
    }

    /** Bildirim süresi işleyen vakalar, kalan süreleriyle */
    async suresiIsleyenler() {
        const gun = (await ayarlariOku(this.prisma)).sayi('bildirimSuresi');
        const vakalar = await this.prisma.masakVaka.findMany({ where: { durum: { in: VAKA_ACIK } }, select: { id: true, durum: true, supheTarihi: true, created_at: true, sorumluId: true } });
        return vakalar.map(v => ({ ...v, sure: this.sure(v, gun)! }));
    }

    async listele(f: VakaListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const bol = (x?: string) => (x ?? '').split(',').filter(Boolean);
        const [durumlar, kaynaklar, sureler, sorumlular] = [bol(f.durum), bol(f.kaynak), bol(f.sure), bol(f.sorumlu)];
        const [ayar, acikVakalar] = await Promise.all([ayarlariOku(this.prisma), this.suresiIsleyenler()]);
        const where: Prisma.MasakVakaWhereInput = {
            AND: [
                durumlar.length ? { durum: { in: durumlar } } : {}, kaynaklar.length ? { uyarilar: { some: { kaynak: { in: kaynaklar } } } } : {}, sorumlular.length ? { OR: [{ sorumluId: { in: sorumlular } }, ...(sorumlular.includes('YOK') ? [{ sorumluId: null }] : [])] } : {},
                sureler.length ? { id: { in: acikVakalar.filter(v => sureler.includes(v.sure.durum)).map(v => v.id) } } : {}, aramaKosulu(f.ara, ['no', 'konu', 'bildirimNo']),
            ],
        };
        const [items, total, gruplar] = await Promise.all([
            this.prisma.masakVaka.findMany({
                where, skip, take, orderBy: [{ [f.sortBy ?? 'created_at']: f.sortDir ?? 'desc' }, { id: 'asc' }],
                select: { id: true, no: true, konu: true, durum: true, supheTarihi: true, sorumluId: true, ilkVakaId: true, bildirimTarihi: true, created_at: true, uyarilar: { select: { kaynak: true, senaryo: true, tutar: true }, orderBy: { created_at: 'desc' } } },
            }),
            this.prisma.masakVaka.count({ where }), this.prisma.masakVaka.groupBy({ by: ['durum'], _count: true }),
        ]);
        const adlar = await this.adlar(items.map(v => v.sorumluId)), say = (...d: string[]) => gruplar.filter(g => d.includes(g.durum)).reduce((t, g) => t + g._count, 0);
        return {
            ...buildPaginatedResponse(items.map(({ uyarilar, ...v }) => ({
                ...v, sorumlu: adlar.get(v.sorumluId ?? '') ?? null, sure: this.sure(v, ayar.sayi('bildirimSuresi')), uyariSayisi: uyarilar.length,
                nedenler: [...new Set(uyarilar.map(uyariAdi))], tutar: Math.max(0, ...uyarilar.map(u => Number(u.tutar) || 0)) || null,
            })), total, page, pageSize),
            ozet: {
                incelemede: say(VAKA.INCELEMEDE), kararda: say(VAKA.KARARDA), hazirlikta: say(VAKA.HAZIRLIK, VAKA.HAZIR), bildirilen: say(VAKA.BILDIRILDI),
                yaklasan: acikVakalar.filter(v => v.sure.durum === 'YAKLASIYOR').length, geciken: acikVakalar.filter(v => v.sure.durum === 'GECIKTI').length,
            },
            sorumlular: await this.calisanlar(),
        };
    }

    /** Vakaya sorumlu olabilecekler */
    calisanlar() {
        return this.prisma.user.findMany({ where: etkinYetkili('SANCTION:CASE_WORK'), select: { id: true, displayName: true, title: true }, orderBy: { displayName: 'asc' } });
    }

    private async adlar(idler: (string | null | undefined)[]) {
        const kisiler = await this.prisma.user.findMany({ where: { id: { in: [...new Set(idler.filter((x): x is string => !!x))] } }, select: { id: true, displayName: true, title: true } });
        return new Map(kisiler.map(k => [k.id, k]));
    }

    private async bul(id: string): Promise<MasakVaka> {
        const v = await this.prisma.masakVaka.findUnique({ where: { id } });
        if (!v) throw new NotFoundException('Vaka bulunamadı.');
        return v;
    }

    private dosyasi = (v: Pick<MasakVaka, 'dosya'>): BildirimDosyasi => {
        const metin = sifreCoz(v.dosya);
        if (!metin) return BOS_DOSYA;
        try { return dosyayiTemizle(JSON.parse(metin)); } catch { throw new ConflictException('Bildirim dosyası okunamadı. Şifreleme anahtarı değişmiş olabilir.'); }
    };

    private async sorunlar(v: MasakVaka) {
        if (![VAKA.HAZIRLIK, VAKA.HAZIR].includes(v.durum as any)) return [];
        const d = this.dosyasi(v), sade = (m: string) => m.replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
        const [otekiler, belge] = await Promise.all([
            this.prisma.masakVaka.findMany({ where: { id: { not: v.id }, dosya: { not: null }, durum: { in: [VAKA.HAZIR, VAKA.BILDIRILDI] } }, select: { no: true, dosya: true } }),
            this.prisma.evidence.count({ where: { kaynakTuru: VAKA_KANITI, kaynakId: v.id } }),
        ]);
        const metin = sade(d.aciklama);
        const ayni = metin ? otekiler.find(o => { try { return sade(JSON.parse(sifreCoz(o.dosya) ?? '{}').aciklama ?? '') === metin; } catch { return false; } }) : undefined;
        return dosyaSorunlari(d, { ayniMetin: ayni?.no ?? null, belgeVar: belge > 0, bugun: gunAnahtari(new Date()) });
    }

    private async baglam(v: MasakVaka, eksik: number): Promise<VakaBaglami> {
        return {
            durum: v.durum, ek: await ekDurumu(this.prisma, 'SUPHELI_ISLEM', v), onerenId: v.onerenId, eksik,
            baskaYetkili: (await this.prisma.user.count({ where: { AND: [etkinYetkili('SANCTION:CASE_DECIDE'), { id: { not: v.onerenId ?? '' } }] } })) > 0,
        };
    }

    /** Senaryo başına açılan vaka ve bildirime dönüşen vaka sayısı; hangi senaryonun işe yaradığı buradan görülür. */
    async senaryoSonuclari() {
        const uyarilar = await this.prisma.masakUyari.findMany({ where: { senaryo: { not: null } }, select: { senaryo: true, vakaId: true, vaka: { select: { durum: true } } }, distinct: ['senaryo', 'vakaId'] });
        return Object.entries(SENARYOLAR).map(([kod, { ad }]) => {
            const v = uyarilar.filter(u => u.senaryo === kod), sayi = (...d: string[]) => v.filter(u => d.includes(u.vaka.durum)).length;
            return { kod, ad, vaka: v.length, suren: sayi(...VAKA_ACIK), bildirilen: sayi(VAKA.BILDIRILDI), bildirilmeyen: sayi(VAKA.KAPANDI) };
        });
    }

    async getir(id: string, user: any) {
        const v = await this.bul(id);
        const [uyarilar, notlar, belgeler, history, ayar, sorunlar, musteri, digerleri] = await Promise.all([
            this.prisma.masakUyari.findMany({ where: { vakaId: id }, orderBy: { created_at: 'desc' } }), this.prisma.masakNot.findMany({ where: { vakaId: id }, orderBy: { created_at: 'desc' } }),
            this.kanitlar.kaynaginKanitlari(VAKA_KANITI, [id]), this.kayitlar.getHistory({ targetType: 'MasakVaka', targetId: id }, true), ayarlariOku(this.prisma), this.sorunlar(v),
            musteriKunyesi(this.prisma, v.musteriId),
            this.prisma.masakVaka.findMany({
                where: { id: { not: id }, OR: [...(v.musteriId ? [{ musteriId: v.musteriId }] : []), { ilkVakaId: v.ilkVakaId ?? id }, { id: v.ilkVakaId ?? '' }] },
                select: { id: true, no: true, durum: true, karar: true, bildirimTarihi: true, kararTarihi: true, created_at: true, ilkVakaId: true }, orderBy: { created_at: 'desc' },
            }),
        ]);
        const adlar = await this.adlar([v.sorumluId, v.onerenId, v.kararVerenId, v.hazirlayanId, v.bildirenId, ...uyarilar.map(u => u.olusturanId), ...notlar.map(n => n.yazanId)]);
        const kisi = (x: string | null) => (x ? adlar.get(x) ?? null : null);
        const { dosya: _dosya, alindi, belge, tipler, ...alanlar } = v;
        return {
            ...alanlar, tipler: tipleriOku(tipler), alindiVar: !!alindi, belgeVar: !!belge, sorumlu: kisi(v.sorumluId), oneren: kisi(v.onerenId), kararVeren: kisi(v.kararVerenId), hazirlayan: kisi(v.hazirlayanId), bildiren: kisi(v.bildirenId),
            sure: this.sure(v, ayar.sayi('bildirimSuresi')), bildirimSuresi: ayar.sayi('bildirimSuresi'), kurulusKodu: ayar.metin('kurulusKodu') || null,
            ertelemeSonu: v.erteleme && v.bildirimTarihi ? isGunuEkle(v.bildirimTarihi, ayar.sayi('ertelemeSuresi')) : null,
            ilkVaka: digerleri.find(d => d.id === v.ilkVakaId) ?? null, digerleri, musteri, belgeler, history, sorunlar,
            uyarilar: uyarilar.map(u => ({ id: u.id, ad: uyariAdi(u), kaynak: KAYNAK_ADI[u.kaynak] ?? u.kaynak, aciklama: sifreCoz(u.aciklama), tutar: u.tutar === null ? null : Number(u.tutar), islemTarihi: u.islemTarihi, olusturan: kisi(u.olusturanId), created_at: u.created_at })),
            notlar: notlar.map(n => ({ id: n.id, islem: n.islem ? VAKA_ISLEMLERI[n.islem as VakaIslemi]?.kayit ?? n.islem : null, metin: sifreCoz(n.metin), yazan: kisi(n.yazanId), created_at: n.created_at })),
            dosya: v.dosya || [VAKA.HAZIRLIK, VAKA.HAZIR, VAKA.BILDIRILDI].includes(v.durum as any) ? this.dosyasi(v) : null, olgular: v.durum === VAKA.HAZIRLIK ? this.olgular(v, uyarilar, musteri) : null,
            calisabilir: yetkiliMi(user, 'SANCTION:CASE_WORK'), acik: VAKA_ACIK.includes(v.durum), sorumlular: await this.calisanlar(),
            islemler: vakaAkisi.sunulan(await this.baglam(v, sorunlar.filter(s => s.engel).length), user, null),
        };
    }

    /** Açıklamaya eklenebilecek, yalnızca kayıtlardaki olguları sıralayan metin. Yorum ve sonuç içermez; onu inceleyen yazar. */
    private olgular(v: MasakVaka, uyarilar: MasakUyari[], m: Awaited<ReturnType<typeof musteriKunyesi>>): string {
        const satirlar = [...uyarilar].reverse().map(u => `- ${[tarihYaz(u.islemTarihi), sifreCoz(u.aciklama)].filter(Boolean).join(': ')}`);
        const sozlesmeler = (m?.sozlesmeler ?? []).map(s => `- ${s.sozlesme_id}: ${tarihYaz(s.baslangic_tarihi)} tarihinde ${tutarYaz(s.toplam_tutar)}${s.fesihTalepTarihi ? `, fesih talebi ${tarihYaz(s.fesihTalepTarihi)}` : ''}${s.teslim_tarihi_gerceklesen ? `, tahsisat ${tarihYaz(s.teslim_tarihi_gerceklesen)}` : ''}${s.devirler.map(d => `, devir ${tarihYaz(d.tarih)} (${d.devredenAd ?? 'bildirilmemiş'} → ${d.devralanAd ?? 'bildirilmemiş'})`).join('')}`);
        return [`Hakkında bildirimde bulunulan: ${v.konu}`, sozlesmeler.length ? `Sözleşmeleri:\n${sozlesmeler.join('\n')}` : null, satirlar.length ? `Tespitler:\n${satirlar.join('\n')}` : null].filter(Boolean).join('\n\n');
    }

    /** Karar verildiğinde dosyanın bilinen alanları doldurulur; bilinmeyen alan boş kalır, tahmin yazılmaz. */
    private async ilkDosya(v: MasakVaka): Promise<BildirimDosyasi> {
        const [m, uyarilar, ilk] = await Promise.all([musteriKunyesi(this.prisma, v.musteriId), this.prisma.masakUyari.findMany({ where: { vakaId: v.id }, orderBy: { islemTarihi: 'asc' } }), v.ilkVakaId ? this.prisma.masakVaka.findUnique({ where: { id: v.ilkVakaId } }) : null]);
        const eski = ilk?.dosya ? this.dosyasi(ilk) : BOS_DOSYA;
        const adParcalari = v.konu.trim().split(/\s+/), gun = (d: Date | null | undefined) => (d ? gunAnahtari(d) : null), turk = m?.uyruk?.toUpperCase() === 'TR';
        const kisiler: Satir[] = eski.kisiler.length || m?.musteriTuru !== 'GERCEK' ? eski.kisiler : [{
            ad: adParcalari.slice(0, -1).join(' ') || v.konu, soyad: adParcalari.length > 1 ? adParcalari[adParcalari.length - 1] : null, uyruk: turk ? 'Türkiye Cumhuriyeti' : m.uyruk,
            tckn: turk ? m.tckn : null, vkn: m.vergiNo, yabanciKimlikNo: turk ? null : m.pasaportNo ?? m.tckn, dogumTarihi: gun(m.dogumTarihi),
        }];
        const kuruluslar: Satir[] = eski.kuruluslar.length || m?.musteriTuru !== 'TUZEL' ? eski.kuruluslar : [{ unvan: v.konu, vkn: m.vergiNo }];
        // Aynı ödeme birden çok nedenle uyarı üretmiş olabilir; forma bir kez girer.
        const gorulen = new Set<string>(), hareketNo = (u: MasakUyari) => (ODEME_UYARILARI[u.senaryo as Senaryo] === 'TEK' ? u.kaynakAnahtari.replace(/^(IBAN|YABANCI)-/, '') : u.kaynakAnahtari);
        const islemler: Satir[] = uyarilar.filter(u => ODEME_UYARILARI[u.senaryo as Senaryo] && !gorulen.has(hareketNo(u)) && gorulen.add(hareketNo(u))).map(u => {
            const coklu = ODEME_UYARILARI[u.senaryo as Senaryo] === 'TOPLAM', tutar = Number(u.tutar);
            return { durum: 'Gerçekleşmiş', cesit: coklu ? COKLU_ISLEM : TEK_ISLEM, tarih: coklu ? null : gun(u.islemTarihi), bitis: coklu ? gun(u.islemTarihi) : null, paraBirimi: 'TRY', tutar, tutarTl: tutar };
        });
        return dosyayiTemizle({ genel: { kategori: eski.genel.kategori, orgut: eski.genel.orgut }, kisiler, kuruluslar, islemler, kategoriler: eski.kategoriler, aciklama: '' });
    }

    // ------------------------------------------------------------ Akış

    private async denetle(id: string, islem: VakaIslemi, user: any, not?: string) {
        const v = await this.bul(id);
        const eksik = islem === 'TAMAMLA' ? (await this.sorunlar(v)).filter(s => s.engel).length : 0;
        return { v, not: vakaAkisi.denetle(islem, await this.baglam(v, eksik), user, null, not, 'Vaka') };
    }

    async bilgiDuzenle(id: string, dto: VakaBilgisiDto, user: any) {
        const { v } = await this.denetle(id, 'BILGI_DUZENLE', user);
        if (v.durum !== VAKA.INCELEMEDE && (gunu(dto.supheTarihi) !== gunu(v.supheTarihi) || dto.konu !== v.konu)) throw new BadRequestException('Karara sunulan vakada yalnızca sorumlu ve işlem tipleri değişir. Ad ya da tarih için vakayı incelemeye geri alın.');
        if (v.musteriId && dto.konu !== v.konu) throw new BadRequestException('Müşterinin adı kaynak sistemden gelir, buradan değişmez.');
        if (dto.sorumluId && !(await this.calisanlar()).some(k => k.id === dto.sorumluId)) throw new BadRequestException('Seçilen kişi şüpheli işlem inceleyemiyor.');
        await this.yaz(v, 'BILGI_DUZENLE', user, { konu: dto.konu, sorumluId: dto.sorumluId || null, supheTarihi: this.supheGunu(dto.supheTarihi), tipler: JSON.stringify(gecerliTipler(dto.tipler)) });
        if (dto.sorumluId && dto.sorumluId !== v.sorumluId && dto.sorumluId !== user.id) await this.kisiyeBildir(dto.sorumluId, id, 'Size bir iş atandı.');
        return this.getir(id, user);
    }

    private supheGunu(tarih?: string | null) {
        if (!tarih) return null;
        if (tarih.slice(0, 10) > gunAnahtari(new Date())) throw new BadRequestException('Şüphenin oluştuğu gün ileri bir gün olamaz.');
        return new Date(tarih.slice(0, 10));
    }

    async oner(id: string, dto: OneriDto, user: any) {
        const { v } = await this.denetle(id, 'ONER', user);
        await this.yaz(v, 'ONER', user, { durum: VAKA.KARARDA, oneri: dto.oneri, onerenId: user.id, oneriTarihi: new Date(), supheTarihi: this.supheGunu(dto.supheTarihi), tipler: JSON.stringify(gecerliTipler(dto.tipler)), sorumluId: v.sorumluId ?? user.id }, `${KARAR_ADI[dto.oneri]}.\n${dto.gerekce}`);
        if (!ekOnayIster('SUPHELI_ISLEM', 'KARAR_VER', v.created_at)) await this.isBildir(id, user.id, ['SANCTION:CASE_DECIDE']);
        return this.getir(id, user);
    }

    async karar(id: string, dto: VakaKarariDto, user: any) {
        const { v } = await this.denetle(id, 'KARAR_VER', user);
        const bildir = dto.karar === KARAR.BILDIRILSIN;
        await this.yaz(v, 'KARAR_VER', user, {
            durum: bildir ? VAKA.HAZIRLIK : VAKA.KAPANDI, karar: dto.karar, kararVerenId: user.id, kararTarihi: new Date(), ...(bildir && !v.dosya ? { dosya: sifrele(JSON.stringify(await this.ilkDosya(v))) } : {}),
        }, `${KARAR_ADI[dto.karar]}.\n${dto.gerekce}`);
        await this.ilgiliye(v, user);
        return this.getir(id, user);
    }

    async islem(id: string, { islem, not }: VakaIslemDto, user: any) {
        const ad = islem as VakaIslemi;
        const { v, not: metin } = await this.denetle(id, ad, user, not);
        const incelemeye = { durum: VAKA.INCELEMEDE, oneri: null, onerenId: null, oneriTarihi: null, karar: null, kararVerenId: null, kararTarihi: null, hazirlayanId: null, hazirTarihi: null } as const;
        if (ad === 'ONERIYI_GERI_CEK') await this.yaz(v, ad, user, incelemeye);
        else if (ad === 'IADE_ET' || ad === 'KARARI_GERI_AL') {
            await this.yaz(v, ad, user, incelemeye, metin!);
            await this.ilgiliye(v, user);
        } else if (ad === 'TAMAMLA') {
            await this.yaz(v, ad, user, { durum: VAKA.HAZIR, hazirlayanId: user.id, hazirTarihi: new Date(), erteleme: this.dosyasi(v).genel.aciliyet === ERTELEME });
            await this.isBildir(id, user.id, ['SANCTION:CASE_DECIDE']);
        } else if (ad === 'DUZELTMEYE_AL') {
            await this.yaz(v, ad, user, { durum: VAKA.HAZIRLIK, hazirlayanId: null, hazirTarihi: null });
        } else if (ad === 'YENIDEN_AC') {
            // Süre, şüphenin yeniden oluştuğu bugünden sayılır; inceleyen gerekirse düzeltir.
            await this.yaz(v, ad, user, { ...incelemeye, supheTarihi: new Date(gunAnahtari(new Date())) }, metin!);
            await this.isBildir(id, user.id, ['SANCTION:CASE_WORK']);
        } else if (ad === 'EK_BILDIRIM') return { id: await this.ekBildirim(v, metin!, user) };
        else throw new BadRequestException('Bu işlem kendi penceresinden yapılır.');
        return { id };
    }

    /** Bildirilmiş vaka değişmez; yeni bilgi ayrı vakada incelenir ve ek bildirim her zaman ilk bildirime bağlanır. */
    private async ekBildirim(v: MasakVaka, neden: string, user: any): Promise<string> {
        const ilkVakaId = v.ilkVakaId ?? v.id;
        const acikVaka = await this.prisma.masakVaka.findFirst({ where: { durum: { in: VAKA_ACIK }, OR: [{ ilkVakaId }, ...(v.musteriId ? [{ musteriId: v.musteriId }] : [])] }, select: { no: true } });
        if (acikVaka) throw new ConflictException(`Bu kişi hakkında açık vaka var: ${acikVaka.no}. Yeni bilgiyi o vakaya ekleyin.`);
        const no = await this.numaralar.sonraki('SUPHELI_ISLEM');
        const yeni = await this.prisma.masakVaka.create({
            data: {
                no, konu: v.konu, musteriId: v.musteriId, ilkVakaId, sorumluId: user.id, tipler: v.tipler,
                uyarilar: { create: { kaynak: 'ELLE', kaynakAnahtari: `EK-${v.id}-${Date.now()}`, aciklama: sifrele(neden)!, olusturanId: user.id } },
            },
        });
        await this.kayitlar.createLog({ action: VAKA_ISLEMLERI.EK_BILDIRIM.kayit, details: `${v.no} için ${no} açıldı.`, targetType: 'MasakVaka', targetId: yeni.id });
        return yeni.id;
    }

    /** Vaka işi yapanlardan sorumlusuna, yoksa öneriyi yapana haber verir. */
    private async ilgiliye(v: MasakVaka, user: any) {
        const kisiler = [...new Set([v.sorumluId, v.onerenId])].filter((x): x is string => !!x && x !== user.id);
        await Promise.allSettled(kisiler.map(k => this.kisiyeBildir(k, v.id, 'Bekleyen işiniz var.')));
    }

    /** Durum bu sırada değiştiyse yazmaz. Gerekçe yalnızca vakanın notlarında, şifreli durur. */
    private async yaz(v: MasakVaka, islem: VakaIslemi, user: any, data: VakaVerisi, gerekce?: string) {
        const { count } = await this.prisma.masakVaka.updateMany({ where: { id: v.id, durum: v.durum, updated_at: v.updated_at }, data });
        if (!count) throw new ConflictException('Vaka bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        if (gerekce) await this.prisma.masakNot.create({ data: { vakaId: v.id, islem, metin: sifrele(gerekce)!, yazanId: user.id } });
        await this.kayitlar.createLog({ action: VAKA_ISLEMLERI[islem].kayit, details: `${v.no}${data.durum && data.durum !== v.durum ? `: ${VAKA_ADI[v.durum]} → ${VAKA_ADI[data.durum as string]}` : ''}`, targetType: 'MasakVaka', targetId: v.id });
        await akisIlerledi('SUPHELI_ISLEM', v.id);
    }

    async notEkle(id: string, metin: string, user: any) {
        const v = await this.bul(id);
        await this.prisma.masakNot.create({ data: { vakaId: id, metin: sifrele(metin)!, yazanId: user.id } });
        await this.kayitlar.createLog({ action: 'Vakaya not eklendi', details: v.no, targetType: 'MasakVaka', targetId: id });
        return { success: true };
    }

    async belgeEkle(id: string, dosya: Express.Multer.File, bilgi: KanitBilgisiDto, user: any) {
        const v = await this.bul(id);
        if (!VAKA_ACIK.includes(v.durum)) throw new ConflictException('Sonuçlanan vakaya belge eklenmez.');
        const k = await this.kanitlar.ekle(VAKA_KANITI, id, dosya, bilgi, user);
        await this.kayitlar.createLog({ action: 'Vakaya belge eklendi', details: v.no, targetType: 'MasakVaka', targetId: id });
        return { id: k.id };
    }

    // ------------------------------------------------------------ Bildirim

    async dosyaKaydet(id: string, { dosya, surum }: DosyaDto, user: any) {
        const v = await this.bul(id);
        if (v.durum !== VAKA.HAZIRLIK) throw new ConflictException('Bildirim dosyası yalnızca hazırlanırken değişir.');
        if (v.updated_at.getTime() !== new Date(surum).getTime()) throw new ConflictException('Dosyayı bu sırada başka biri kaydetti. Yazdıklarınızı kopyalayıp sayfayı yenileyin.');
        const { count } = await this.prisma.masakVaka.updateMany({ where: { id, durum: v.durum, updated_at: v.updated_at }, data: { dosya: sifrele(JSON.stringify(dosyayiTemizle(dosya))) } });
        if (!count) throw new ConflictException('Dosyayı bu sırada başka biri kaydetti. Yazdıklarınızı kopyalayıp sayfayı yenileyin.');
        await this.kayitlar.createLog({ action: 'Bildirim dosyası kaydedildi', details: v.no, targetType: 'MasakVaka', targetId: id });
        return this.getir(id, user);
    }

    private bildirimGunu(v: MasakVaka, tarih: string) {
        const gun = tarih.slice(0, 10);
        if (gun > gunAnahtari(new Date())) throw new BadRequestException('Bildirim tarihi ileri bir gün olamaz.');
        if (v.kararTarihi && gun < gunAnahtari(v.kararTarihi)) throw new BadRequestException('Bildirim tarihi, bildirim kararından önce olamaz.');
        return new Date(gun);
    }

    async bildirimKaydet(id: string, dto: BildirimDto, alindi: Express.Multer.File | undefined, user: any) {
        const { v } = await this.denetle(id, 'BILDIRIMI_KAYDET', user);
        const bildirimTarihi = this.bildirimGunu(v, dto.tarih);
        if (!alindi) throw new BadRequestException('MASAK.Online’dan aldığınız alındı belgesini ekleyin.');
        const saklanan = dosyayiSakla(alindi, KLASOR, ['.pdf', '.png', '.jpg', '.jpeg']);
        let belge: string | null = null;
        try {
            belge = await belgeyiSakla((await this.belge({ ...v, bildirimTarihi, bildirimNo: dto.bildirimNo })).icerik, KLASOR, '.pdf');
            await this.yaz(v, 'BILDIRIMI_KAYDET', user, { durum: VAKA.BILDIRILDI, bildirimTarihi, bildirimNo: dto.bildirimNo, bildirenId: user.id, alindi: saklanan.dosya, alindiAdi: saklanan.ad, belge });
        } catch (e) {
            for (const d of [saklanan.dosya, belge]) saklananDosyayiSil(KLASOR, d);
            throw e;
        }
        await this.ilgiliye(v, user);
        return this.getir(id, user);
    }

    /** Yanlış yazılmış numara ya da yanlış yüklenmiş alındı düzeltilir. Önceki alındı silinmez, vakanın belgelerine geçer. */
    async bildirimDuzelt(id: string, dto: BildirimDuzeltmeDto, alindi: Express.Multer.File | undefined, user: any) {
        const { v } = await this.denetle(id, 'BILDIRIMI_DUZELT', user);
        const bildirimTarihi = this.bildirimGunu(v, dto.tarih);
        const saklanan = alindi ? dosyayiSakla(alindi, KLASOR, ['.pdf', '.png', '.jpg', '.jpeg']) : null;
        try {
            await this.yaz(v, 'BILDIRIMI_DUZELT', user, { bildirimTarihi, bildirimNo: dto.bildirimNo, ...(saklanan && { alindi: saklanan.dosya, alindiAdi: saklanan.ad }) }, dto.gerekce);
        } catch (e) {
            saklananDosyayiSil(KLASOR, saklanan?.dosya);
            throw e;
        }
        if (saklanan && v.alindi) await this.prisma.evidence.create({ data: { kaynakTuru: VAKA_KANITI, kaynakId: id, dosyaId: v.alindi, ad: v.alindiAdi ?? 'Önceki alındı', aciklama: 'Yenisiyle değiştirilen alındı belgesi', kanitTuru: 'Belge', yukleyenId: v.bildirenId ?? user.id } });
        return this.getir(id, user);
    }

    async alindiDosyasi(id: string) {
        const v = await this.bul(id), yol = saklananDosya(KLASOR, v.alindi);
        if (!yol) throw new NotFoundException('Alındı belgesi bulunamadı.');
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: `${v.no}: alındı belgesi`, targetType: 'MasakVaka', targetId: id });
        return { yol, ad: v.alindiAdi ?? 'Alındı.pdf' };
    }

    private async belge(v: MasakVaka) {
        const [ayar, ilk, adlar, belgeler] = await Promise.all([
            ayarlariOku(this.prisma), v.ilkVakaId ? this.prisma.masakVaka.findUnique({ where: { id: v.ilkVakaId }, select: { no: true, bildirimNo: true } }) : null, this.adlar([v.hazirlayanId, v.kararVerenId]),
            this.kanitlar.kaynaginKanitlari(VAKA_KANITI, [v.id]),
        ]);
        return bildirimBelgesi({
            no: v.no, dosya: this.dosyasi(v), ilk, kurulusKodu: ayar.metin('kurulusKodu') || null, bildirimTarihi: v.bildirimTarihi, bildirimNo: v.bildirimNo, taslak: v.durum === VAKA.HAZIRLIK,
            hazirlayan: adlar.get(v.hazirlayanId ?? '')?.displayName ?? null, kararVeren: adlar.get(v.kararVerenId ?? '')?.displayName ?? null, belgeler: belgeler.map(b => b.ad),
        });
    }

    /** Bildirilmiş dosyanın o günkü nüshası, öncesinde güncel hali */
    async bildirimPdf(id: string): Promise<{ yol: string; ad: string } | { icerik: Buffer; ad: string; bicim: 'pdf' }> {
        const v = await this.bul(id);
        if (!v.dosya || ![VAKA.HAZIRLIK, VAKA.HAZIR, VAKA.BILDIRILDI].includes(v.durum as any)) throw new ConflictException('Bu vakanın bildirim dosyası yok.');
        const yol = saklananDosya(KLASOR, v.belge), ad = `Şüpheli İşlem Bildirimi ${v.no}`;
        const sonuc = yol ? { yol, ad: `${ad}.pdf` } : { ...(await this.belge(v)), ad, bicim: 'pdf' as const };
        await this.kayitlar.createLog({ action: 'BELGE_İNDİRİLDİ', details: `${v.no}: bildirim dosyası`, targetType: 'MasakVaka', targetId: id });
        return sonuc;
    }
}

const gunu = (t: string | Date | null | undefined) => (t ? new Date(t).toISOString().slice(0, 10) : null);
const tipleriOku = (metin?: string | null): string[] => { try { return metin ? JSON.parse(metin) : []; } catch { return []; } };
export const uyariAdi = (u: { kaynak: string; senaryo: string | null }) => SENARYOLAR[u.senaryo as Senaryo]?.ad ?? KAYNAK_ADI[u.kaynak] ?? u.kaynak;
