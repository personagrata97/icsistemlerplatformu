import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, SanctionList } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { readdir, readFile, stat } from 'fs/promises';
import { extname, join } from 'path';
import { sifreCoz, sifrele } from '../common/field-crypto';
import { validateUploadedFileSecurity } from '../common/file-security.validator';
import { JobProgressService } from '../common/job-progress.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { NotificationService } from '../common/notification/notification.service';
import { buildPaginatedResponse, PaginationParams, parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { yuklenenDosyaAdi } from '../common/yuklenen-dosya';
import { adiSadelestir, kimligiSadelestir, tcknGecerli } from './ad-eslestirme';
import { KurumIciKayitDto } from './sanction.dto';
import { kayitOzeti, KaynakKaydi, kaynagiBul, listeyiOku, MASAK_YAPTIRIMLARI, OkunanListe, YAPTIRIM_KAYNAKLARI, YaptirimKaynagi } from './yaptirim-dosyalari';
import { acik, maskele, TaramaSonucu, YaptirimTaramaService } from './yaptirim-tarama.service';
import { aramaKosulu } from '../common/arama';

export const KURUM_ICI = 'INTERNAL_BLACK_LIST';
export const LISTE_UZANTILARI = ['.xml', '.json', '.xlsx', '.xls', '.csv'];
export const LISTE_BOYUTU = 100 * 1024 * 1024;
const PARCA = 500;
const ORNEK = 10;
/** Listedeki kayıtların bu orandan fazlası bir seferde çıkıyorsa dosya eksik olabilir; yükleyenin onayı istenir. */
const OLAGAN_CIKIS = 0.1;
const LISTELER = [
    { kod: 'MASAK_6415_7262', ad: 'MASAK Listesi', kaynakUrl: 'Resmî Gazete, MASAK' },
    { kod: 'UN_SECURITY_COUNCIL', ad: 'BM Güvenlik Konseyi Listesi', kaynakUrl: 'Birleşmiş Milletler' },
    { kod: 'OFAC_SDN', ad: 'OFAC Listesi', kaynakUrl: 'ABD Hazine Bakanlığı' },
    { kod: 'EU_CONSOLIDATED', ad: 'Avrupa Birliği Listesi', kaynakUrl: 'Avrupa Komisyonu' },
    { kod: KURUM_ICI, ad: 'Kurum İçi Liste', kaynakUrl: 'Kurum' },
];
const SIRALAMA = ['adSoyad', 'tur', 'listeyeGirisTarihi', 'kararNo', 'created_at'];
const adet = (n: number) => n.toLocaleString('tr-TR');
const gunu = (t: string | null) => (t ? new Date(`${t}T00:00:00Z`) : null);

export interface ListeRaporu {
    kod: string; ad: string; dosyaAdi: string; yayinTarihi: string | null; kayitSayisi: number; mevcut: number;
    eklenen: number; cikan: number; degisen: number; ornekler: { eklenen: string[]; cikan: string[]; degisen: string[] };
    /** Yüklemeden önce onaylanacak olağan dışı durumlar */
    uyarilar: string[];
}
export interface ListeYuklemeSonucu extends ListeRaporu { tarama: TaramaSonucu | null }
interface Fark { rapor: ListeRaporu; liste: SanctionList; ozet: string; yeniler: KaynakKaydi[]; degisenler: { id: string; kimlik: boolean; kayit: KaynakKaydi }[]; cikanlar: string[] }

const satir = (k: KaynakKaydi) => ({
    tur: k.tur, adSoyad: k.ad, normalizedAd: [k.ad, ...k.digerAdlar.map(a => a.ad)].map(adiSadelestir).filter(Boolean).join(' | '),
    takmaAdlar: k.digerAdlar.length ? JSON.stringify(k.digerAdlar) : null, dogumTarihleri: k.dogumTarihleri.length ? JSON.stringify(k.dogumTarihleri) : null,
    kimlikler: k.kimlikler.length ? JSON.stringify(k.kimlikler) : null, uyruk: k.uyruk, kararNo: k.kararNo, aciklama: k.aciklama, listeyeGirisTarihi: gunu(k.listeyeGiris), ozet: kayitOzeti(k),
});

@Injectable()
export class YaptirimListesiService {
    private readonly logger = new Logger(YaptirimListesiService.name);
    private suren = false;

    constructor(
        private readonly prisma: PrismaService, private readonly tarama: YaptirimTaramaService, private readonly kayitlar: AuditLogService,
        private readonly bildirimler: NotificationService, private readonly isler: JobProgressService,
    ) { }

    // ------------------------------------------------------------ Listeler

    async listeler() {
        const kayitli = new Set((await this.prisma.sanctionList.findMany({ select: { kod: true } })).map(l => l.kod));
        for (const l of LISTELER) if (!kayitli.has(l.kod)) await this.prisma.sanctionList.upsert({ where: { kod: l.kod }, create: l, update: {} });
        const satirlar = await this.prisma.sanctionList.findMany({ include: { _count: { select: { entities: { where: { cikarilmaTarihi: null } } } }, guncellemeler: { orderBy: { created_at: 'desc' }, take: 1 } } });
        const eskimeGunu = Number((await this.prisma.sanctionParameter.findUnique({ where: { kod: 'listeEskimeUyariGun' } }))?.deger) || 7;
        const sira = (kod: string) => LISTELER.findIndex(l => l.kod === kod);
        return satirlar.sort((a, b) => sira(a.kod) - sira(b.kod)).map(l => {
            const resmi = l.kod !== KURUM_ICI;
            const son = l.guncellemeler[0];
            const yuklu = resmi ? !!l.sonGuncelleme && l._count.entities > 0 : true;
            return {
                id: l.id, kod: l.kod, ad: l.ad, kaynak: l.kaynakUrl, resmi, aktif: l.aktif, kayitSayisi: l._count.entities, sonGuncelleme: l.sonGuncelleme, yayinTarihi: son?.yayinTarihi ?? null,
                durum: !yuklu ? 'YUKLENMEDI' : resmi && Date.now() - l.sonGuncelleme!.getTime() > eskimeGunu * 86400000 ? 'ESKI' : 'GUNCEL',
            };
        });
    }

    async kayitlariGetir(kod: string, sorgu: PaginationParams & { search?: string; tur?: string }) {
        const { page, pageSize, skip, take } = parsePaginationParams(sorgu);
        const ara = sorgu.search?.trim();
        const sade = ara ? adiSadelestir(ara) : '';
        const where: Prisma.SanctionEntityWhereInput = {
            list: { kod }, cikarilmaTarihi: null, ...(sorgu.tur ? { tur: sorgu.tur } : {}),
            ...(ara ? { OR: [...(sade ? [{ normalizedAd: { contains: sade } }] : []), ...aramaKosulu(ara, ['takmaAdlar', 'kararNo', 'aciklama']).OR, ...(/\d{5}/.test(ara) && kod !== KURUM_ICI ? [{ kimlikler: { contains: kimligiSadelestir(ara) } }] : [])] } : {}),
        };
        const alan = SIRALAMA.includes(sorgu.sortBy ?? '') ? sorgu.sortBy! : 'adSoyad';
        const [toplam, satirlar] = await Promise.all([
            this.prisma.sanctionEntity.count({ where }),
            this.prisma.sanctionEntity.findMany({ where, orderBy: [{ [alan]: sorgu.sortDir === 'desc' ? 'desc' : 'asc' }, { id: 'asc' }], skip, take }),
        ]);
        const dizi = (json: string | null) => (json ? JSON.parse(json) : []);
        return buildPaginatedResponse(satirlar.map(s => ({
            id: s.id, tur: s.tur, adSoyad: s.adSoyad, digerAdlar: dizi(s.takmaAdlar).map((a: { ad: string }) => a.ad), dogumTarihleri: dizi(s.dogumTarihleri), kimlikler: kod === KURUM_ICI ? dizi(acik(s.kimlikler)).map(maskele) : dizi(s.kimlikler),
            uyruk: s.uyruk, kararNo: s.kararNo, aciklama: s.aciklama, listeyeGirisTarihi: s.listeyeGirisTarihi, ekleyen: s.ekleyen, created_at: s.created_at,
        })), toplam, page, pageSize);
    }

    async gecmis(kod: string) {
        return this.prisma.sanctionListUpdate.findMany({
            where: { list: { kod } }, orderBy: { created_at: 'desc' }, take: 100,
            select: { id: true, dosyaAdi: true, yayinTarihi: true, kayitSayisi: true, eklenen: true, cikan: true, degisen: true, yukleyen: true, created_at: true },
        });
    }

    // ------------------------------------------------------------ Dosyadan yükleme

    private dosya(file: Express.Multer.File | undefined) {
        if (!file) throw new BadRequestException('Dosya yüklenmedi.');
        validateUploadedFileSecurity(file, LISTE_UZANTILARI);
        return { icerik: file.buffer, ad: yuklenenDosyaAdi(file) };
    }

    async incele(file: Express.Multer.File | undefined): Promise<ListeRaporu> {
        const { icerik, ad } = this.dosya(file);
        return (await this.karsilastir(kaynagiBul(icerik), icerik, ad)).rapor;
    }

    async yukle(file: Express.Multer.File | undefined, onay: boolean, kullanici: { id: string; displayName: string }, isNo?: string): Promise<ListeYuklemeSonucu> {
        const { icerik, ad } = this.dosya(file);
        if (isNo) this.isler.start(isNo, kullanici.id, 'Yaptırım listesi yükleme', 'Dosya okunuyor');
        try {
            const sonuc = await this.isle(kaynagiBul(icerik), icerik, ad, kullanici.displayName, onay, isNo);
            this.isler.complete(isNo, `${sonuc.ad} yüklendi.`);
            return sonuc;
        } catch (e) {
            this.isler.fail(isNo, e instanceof BadRequestException || e instanceof ConflictException ? e.message : 'Liste yüklenemedi.');
            throw e;
        }
    }

    private async karsilastir(kaynak: YaptirimKaynagi, icerik: Buffer, dosyaAdi: string): Promise<Fark> {
        await this.listeler();
        const okunan: OkunanListe = listeyiOku(kaynak, icerik, dosyaAdi);
        const liste = await this.prisma.sanctionList.findUniqueOrThrow({ where: { kod: kaynak.kod } });
        const eskiler = await this.prisma.sanctionEntity.findMany({
            where: { listId: liste.id }, select: { id: true, kaynakNo: true, adSoyad: true, ozet: true, cikarilmaTarihi: true, takmaAdlar: true, dogumTarihleri: true, kimlikler: true },
        });
        const eskiNo = new Map(eskiler.map(e => [e.kaynakNo, e]));
        const yeniler: KaynakKaydi[] = [], degisenler: Fark['degisenler'] = [];
        for (const k of okunan.kayitlar) {
            const eski = eskiNo.get(k.kaynakNo);
            if (!eski) { yeniler.push(k); continue; }
            const y = satir(k);
            if (eski.ozet === y.ozet && !eski.cikarilmaTarihi) continue;
            degisenler.push({ id: eski.id, kayit: k, kimlik: !!eski.cikarilmaTarihi || eski.adSoyad !== y.adSoyad || eski.takmaAdlar !== y.takmaAdlar || eski.dogumTarihleri !== y.dogumTarihleri || eski.kimlikler !== y.kimlikler });
        }
        const gelen = new Set(okunan.kayitlar.map(k => k.kaynakNo));
        const cikan = eskiler.filter(e => !e.cikarilmaTarihi && !gelen.has(e.kaynakNo));
        const mevcut = eskiler.filter(e => !e.cikarilmaTarihi).length;
        const son = await this.prisma.sanctionListUpdate.findFirst({ where: { listId: liste.id }, orderBy: { created_at: 'desc' } });
        const yayin = gunu(okunan.yayinTarihi);
        const uyarilar: string[] = [];
        if (son && cikan.length > mevcut * OLAGAN_CIKIS) uyarilar.push(`Listedeki ${adet(mevcut)} kaydın ${adet(cikan.length)} tanesi bu dosyada yok. Dosya eksik olabilir.`);
        if (yayin && son?.yayinTarihi && yayin < son.yayinTarihi) uyarilar.push('Bu dosyanın yayın tarihi, yüklü listeninkinden eski.');
        return {
            liste, ozet: createHash('sha256').update(icerik).digest('hex'), yeniler, degisenler, cikanlar: cikan.map(c => c.id),
            rapor: {
                kod: kaynak.kod, ad: liste.ad, dosyaAdi, yayinTarihi: okunan.yayinTarihi, kayitSayisi: okunan.kayitlar.length, mevcut, eklenen: yeniler.length, cikan: cikan.length, degisen: degisenler.length, uyarilar,
                ornekler: { eklenen: yeniler.slice(0, ORNEK).map(k => k.ad), cikan: cikan.slice(0, ORNEK).map(k => k.adSoyad), degisen: degisenler.slice(0, ORNEK).map(d => d.kayit.ad) },
            },
        };
    }

    /** Listeyi tek işlemde değiştirir, sonra yalnızca yeni ve kimliği değişen kayıtları bütün müşterilere karşı tarar. */
    private async isle(kaynak: YaptirimKaynagi, icerik: Buffer, dosyaAdi: string, yukleyen: string, onay: boolean, isNo?: string): Promise<ListeYuklemeSonucu> {
        if (this.suren) throw new ConflictException('Başka bir liste yüklemesi sürüyor; bitince yeniden deneyin.');
        this.suren = true;
        try {
            const { rapor, liste, ozet, yeniler, degisenler, cikanlar } = await this.karsilastir(kaynak, icerik, dosyaAdi);
            if (rapor.uyarilar.length && !onay) throw new BadRequestException(`${rapor.uyarilar.join(' ')} Yüklemek için onay verin.`);
            this.isler.update(isNo, { percent: 25, stage: 'Kayıtlar yazılıyor' });
            const simdi = new Date();
            const eklenecek = yeniler.map(k => ({ id: randomUUID(), listId: liste.id, kaynakNo: k.kaynakNo, kimlikDegisimi: simdi, ...satir(k) }));
            const kalkan = await this.prisma.$transaction(async tx => {
                for (let i = 0; i < eklenecek.length; i += PARCA) await tx.sanctionEntity.createMany({ data: eklenecek.slice(i, i + PARCA) });
                for (const d of degisenler) await tx.sanctionEntity.update({ where: { id: d.id }, data: { ...satir(d.kayit), cikarilmaTarihi: null, ...(d.kimlik ? { kimlikDegisimi: simdi } : {}) } });
                // Listeden çıkan kayıt, eşleşme kararı verilmişse geçmiş için saklanır; ötekiler silinir.
                let eslesmesiOlan = 0;
                for (let i = 0; i < cikanlar.length; i += PARCA) {
                    const parca = { in: cikanlar.slice(i, i + PARCA) };
                    await tx.sanctionEntity.deleteMany({ where: { id: parca, matches: { none: {} } } });
                    await tx.sanctionEntity.updateMany({ where: { id: parca }, data: { cikarilmaTarihi: simdi } });
                    eslesmesiOlan += await tx.sanctionMatch.count({ where: { entityId: parca, durum: { not: 'YANLIS_ESLESME' } } });
                }
                await tx.sanctionListUpdate.create({ data: { listId: liste.id, dosyaAdi, dosyaOzeti: ozet, yayinTarihi: gunu(rapor.yayinTarihi), kayitSayisi: rapor.kayitSayisi, eklenen: rapor.eklenen, cikan: rapor.cikan, degisen: rapor.degisen, yukleyen } });
                await tx.sanctionList.update({ where: { id: liste.id }, data: { sonGuncelleme: simdi } });
                return eslesmesiOlan;
            }, { timeout: 300000, maxWait: 10000 });
            await this.kayitlar.createLog({
                user: yukleyen, action: 'Yaptırım listesi yüklendi', targetType: 'SanctionList', targetId: liste.id,
                details: `${liste.ad}, "${dosyaAdi}": ${adet(rapor.kayitSayisi)} kayıt; ${adet(rapor.eklenen)} eklendi, ${adet(rapor.cikan)} çıktı, ${adet(rapor.degisen)} değişti.${rapor.uyarilar.length ? ` Onaylanan uyarı: ${rapor.uyarilar.join(' ')}` : ''}`,
            });
            if (kalkan) {
                await this.bildirimler.notifyByPermission('SANCTION:MATCH_DECIDE', {
                    title: 'Eşleşen kayıt listeden çıktı', type: 'warning', module: 'sanction', link: '/sanction/results',
                    description: `${liste.ad} güncellendi; ${adet(kalkan)} eşleşmenin dayandığı kayıt artık listede yok.`,
                });
            }
            this.isler.update(isNo, { percent: 70, stage: 'Müşteriler yeni kayıtlara karşı taranıyor' });
            const taranacak = [...eklenecek.map(k => k.id), ...degisenler.filter(d => d.kimlik).map(d => d.id)];
            return { ...rapor, tarama: taranacak.length ? await this.tarama.tara(yukleyen, 'LISTE_GUNCELLEME', { kayitlar: taranacak }) : null };
        } finally {
            this.suren = false;
        }
    }

    // ------------------------------------------------------------ Kaynağından ya da klasörden

    /** IT'nin belirlediği klasöre konan dosyaları, izin verilmişse listelerin resmî adreslerini okur. Olağan dışı değişiklik yüklenmez, haber verilir. */
    async otomatikAl(): Promise<void> {
        const sorunlar: string[] = [];
        const dene = async (ad: string, is: () => Promise<{ kaynak: YaptirimKaynagi; icerik: Buffer; dosyaAdi: string } | null>) => {
            try {
                const d = await is();
                if (!d) return;
                const ozet = createHash('sha256').update(d.icerik).digest('hex');
                if (await this.prisma.sanctionListUpdate.count({ where: { list: { kod: d.kaynak.kod }, dosyaOzeti: ozet } })) return;
                await this.isle(d.kaynak, d.icerik, d.dosyaAdi, 'Zamanlanmış görev', false);
            } catch (e) {
                this.logger.error(`${ad} alınamadı`, e as Error);
                sorunlar.push(`${ad}: ${e instanceof BadRequestException ? e.message : 'kaynağa ulaşılamadı.'}`);
            }
        };
        const klasor = process.env.YAPTIRIM_KLASORU;
        if (klasor) for (const ad of await this.klasordekiler(klasor)) await dene(ad, async () => { const icerik = await readFile(join(klasor, ad)); return { kaynak: kaynagiBul(icerik), icerik, dosyaAdi: ad }; });
        const izin = (await this.prisma.sanctionParameter.findUnique({ where: { kod: 'listeOtomatikAl' } }))?.deger === '1';
        if (izin) for (const kaynak of YAPTIRIM_KAYNAKLARI) await dene(LISTELER.find(l => l.kod === kaynak.kod)!.ad, () => this.indir(kaynak));
        if (sorunlar.length) {
            await this.bildirimler.notifyByPermission('SANCTION:LIST_UPDATE', { title: 'Yaptırım listesi alınamadı', type: 'error', module: 'sanction', link: '/sanction/lists', description: sorunlar.join(' ').slice(0, 900) });
        }
    }

    /** Klasördeki dosyalar, eskiden yeniye; daha önce yüklenen dosya içeriğinden tanınır ve atlanır. */
    private async klasordekiler(klasor: string): Promise<string[]> {
        const adlar = await readdir(klasor).catch(e => { this.logger.error('Yaptırım listesi klasörü okunamadı', e as Error); return [] as string[]; });
        const dosyalar = await Promise.all(adlar.filter(a => LISTE_UZANTILARI.includes(extname(a).toLowerCase())).map(async ad => ({ ad, bilgi: await stat(join(klasor, ad)) })));
        return dosyalar.filter(d => d.bilgi.isFile() && d.bilgi.size <= LISTE_BOYUTU).sort((a, b) => Math.max(a.bilgi.mtimeMs, a.bilgi.ctimeMs) - Math.max(b.bilgi.mtimeMs, b.bilgi.ctimeMs)).map(d => d.ad);
    }

    private async indir(kaynak: YaptirimKaynagi) {
        const al = async (secenek: RequestInit = {}) => {
            const yanit = await fetch(kaynak.adres, { ...secenek, signal: AbortSignal.timeout(240000) });
            if (!yanit.ok) throw new Error(`${kaynak.kod}: ${yanit.status}`);
            const icerik = Buffer.from(await yanit.arrayBuffer());
            if (icerik.length > LISTE_BOYUTU) throw new Error(`${kaynak.kod}: dosya çok büyük`);
            return icerik;
        };
        const gun = new Date().toISOString().slice(0, 10);
        if (kaynak.kod !== 'MASAK_6415_7262') return { kaynak, icerik: await al(), dosyaAdi: `${kaynak.kod} ${gun}.xml` };
        const cevaplar = [];
        for (const yaptirim of MASAK_YAPTIRIMLARI) {
            const c = JSON.parse((await al({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ad: '', uyruk: '', orgut: '', yaptirim }) })).toString('utf8'));
            // Dört türden biri boş gelirse o türdeki herkes listeden çıkmış sayılırdı.
            if (!Array.isArray(c?.data) || !c.data.length) throw new Error(`MASAK sorgusu boş döndü: ${yaptirim}`);
            cevaplar.push({ data: c.data });
        }
        return { kaynak, icerik: Buffer.from(JSON.stringify(cevaplar)), dosyaAdi: `MASAK ${gun}.json` };
    }

    // ------------------------------------------------------------ Kurum içi liste

    async kurumIciEkle(dto: KurumIciKayitDto, ekleyen: string) {
        const kimlik = kimligiSadelestir(dto.kimlikNo);
        if (/^\d{11}$/.test(kimlik) && !tcknGecerli(kimlik)) throw new BadRequestException('TCKN geçerli değil.');
        await this.listeler();
        const liste = await this.prisma.sanctionList.findUniqueOrThrow({ where: { kod: KURUM_ICI } });
        const simdi = new Date();
        const id = randomUUID();
        const dogum = dto.dogumTarihi?.slice(0, 10);
        const ayniAd = await this.prisma.sanctionEntity.findMany({ where: { listId: liste.id, cikarilmaTarihi: null, normalizedAd: adiSadelestir(dto.adSoyad) }, select: { kimlikler: true } });
        const kimligi = (sifreli: string | null) => (sifreli ? JSON.parse(sifreCoz(sifreli) ?? '[]')[0] ?? '' : '');
        if (ayniAd.some(k => kimligi(k.kimlikler) === kimlik)) throw new BadRequestException('Bu kişi ya da kuruluş listede var.');
        await this.prisma.$transaction([
            this.prisma.sanctionEntity.create({
                data: {
                    id, kaynakNo: id, listId: liste.id, tur: dto.tur, adSoyad: dto.adSoyad, normalizedAd: adiSadelestir(dto.adSoyad), kimlikler: kimlik ? sifrele(JSON.stringify([kimlik])) : null,
                    dogumTarihleri: dogum ? JSON.stringify([dogum]) : null, aciklama: dto.gerekce, ekleyen, listeyeGirisTarihi: simdi, kimlikDegisimi: simdi,
                },
            }),
            this.prisma.sanctionList.update({ where: { id: liste.id }, data: { sonGuncelleme: simdi } }),
        ]);
        await this.kayitlar.createLog({ user: ekleyen, action: 'Kurum içi listeye kayıt eklendi', targetType: 'SanctionEntity', targetId: id, details: `${dto.adSoyad}. Gerekçe: ${dto.gerekce}` });
        return { id, tarama: await this.tarama.tara(ekleyen, 'LISTE_GUNCELLEME', { kayitlar: [id] }) };
    }

    async kurumIciCikar(id: string, gerekce: string, cikaran: string) {
        const kayit = await this.prisma.sanctionEntity.findFirst({ where: { id, list: { kod: KURUM_ICI }, cikarilmaTarihi: null } });
        if (!kayit) throw new NotFoundException('Kayıt bulunamadı.');
        const simdi = new Date();
        await this.prisma.$transaction([
            this.prisma.sanctionEntity.update({ where: { id }, data: { cikarilmaTarihi: simdi } }),
            this.prisma.sanctionList.update({ where: { id: kayit.listId }, data: { sonGuncelleme: simdi } }),
        ]);
        await this.kayitlar.createLog({ user: cikaran, action: 'Kurum içi listeden kayıt çıkarıldı', targetType: 'SanctionEntity', targetId: id, details: `${kayit.adSoyad}. Gerekçe: ${gerekce}` });
        return { id };
    }
}
