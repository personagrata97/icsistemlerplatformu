import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { anahtarliOzet, sifreCoz, sifrele, SIFRE_COZULEMEDI } from '../common/field-crypto';
import { validateUploadedFileSecurity } from '../common/file-security.validator';
import { JobProgressService } from '../common/job-progress.service';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { sablonYaz, tabloSatirlariniOku } from '../common/spreadsheet.util';
import { yuklenenDosyaAdi } from '../common/yuklenen-dosya';
import { IncelemeService } from '../sanction/inceleme/inceleme.service';
import { MasakService } from '../sanction/masak.service';
import { YaptirimTaramaService } from '../sanction/yaptirim-tarama.service';
import { kesinAlan, sade } from '../common/sutun-tanima';
import { FinansalVeriService, gunBasi } from './finansal-veri.service';
import { DosyaEslesmesiDto } from './gosterge.dto';
import { GostergeService } from './gosterge.service';
import { baslikPuani, CIKIS_TURLERI, Cozum, DosyaRaporu, dosyayiCozumle, Satir, satirlariEle, VERI_SETLERI } from './veri-setleri';

export const VERI_UZANTILARI = ['.xlsx', '.xls', '.csv'];
const PARCA = 200;
const kimlikOzeti = (no: string) => anahtarliOzet('musteri-kimlik', no);

/** Boş gelen alanlar kayıtlı bilgiyi silmesin diye yazılacak veriden çıkarılır. */
const dolular = <T extends object>(veri: T): Partial<T> => Object.fromEntries(Object.entries(veri).filter(([, d]) => d !== null && d !== undefined)) as Partial<T>;
const gun = (d: string | null | undefined) => (d ? gunBasi(d) : null);

const elleSecilen = ({ tur, sutunlar }: DosyaRaporu) => {
    const ad = (alan: string | null) => VERI_SETLERI.find(s => s.tur === tur)?.sutunlar.find(s => s.alan === alan)?.ad ?? 'okunmadı';
    const liste = sutunlar.filter(s => s.nasil === 'SECILEN').map(s => `${s.baslik} (${ad(s.alan)})`);
    return liste.length ? ` Elle eşleştirilen sütunlar: ${liste.join(', ')}.` : '';
};

/** Dosyadaki sütun adı → alan; boş alan "okunmasın" demektir. */
function secimleriCoz(metin?: string | null): Record<string, string> | undefined {
    if (!metin) return undefined;
    let secimler: unknown;
    try { secimler = JSON.parse(metin); } catch { secimler = null; }
    if (!secimler || typeof secimler !== 'object' || Array.isArray(secimler) || Object.values(secimler).some(d => typeof d !== 'string')) throw new BadRequestException('Sütun seçimleri geçersiz.');
    return Object.assign(Object.create(null), secimler);
}

interface Kullanici { id: string; displayName: string }
export interface YuklemeSonucu extends DosyaRaporu {
    yuklenen: number;
    ileti: string;
    /** Şüpheli işlem taramasının sonucu bilerek yer almaz; yalnızca uyum ekibi görür. */
    tarama?: { musteri: number; eslesme: number };
    uyarilar: string[];
}

/** Müşteri, sözleşme, devir, ödeme, likidite ve bilanço verisinin dosyadan yüklenmesi */
@Injectable()
export class VeriYuklemeService implements OnModuleInit {
    private readonly logger = new Logger(VeriYuklemeService.name);
    private suren = false;

    constructor(
        private prisma: PrismaService, private finansal: FinansalVeriService, private gostergeler: GostergeService, private kayitlar: AuditLogService,
        private isler: JobProgressService, private yaptirim: YaptirimTaramaService, private masak: MasakService, private incelemeler: IncelemeService,
    ) { }

    /** Eskiden açık yazılmış kimlik numaraları şifrelenir. */
    async onModuleInit() {
        const eskiler = await this.prisma.musteri.findMany({ where: { kimlikOzeti: null, OR: [{ tckn: { not: null } }, { vergiNo: { not: null } }] }, select: { musteri_id: true, tckn: true, vergiNo: true } });
        for (const m of eskiler) {
            const [tckn, vergiNo] = [sifreCoz(m.tckn), sifreCoz(m.vergiNo)];
            const no = [vergiNo, tckn].find(x => x && x !== SIFRE_COZULEMEDI);
            if (!no || tckn === SIFRE_COZULEMEDI || vergiNo === SIFRE_COZULEMEDI) continue;
            await this.prisma.musteri.update({ where: { musteri_id: m.musteri_id }, data: { tckn: sifrele(tckn), vergiNo: sifrele(vergiNo), kimlikOzeti: kimlikOzeti(no) } });
        }
    }

    // ------------------------------------------------------------ Şablon ve ön inceleme

    setler() {
        return VERI_SETLERI.map(({ tur, ad, aciklama, sutunlar }) => ({ tur, ad, aciklama, sutunlar: sutunlar.map(s => ({ alan: s.alan, ad: s.ad, zorunlu: !!s.zorunlu, aciklama: s.aciklama })) }));
    }

    sablon(tur: string): { ad: string; icerik: Buffer } {
        const set = VERI_SETLERI.find(s => s.tur === tur);
        if (!set) throw new NotFoundException('Şablon bulunamadı.');
        return { ad: `${set.ad} Şablonu.xlsx`, icerik: sablonYaz(set.ad, set.sutunlar.map(s => ({ ad: s.ad, ornek: s.ornek, aciklama: `${s.zorunlu ? 'Zorunlu. ' : ''}${s.aciklama}` }))) };
    }

    private async oku(file: Express.Multer.File | undefined, secim: DosyaEslesmesiDto) {
        if (!file) throw new BadRequestException('Dosya yüklenmedi.');
        validateUploadedFileSecurity(file, VERI_UZANTILARI);
        const ad = yuklenenDosyaAdi(file);
        const cozum = dosyayiCozumle(tabloSatirlariniOku(file.buffer, ad, baslikPuani), {
            tur: secim.tur ?? undefined, secilen: secimleriCoz(secim.sutunlar), kayitli: await this.prisma.sutunSecimi.findMany({ select: { tur: true, baslik: true, alan: true } }),
        });
        return { ad, ...(cozum.rapor.tur === 'ODEME' || cozum.rapor.tur === 'DEVIR' ? await this.sozlesmesizleriEle(cozum) : cozum) };
    }

    /** Sözleşmesi bulunmayan ya da başka sözleşmede kayıtlı hareket yüklenmez. */
    private async sozlesmesizleriEle(cozum: Cozum): Promise<Cozum> {
        const bulunanlar = new Set<string>();
        const kayitli = new Map<string, string>();
        for (let i = 0; i < cozum.kayitlar.length; i += PARCA) {
            const parca = cozum.kayitlar.slice(i, i + PARCA);
            const [sozlesmeler, hareketler] = await Promise.all([
                this.prisma.sozlesme.findMany({ where: { sozlesme_id: { in: [...new Set(parca.map(k => k.sozlesmeNo))] } }, select: { sozlesme_id: true } }),
                this.prisma.odemeHareketi.findMany({ where: { hareket_id: { in: parca.map(k => k.hareketNo).filter(Boolean) } }, select: { hareket_id: true, sozlesme_id: true } }),
            ]);
            sozlesmeler.forEach(s => bulunanlar.add(s.sozlesme_id));
            hareketler.forEach(h => kayitli.set(h.hareket_id, h.sozlesme_id));
        }
        return satirlariEle(cozum, k => {
            if (!bulunanlar.has(k.sozlesmeNo)) return `${k.sozlesmeNo} numaralı sözleşme sistemde yok.`;
            const eski = kayitli.get(k.hareketNo);
            return eski && eski !== k.sozlesmeNo ? `${k.hareketNo} numaralı hareket ${eski} sözleşmesinde kayıtlı.` : null;
        });
    }

    async incele(file: Express.Multer.File | undefined, secim: DosyaEslesmesiDto): Promise<DosyaRaporu> {
        return (await this.oku(file, secim)).rapor;
    }

    // ------------------------------------------------------------ Yükleme

    async yukle(file: Express.Multer.File | undefined, secim: DosyaEslesmesiDto, kullanici: Kullanici, isNo?: string): Promise<YuklemeSonucu> {
        if (this.suren) throw new ConflictException('Şu anda başka bir veri yükleniyor. Bitince yeniden deneyin.');
        this.suren = true;
        const { ad, rapor, kayitlar } = await this.oku(file, secim).catch(e => { this.suren = false; throw e; });
        const adim = (percent: number, stage: string, processedItems?: number) => this.isler.update(isNo, { percent, stage, processedItems });
        try {
            if (!rapor.yuklenebilir) throw new BadRequestException('Dosyada yüklenebilecek satır yok.');
            const onerilen = rapor.sutunlar.filter(s => s.nasil === 'ONERI');
            if (onerilen.length) throw new BadRequestException(`Adı kesin tanınmayan sütunları onaylayın: ${onerilen.map(s => s.baslik).join(', ')}.`);
            const oncekiHareket = rapor.tur === 'ODEME' ? (await this.prisma.odemeHareketi.aggregate({ _max: { tarih: true } }))._max.tarih : null;
            if (isNo) this.isler.start(isNo, kullanici.id, 'Veri yükleme', 'Kayıtlar yazılıyor', kayitlar.length);
            const musteriler = await this.yaz(rapor, kayitlar, kullanici.id, n => adim(10 + (n / kayitlar.length) * 55, 'Kayıtlar yazılıyor', n));
            await this.kayitlar.createLog({
                action: 'Veri yüklendi', targetType: 'DataImport',
                details: `"${ad}" dosyasından ${kayitlar.length.toLocaleString('tr-TR')} ${rapor.ad.toLocaleLowerCase('tr-TR')} kaydı yüklendi${rapor.ret ? `, ${rapor.ret.toLocaleString('tr-TR')} satır reddedildi` : ''}.${elleSecilen(rapor)}`,
            });

            await this.secimleriKaydet(rapor, kullanici.id);
            const uyarilar: string[] = [];
            let tarama: YuklemeSonucu['tarama'];
            if (musteriler.length) {
                adim(68, 'Müşteriler yaptırım listelerinde taranıyor');
                // İki tarama birbirinden bağımsızdır; biri yapılamazsa öteki yine çalışır.
                try {
                    const t = await this.yaptirim.tara(kullanici.displayName, 'VERI_YUKLEME', { musteriler });
                    tarama = { musteri: t.tarananKayitSayisi, eslesme: t.eslesmeSayisi };
                } catch (e) {
                    this.logger.error('Yükleme sonrası yaptırım taraması tamamlanamadı', e as Error);
                    uyarilar.push(e instanceof BadRequestException ? e.message : 'Yaptırım taraması tamamlanamadı. MASAK Uyum ekranından yeniden başlatın.');
                }
            }
            if (['MUSTERI', 'SOZLESME', 'DEVIR', 'ODEME'].includes(rapor.tur)) {
                adim(80, 'Uyum kontrolleri yapılıyor');
                try {
                    await this.masak.tara({ baslatanId: kullanici.id, oncekiHareket });
                } catch (e) {
                    this.logger.error('Yükleme sonrası şüpheli işlem taraması tamamlanamadı', e as Error);
                    await this.masak.taramaHatasiniBildir();
                }
            }
            if (['MUSTERI', 'SOZLESME', 'DEVIR', 'ODEME'].includes(rapor.tur)) {
                try {
                    await this.incelemeler.puanlariYenile();
                } catch (e) {
                    this.logger.error('Yükleme sonrası müşteri risk puanları hesaplanamadı', e as Error);
                    uyarilar.push('Müşteri risk puanları hesaplanamadı. Bu gece yeniden hesaplanacak.');
                }
            }
            adim(90, 'Göstergeler hesaplanıyor');
            if (!(await this.gostergeler.yenile()).hesaplandi) uyarilar.push('Göstergeler yeniden hesaplanamadı. Ana Panel’den yeniden deneyin.');

            const ileti = `${kayitlar.length.toLocaleString('tr-TR')} kayıt yüklendi${rapor.ret ? `, ${rapor.ret.toLocaleString('tr-TR')} satır reddedildi` : ''}.`;
            this.isler.complete(isNo, ileti);
            return { ...rapor, yuklenen: kayitlar.length, ileti, tarama, uyarilar };
        } catch (e) {
            this.isler.fail(isNo, e instanceof BadRequestException ? e.message : 'Yükleme tamamlanamadı.');
            throw e;
        } finally {
            this.suren = false;
        }
    }

    /** Sistemin kendi tanıyamadığı sütunlar için yapılan seçimi sonraki yüklemelerde kullanmak üzere saklar. */
    private async secimleriKaydet({ tur, sutunlar }: DosyaRaporu, userId: string) {
        const set = VERI_SETLERI.find(s => s.tur === tur)!;
        const secilenler = sutunlar.filter(s => s.nasil === 'SECILEN' && sade(s.baslik));
        await this.prisma.$transaction(secilenler.map(s => {
            const anahtar = { tur: set.tur, baslik: sade(s.baslik) };
            // Kesin adla aynı seçim hatırlanacak bir şey değildir; varsa eski seçim de kalkar.
            return kesinAlan(set.sutunlar, s.baslik) === s.alan
                ? this.prisma.sutunSecimi.deleteMany({ where: anahtar })
                : this.prisma.sutunSecimi.upsert({ where: { tur_baslik: anahtar }, create: { ...anahtar, alan: s.alan ?? '', userId }, update: { alan: s.alan ?? '', userId } });
        }));
    }

    /** Kayıtları parça parça yazar; dosya yeniden yüklendiğinde aynı kayıtlar güncellenir. Taranacak müşterileri döner. */
    private async yaz(rapor: DosyaRaporu, kayitlar: Satir[], kullaniciId: string, ilerleme: (n: number) => void): Promise<string[]> {
        if (rapor.tur === 'LIKIDITE' || rapor.tur === 'BILANCO') {
            for (const [i, k] of kayitlar.entries()) {
                if (rapor.tur === 'LIKIDITE') await this.finansal.pozisyonYaz(k as any);
                else await this.finansal.bilancoYaz(k as any, kullaniciId);
                ilerleme(i + 1);
            }
            return [];
        }
        const musteriler = new Set<string>();
        for (let i = 0; i < kayitlar.length; i += PARCA) {
            const parca = kayitlar.slice(i, i + PARCA);
            try {
                await this.prisma.$transaction(async tx => {
                    if (rapor.tur === 'ODEME') await this.odemeleriYaz(tx, parca);
                    else if (rapor.tur === 'DEVIR') await this.devirleriYaz(tx, parca);
                    else if (rapor.tur === 'MUSTERI') for (const k of parca) musteriler.add(await this.musteriYaz(tx, k));
                    else for (const k of parca) musteriler.add(await this.sozlesmeYaz(tx, k));
                }, { timeout: 60000, maxWait: 10000 });
            } catch (e) {
                this.logger.error(`${rapor.ad} verisi yazılamadı`, e as Error);
                throw new BadRequestException(`İlk ${i.toLocaleString('tr-TR')} kayıt yazıldı, sonrası yazılamadı. Dosyayı yeniden yükleyin, yazılmış kayıtlar ikinci kez eklenmez.`);
            }
            ilerleme(i + parca.length);
        }
        return [...musteriler];
    }

    private async odemeleriYaz(tx: Prisma.TransactionClient, parca: Satir[]) {
        const veri = parca.map(k => ({
            hareket_id: k.hareketNo as string, sozlesme_id: k.sozlesmeNo as string, tarih: gunBasi(k.tarih), tutar: k.tutar as number, tip: k.tip as string,
            odemeYonu: CIKIS_TURLERI.includes(k.tip) ? 'CIKIS' : 'GIRIS', alacakliTuru: (k.alacakliTuru as string) ?? 'MUSTERI',
            alacakliAdSoyad: k.alacakliAd ?? null, alacakliVknTckn: sifrele(k.alacakliKimlik), alacakliIban: sifrele(k.iban), ibanSahipligiDogrulandi: k.ibanDogrulandi === true, yonlendirmeGerekcesi: k.gerekce ?? null,
            kanal: k.kanal ?? null, odeyenAdSoyad: k.odeyenAd ?? null, odeyenKimlik: sifrele(k.odeyenKimlik), odeyenOzeti: k.odeyenKimlik ? kimlikOzeti(k.odeyenKimlik) : null,
        }));
        const eskiler = new Set((await tx.odemeHareketi.findMany({ where: { hareket_id: { in: veri.map(v => v.hareket_id) } }, select: { hareket_id: true } })).map(h => h.hareket_id));
        await tx.odemeHareketi.createMany({ data: veri.filter(v => !eskiler.has(v.hareket_id)) });
        for (const v of veri.filter(x => eskiler.has(x.hareket_id))) await tx.odemeHareketi.update({ where: { hareket_id: v.hareket_id }, data: v });
    }

    private async devirleriYaz(tx: Prisma.TransactionClient, parca: Satir[]) {
        for (const k of parca) {
            const anahtar = { sozlesme_id: k.sozlesmeNo as string, tarih: gunBasi(k.tarih) };
            const veri = {
                devredenAd: k.devredenAd, devredenKimlik: sifrele(k.devredenKimlik), devredenOzeti: k.devredenKimlik ? kimlikOzeti(k.devredenKimlik) : null,
                devralanAd: k.devralanAd, devralanKimlik: sifrele(k.devralanKimlik), devralanOzeti: k.devralanKimlik ? kimlikOzeti(k.devralanKimlik) : null, yakinlik: k.yakinlik ?? null,
            };
            await tx.sozlesmeDevri.upsert({ where: { sozlesme_id_tarih: anahtar }, create: { ...anahtar, ...veri }, update: veri });
        }
    }

    /** Kimlik numarası, sözleşmeden ya da müşteri dosyasından gelen kayıtta aynı müşteriyi bulur; yoksa ekler. */
    private async musteriyiYaz(tx: Prisma.TransactionClient, k: Satir, ek: object = {}, eskiId: string | null = null): Promise<string> {
        const tuzel = k.kimlikNo.length === 10, ozet = kimlikOzeti(k.kimlikNo);
        const veri = { ad_soyad: k.adSoyad, kimlikOzeti: ozet, tckn: tuzel ? null : sifrele(k.kimlikNo), vergiNo: tuzel ? sifrele(k.kimlikNo) : null, musteriTuru: tuzel ? 'TUZEL' : 'GERCEK', ...ek };
        const bulunan = (await tx.musteri.findFirst({ where: { kimlikOzeti: ozet }, select: { musteri_id: true } }))?.musteri_id ?? eskiId;
        return bulunan
            ? (await tx.musteri.update({ where: { musteri_id: bulunan }, data: veri })).musteri_id
            : (await tx.musteri.create({ data: { segment: tuzel ? 'Kurumsal' : 'Bireysel', bolge: '', sube: '', ...veri } })).musteri_id;
    }

    private musteriYaz(tx: Prisma.TransactionClient, k: Satir) {
        return this.musteriyiYaz(tx, k, dolular({
            uyruk: k.uyruk, dogumTarihi: gun(k.dogumTarihi), telefon: sifrele(k.telefon), telefonOzeti: k.telefon ? anahtarliOzet('musteri-telefon', k.telefon) : null,
            adres: sifrele(k.adres), adresOzeti: k.adres ? anahtarliOzet('musteri-adres', sade(k.adres)) : null, meslek: k.meslek, aylikGelir: k.aylikGelir,
        }));
    }

    private async sozlesmeYaz(tx: Prisma.TransactionClient, k: Satir): Promise<string> {
        const mevcut = await tx.sozlesme.findUnique({ where: { sozlesme_id: k.sozlesmeNo }, select: { musteri_id: true, durum: true, musteri: { select: { kimlikOzeti: true } } } });
        // Kimliği hiç girilmemiş eski müşteri, sözleşmesi üzerinden tamamlanır; müşteri adıyla eşleştirme yapılmaz.
        const musteri_id = await this.musteriyiYaz(tx, k, dolular({ bolge: k.bolge, sube: k.sube, risk_grubu_kodu: k.riskGrubu }), mevcut && !mevcut.musteri.kimlikOzeti ? mevcut.musteri_id : null);

        const iptal = k.durum === 'IPTAL';
        const zorunlular = { musteri_id, toplam_tutar: k.tutar, vade: k.vade, baslangic_tarihi: gunBasi(k.baslangic), durum: k.durum, iptal_durumu: iptal };
        const digerleri = {
            ...dolular({
                sube: k.sube, taksit_tutari: k.taksit, gecikme_gun: k.gecikmeGun, geciken_tutar: k.gecikenTutar, teslim_tarihi_planlanan: gun(k.planlananTeslim), teslim_tarihi_gerceklesen: gun(k.gerceklesenTeslim), fesihTalepTarihi: gun(k.fesihTalepTarihi),
                finansman_konusu: k.finansmanKonusu, plan_turu: k.planTuru, grup_no: k.grupNo, grup_tasarruf_ay_sayisi: k.grupAy, cekiliste_adi_okundu: k.cekilisteAdiOkundu,
                finansman_vadesi: k.finansmanVadesi, en_dusuk_taksit: k.enDusukTaksit, en_yuksek_taksit: k.enYuksekTaksit, organizasyon_ucreti: k.organizasyonUcreti,
                tahsisat_hakedis_tarihi: gun(k.hakedisTarihi), konu_degisikligi_sayisi: k.konuDegisikligi, teminat_tesis_tarihi: gun(k.teminatTarihi),
            }),
            // İptalden dönen sözleşmede eski iptal tarihi kalmaz.
            ...(iptal ? dolular({ iptal_tarihi: gun(k.iptalTarihi) }) : { iptal_tarihi: null }),
        };
        if (mevcut) await tx.sozlesme.update({ where: { sozlesme_id: k.sozlesmeNo }, data: { ...zorunlular, ...digerleri } });
        else await tx.sozlesme.create({ data: { sozlesme_id: k.sozlesmeNo, taksit_tutari: k.tutar / k.vade, ...zorunlular, ...digerleri } });
        return musteri_id;
    }
}
