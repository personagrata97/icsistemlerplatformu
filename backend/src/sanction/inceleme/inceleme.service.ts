import { ekDurumu, ekOnayIster } from '../../common/akis-ayari/ek-durum';
import { akisBagla, akisIlerledi } from '../../common/akis-ayari/ilerleme';
import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { MusteriIncelemesi, Prisma } from '@prisma/client';
import { etkinYetkili, yetkiliMi } from '../../auth/permission.util';
import { aramaKosulu } from '../../common/arama';
import { gunAnahtari } from '../../common/is-gunu';
import { KanitBilgisiDto } from '../../common/kanit/kanit.dto';
import { KanitService } from '../../common/kanit/kanit.service';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { NotificationService } from '../../common/notification/notification.service';
import { NumaraService } from '../../common/numara/numara.service';
import { buildPaginatedResponse, parsePaginationParams } from '../../common/pagination.util';
import { PrismaService } from '../../common/prisma.service';
import { ayarlariOku } from '../tarama-ayarlari';
import { ikinciOnayGerekir, notEkle, notlariOku } from '../uyum-notu';
import { VakaService } from '../vaka/vaka.service';
import { musteriKunyesi } from '../musteri-kunyesi';
import { BILGI, INCELEME, INCELEME_ADI, INCELEME_ISLEMLERI, incelemeAkisi, IncelemeBaglami, IncelemeIslemi, KAYNAK, NEDEN, SONUC } from './inceleme-akisi';
import { IncelemeAcDto, IncelemeDto, IncelemeIslemDto, IncelemeListesiDto, IncelemeSonucuDto } from './inceleme.dto';
import { MusteriRiskiService } from './musteri-riski.service';
import { RISK } from './risk-puani';

const KANIT = 'MUSTERI_INCELEMESI', LINK = '/sanction/reviews';
type Bilgiler = Partial<Record<keyof typeof BILGI, string>>;
type KaynakSatiri = { kod: string; sonuc: string | null; not: string };
type Veri = Prisma.MusteriIncelemesiUncheckedUpdateManyInput;

/** Ay sonu taşmaz: 31 Ağustos + 6 ay = 28 Şubat */
export function ayEkle(gun: Date, ay: number): Date {
    const t = new Date(Date.UTC(gun.getUTCFullYear(), gun.getUTCMonth() + ay, 1)), sonGun = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(gun.getUTCDate(), sonGun));
    return t;
}
const kaynakSatirlari = (json: string | null): KaynakSatiri[] => {
    const kayitli = new Map<string, KaynakSatiri>((json ? JSON.parse(json) : []).map((k: KaynakSatiri) => [k.kod, k]));
    return Object.keys(KAYNAK).map(kod => ({ kod, sonuc: kayitli.get(kod)?.sonuc ?? null, not: kayitli.get(kod)?.not ?? '' }));
};
export function eksikler(i: Pick<MusteriIncelemesi, 'bilgiler' | 'kaynaklar'>): string[] {
    const bilgiler: Bilgiler = i.bilgiler ? JSON.parse(i.bilgiler) : {}, kaynaklar = kaynakSatirlari(i.kaynaklar);
    return [
        ...Object.entries(BILGI).filter(([k]) => !bilgiler[k as keyof Bilgiler]).map(([, ad]) => ad.toLocaleLowerCase('tr-TR')),
        ...(kaynaklar.some(k => !k.sonuc) ? ['bakılan kaynakların sonuçları'] : []), ...(kaynaklar.some(k => k.sonuc === 'KAYIT' && !k.not) ? ['olumsuz kayıtların açıklaması'] : []),
    ];
}

/** Yüksek riskli ya da hakkında olumsuz bilgi olan müşterinin incelenmesi ve ilişkinin nasıl süreceği kararı */
@Injectable()
export class IncelemeService implements OnModuleInit {
    constructor(
        private readonly prisma: PrismaService, private readonly kayitlar: AuditLogService, private readonly bildirimler: NotificationService, private readonly kanitlar: KanitService,
        private readonly numaralar: NumaraService, private readonly vakalar: VakaService, private readonly riskler: MusteriRiskiService,
    ) { }

    onModuleInit() {
        akisBagla('MUSTERI_INCELEMESI', {
            targetType: 'MusteriIncelemesi', notYaz: (id, islem, not, userId) => notEkle(this.prisma, 'INCELEME', id, islem, not, userId),
            oku: async id => { const i = await this.bul(id); return { baglam: await this.baglam(i), ad: `${i.no} numaralı inceleme`, link: `${LINK}/${id}` }; },
            bekleyenler: durumlar => this.prisma.musteriIncelemesi.findMany({ where: { durum: { in: durumlar } }, select: { id: true, durum: true, created_at: true } }),
        });
        this.kanitlar.kaynakTanimla(KANIT, {
            klasor: 'musteri-inceleme', kararYetkisi: 'SANCTION:MATCH_APPROVE', gorur: async (_id, user) => yetkiliMi(user, 'SANCTION:VIEW'),
            silinebilir: async id => (await this.prisma.musteriIncelemesi.findUnique({ where: { id }, select: { durum: true } }))?.durum === INCELEME.INCELEMEDE,
            kayit: async id => {
                const i = await this.prisma.musteriIncelemesi.findUnique({ where: { id }, select: { no: true } });
                return i && { tur: 'MusteriIncelemesi', id, ad: `${i.no} numaralı inceleme`, module: 'sanction', adres: () => `${LINK}/${id}` };
            },
            kararEngeli: async () => 'İnceleme belgesi ayrıca onaylanmaz.',
        });
    }

    // ------------------------------------------------------------ Açılış

    async ac(dto: IncelemeAcDto, user: any) {
        const musteri = await this.prisma.musteri.findUnique({ where: { musteri_id: dto.musteriNo }, select: { musteri_id: true } });
        if (!musteri) throw new NotFoundException(`${dto.musteriNo} numaralı müşteri yok.`);
        const suren = await this.prisma.musteriIncelemesi.findFirst({ where: { musteriId: dto.musteriNo, durum: { not: INCELEME.SONUCLANDI } }, select: { no: true } });
        if (suren) throw new ConflictException(`Bu müşterinin süren incelemesi var: ${suren.no}.`);
        return { id: await this.olustur({ musteriId: dto.musteriNo, neden: dto.neden, aciklama: dto.aciklama, sorumluId: user.id, baslatanId: user.id }) };
    }

    private async olustur(data: Omit<Prisma.MusteriIncelemesiUncheckedCreateInput, 'no'>) {
        const no = await this.numaralar.sonraki('MUSTERI_INCELEMESI');
        const i = await this.prisma.musteriIncelemesi.create({ data: { ...data, no } });
        await this.kayitlar.createLog({ action: 'Müşteri incelemesi açıldı', details: `${no}. Neden: ${NEDEN[data.neden as keyof typeof NEDEN]}.`, targetType: 'MusteriIncelemesi', targetId: i.id });
        return i.id;
    }

    /**
     * Süren incelemesi olmayan müşterilerden şunlara inceleme açar: yüksek riskli olup hiç incelenmemiş ya da puanı son incelemeden sonra yükselmiş olanlar,
     * inceleme aralığı dolan yüksek riskliler ve yeniden inceleme günü gelenler.
     */
    async otomatikAc(): Promise<number> {
        const [aralik, simdi] = [(await ayarlariOku(this.prisma)).sayi('incelemeAraligi'), new Date(gunAnahtari(new Date()))];
        const sonuncusu = { orderBy: { created_at: 'desc' as const }, take: 1 };
        const [yuksekler, gelenler] = await Promise.all([
            this.prisma.musteriRiski.findMany({ where: { seviye: RISK.YUKSEK }, include: { musteri: { select: { incelemeler: sonuncusu } } } }),
            this.prisma.musteriIncelemesi.findMany({ where: { durum: INCELEME.SONUCLANDI, sonrakiTarih: { lte: simdi } }, include: { musteri: { select: { incelemeler: sonuncusu } } } }),
        ]);
        const acilacak = new Map<string, { neden: string; aciklama: string }>();
        for (const i of gelenler) if (i.musteri.incelemeler[0]?.id === i.id) acilacak.set(i.musteriId, { neden: 'DONEMLIK', aciklama: `${i.no} numaralı incelemede belirlenen yeniden inceleme günü geldi.` });
        for (const r of yuksekler) {
            const son = r.musteri.incelemeler[0], puan = `Risk puanı ${r.puan}: ${JSON.parse(r.nedenler).map((n: { ad: string }) => n.ad.toLocaleLowerCase('tr-TR')).join(', ')}.`;
            if (acilacak.has(r.musteriId) || (son && son.durum !== INCELEME.SONUCLANDI)) continue;
            if (!son || r.puan > (son.riskPuani ?? 0)) acilacak.set(r.musteriId, { neden: 'YUKSEK_RISK', aciklama: puan });
            else if (son.kararTarihi && ayEkle(son.kararTarihi, aralik) <= simdi) acilacak.set(r.musteriId, { neden: 'DONEMLIK', aciklama: `Son inceleme ${aralik} aydan eski. ${puan}` });
        }
        for (const [musteriId, i] of acilacak) await this.olustur({ musteriId, ...i });
        if (acilacak.size) {
            await this.bildirimler.notifyByPermission('SANCTION:MATCH_DECIDE', {
                title: 'Yeni müşteri incelemesi', description: `${acilacak.size.toLocaleString('tr-TR')} müşteri için inceleme açıldı.`, type: 'warning', module: 'sanction', link: LINK,
            });
        }
        return acilacak.size;
    }

    /** Puanları yeniler, ardından gereken incelemeleri açar. */
    async puanlariYenile(musteriler?: string[]) {
        return { ...await this.riskler.hesapla(musteriler), acilan: await this.otomatikAc() };
    }

    // ------------------------------------------------------------ Okuma

    async listele(f: IncelemeListesiDto) {
        const { page, pageSize, skip, take } = parsePaginationParams(f);
        const secim = (alan: 'durum' | 'neden' | 'sonuc') => (f[alan] ? { [alan]: { in: f[alan]!.split(',') } } : {});
        const where: Prisma.MusteriIncelemesiWhereInput = { ...secim('durum'), ...secim('neden'), ...secim('sonuc'), AND: [
            f.sorumlu ? { OR: [{ sorumluId: { in: f.sorumlu.split(',') } }, ...(f.sorumlu.split(',').includes('YOK') ? [{ sorumluId: null }] : [])] } : {}, aramaKosulu(f.ara, ['no', 'musteri.ad_soyad']),
        ] };
        const [toplam, satirlar, gruplar, tedbirli] = await Promise.all([
            this.prisma.musteriIncelemesi.count({ where }),
            this.prisma.musteriIncelemesi.findMany({ where, orderBy: [{ [f.sortBy ?? 'created_at']: f.sortDir ?? 'desc' }, { id: 'asc' }], skip, take, include: { musteri: { select: { ad_soyad: true, risk: { select: { puan: true, seviye: true } } } } } }),
            this.prisma.musteriIncelemesi.groupBy({ by: ['durum'], _count: true }),
            this.prisma.musteriIncelemesi.count({ where: { durum: INCELEME.SONUCLANDI, sonuc: 'TEDBIRLI' } }),
        ]);
        const kisiler = await this.kisiler(satirlar.map(s => s.sorumluId)), sayi = (durum: string) => gruplar.find(g => g.durum === durum)?._count ?? 0;
        return {
            ...buildPaginatedResponse(satirlar.map(({ musteri, bilgiler: _b, kaynaklar: _k, ...i }) => ({ ...i, musteri: musteri.ad_soyad, risk: musteri.risk, sorumlu: kisiler.get(i.sorumluId ?? '') ?? null })), toplam, page, pageSize),
            ozet: { incelemede: sayi(INCELEME.INCELEMEDE), onayda: sayi(INCELEME.ONAYDA), sonuclanan: sayi(INCELEME.SONUCLANDI), tedbirli },
            sorumlular: await this.calisanlar(),
        };
    }

    private async kisiler(idler: (string | null)[]) {
        return new Map((await this.prisma.user.findMany({ where: { id: { in: idler.flatMap(i => i ?? []) } }, select: { id: true, displayName: true } })).map(k => [k.id, k]));
    }

    private async bul(id: string) {
        const i = await this.prisma.musteriIncelemesi.findUnique({ where: { id } });
        if (!i) throw new NotFoundException('İnceleme bulunamadı.');
        return i;
    }
    private baglam = async (i: MusteriIncelemesi): Promise<IncelemeBaglami> => ({ durum: i.durum, ek: await ekDurumu(this.prisma, 'MUSTERI_INCELEMESI', i), onerenId: i.onerenId, eksikler: eksikler(i) });

    async getir(id: string, user: any) {
        const i = await this.bul(id);
        const [musteri, risk, notlar, belgeler, history, digerleri, kisiler, ayar, calisanlar, onayGerekir] = await Promise.all([
            musteriKunyesi(this.prisma, i.musteriId), this.prisma.musteriRiski.findUnique({ where: { musteriId: i.musteriId } }),
            notlariOku(this.prisma, 'INCELEME', id), this.kanitlar.kaynaginKanitlari(KANIT, [id]), this.kayitlar.getHistory({ targetType: 'MusteriIncelemesi', targetId: id }),
            this.prisma.musteriIncelemesi.findMany({ where: { musteriId: i.musteriId, id: { not: id } }, select: { id: true, no: true, durum: true, sonuc: true, created_at: true }, orderBy: { created_at: 'desc' } }),
            this.kisiler([i.sorumluId, i.baslatanId, i.onerenId, i.kararVerenId]), ayarlariOku(this.prisma), this.calisanlar(), ikinciOnayGerekir(this.prisma, 'SANCTION:MATCH_APPROVE', user),
        ]);
        const kisi = (k: string | null) => kisiler.get(k ?? '') ?? null;
        return {
            ...i, bilgiler: { amac: '', faaliyet: '', fonKaynagi: '', ...(i.bilgiler ? JSON.parse(i.bilgiler) : {}) }, kaynaklar: kaynakSatirlari(i.kaynaklar),
            sorumlu: kisi(i.sorumluId), baslatan: kisi(i.baslatanId), oneren: kisi(i.onerenId), kararVeren: kisi(i.kararVerenId),
            musteri, risk: risk && { puan: risk.puan, seviye: risk.seviye, nedenler: JSON.parse(risk.nedenler) },
            notlar, belgeler, history, digerleri, sorumlular: calisanlar, onayGerekir, enGecTarih: gunAnahtari(ayEkle(new Date(gunAnahtari(new Date())), ayar.sayi('incelemeAraligi'))),
            duzenlenir: i.durum === INCELEME.INCELEMEDE && yetkiliMi(user, 'SANCTION:MATCH_DECIDE'), islemler: incelemeAkisi.sunulan(await this.baglam(i), user, null),
        };
    }

    private calisanlar() {
        return this.prisma.user.findMany({ where: etkinYetkili('SANCTION:MATCH_DECIDE'), select: { id: true, displayName: true, title: true }, orderBy: { displayName: 'asc' } });
    }

    // ------------------------------------------------------------ İşlemler

    async kaydet(id: string, dto: IncelemeDto, user: any) {
        const i = await this.bul(id);
        if (i.durum !== INCELEME.INCELEMEDE) throw new ConflictException('Bilgiler yalnızca inceleme sürerken değişir.');
        if (dto.neden === 'DONEMLIK' && i.neden !== 'DONEMLIK') throw new BadRequestException('Dönemlik inceleme elle seçilmez.');
        if (dto.sorumluId && dto.sorumluId !== i.sorumluId && !(await this.calisanlar()).some(k => k.id === dto.sorumluId)) throw new BadRequestException('Seçilen kişi müşteri inceleyemiyor.');
        const { count } = await this.prisma.musteriIncelemesi.updateMany({
            where: { id, durum: i.durum, updated_at: new Date(dto.surum) },
            data: { neden: dto.neden, sorumluId: dto.sorumluId || null, bilgiler: JSON.stringify(dto.bilgiler), kaynaklar: JSON.stringify(dto.kaynaklar.map(k => ({ kod: k.kod, sonuc: k.sonuc ?? null, not: k.not ?? '' }))) },
        });
        if (!count) throw new ConflictException('İncelemeyi bu sırada başka biri kaydetti. Yazdıklarınızı kopyalayıp sayfayı yenileyin.');
        await this.kayitlar.createLog({ action: 'Müşteri incelemesi güncellendi', details: i.no, targetType: 'MusteriIncelemesi', targetId: id });
        if (dto.sorumluId && dto.sorumluId !== i.sorumluId && dto.sorumluId !== user.id) await this.bildir(dto.sorumluId, i, 'Müşteri incelemesi size atandı', '');
        return this.getir(id, user);
    }

    private async denetle(id: string, islem: IncelemeIslemi, user: any, not?: string) {
        const i = await this.bul(id);
        return { i, not: incelemeAkisi.denetle(islem, await this.baglam(i), user, null, not, 'İnceleme') };
    }

    async oner(id: string, dto: IncelemeSonucuDto, user: any) {
        const { i, not } = await this.denetle(id, 'ONER', user, dto.gerekce);
        if (i.neden === 'KAMU_GOREVI' && dto.sonuc === 'DEVAM') throw new BadRequestException('Kamusal nüfuz sahibi müşteriye sıkılaştırılmış tedbir uygulanır. Müşteri bu kapsamda değilse incelemenin nedenini değiştirin.');
        const sonuc = { sonuc: dto.sonuc, sonrakiTarih: dto.sonuc === 'TEDBIRLI' ? await this.yenidenIncelemeGunu(dto.sonrakiTarih) : null }, ad = SONUC[dto.sonuc as keyof typeof SONUC];
        if (await ikinciOnayGerekir(this.prisma, 'SANCTION:MATCH_APPROVE', user)) {
            await this.yaz(i, 'Müşteri incelemesi onaya gönderildi', user, { ...sonuc, durum: INCELEME.ONAYDA, onerenId: user.id, oneriTarihi: new Date(), sorumluId: i.sorumluId ?? user.id }, not, ad);
            if (!ekOnayIster('MUSTERI_INCELEMESI', 'ONAYLA', i.created_at)) await this.bildirimler.notifyByPermission('SANCTION:MATCH_APPROVE', { title: 'Onay bekleyen müşteri incelemesi', description: `${i.no} numaralı incelemenin sonucu onayınızı bekliyor.`, type: 'warning', module: 'sanction', link: `${LINK}/${id}` });
        } else {
            await this.yaz(i, INCELEME_ISLEMLERI.ONER.kayit, user, { ...sonuc, durum: INCELEME.SONUCLANDI, kararVerenId: user.id, kararTarihi: new Date(), sorumluId: i.sorumluId ?? user.id }, not, ad);
            await this.kesinlesti(i, dto.sonuc, user);
        }
        return this.getir(id, user);
    }

    private async yenidenIncelemeGunu(gun?: string | null) {
        const bugun = gunAnahtari(new Date()), aralik = (await ayarlariOku(this.prisma)).sayi('incelemeAraligi');
        if (!gun || gun.slice(0, 10) <= bugun) throw new BadRequestException('Yeniden inceleme için ileri bir gün seçin.');
        if (new Date(gun.slice(0, 10)) > ayEkle(new Date(bugun), aralik)) throw new BadRequestException(`Yeniden inceleme en geç ${aralik} ay sonra yapılır.`);
        return new Date(gun.slice(0, 10));
    }

    async islem(id: string, { islem, not: metin }: IncelemeIslemDto, user: any) {
        const { i, not } = await this.denetle(id, islem, user, metin), kayit = INCELEME_ISLEMLERI[islem].kayit;
        if (islem === 'ONAYLA') {
            await this.yaz(i, kayit, user, { durum: INCELEME.SONUCLANDI, kararVerenId: user.id, kararTarihi: new Date() }, not, SONUC[i.sonuc as keyof typeof SONUC]);
            await this.kesinlesti(i, i.sonuc!, user);
        } else {
            await this.yaz(i, kayit, user, { durum: INCELEME.INCELEMEDE, sonuc: null, sonrakiTarih: null, riskPuani: null, onerenId: null, oneriTarihi: null, kararVerenId: null, kararTarihi: null }, not);
            if (islem === 'YENIDEN_AC') await this.riskler.hesapla([i.musteriId]);
            const ilgili = islem === 'IADE_ET' ? i.onerenId : islem === 'YENIDEN_AC' ? i.sorumluId : null;
            if (ilgili && ilgili !== user.id) await this.bildir(ilgili, i, islem === 'IADE_ET' ? 'Müşteri incelemesi iade edildi' : 'Müşteri incelemesi yeniden açıldı', `Gerekçe: ${not}`);
        }
        return this.getir(id, user);
    }

    /** Karar müşterinin puanına yansır. Sonlandırılan ilişki şüpheli işlem yönünden de incelenir. */
    private async kesinlesti(i: MusteriIncelemesi, sonuc: string, user: any) {
        await this.riskler.hesapla([i.musteriId]);
        const [risk, musteri] = await Promise.all([this.prisma.musteriRiski.findUnique({ where: { musteriId: i.musteriId } }), this.prisma.musteri.findUnique({ where: { musteri_id: i.musteriId }, select: { ad_soyad: true } })]);
        await this.prisma.musteriIncelemesi.updateMany({ where: { id: i.id }, data: { riskPuani: risk?.puan ?? 0 } });
        if (sonuc !== 'SONLANDIR') return;
        const { vakaIds: [vakaId] } = await this.vakalar.uyariEkle([{
            kaynak: 'INCELEME', anahtar: `INCELEME-${i.id}-${Date.now()}`, konu: musteri!.ad_soyad, musteriId: i.musteriId, olusturanId: user.id, aciklama: `${i.no} numaralı incelemede iş ilişkisinin sonlandırılmasına karar verildi. ${i.aciklama}`,
        }]);
        await this.vakalar.isBildir(vakaId, user.id);
    }

    async belgeEkle(id: string, dosya: Express.Multer.File, bilgi: KanitBilgisiDto, user: any) {
        const i = await this.bul(id);
        if (i.durum !== INCELEME.INCELEMEDE) throw new ConflictException('Belge yalnızca inceleme sürerken eklenir.');
        const k = await this.kanitlar.ekle(KANIT, id, dosya, bilgi, user);
        await this.kayitlar.createLog({ action: 'İncelemeye belge eklendi', details: i.no, targetType: 'MusteriIncelemesi', targetId: id });
        return { id: k.id };
    }

    private bildir(userId: string, i: MusteriIncelemesi, title: string, ek: string) {
        return this.bildirimler.create({ userId, title, description: `${i.no} numaralı inceleme. ${ek}`.trim(), type: 'warning', module: 'sanction', link: `${LINK}/${i.id}` });
    }

    /** Durum bu sırada değiştiyse yazmaz. */
    private async yaz(i: MusteriIncelemesi, kayit: string, user: any, data: Veri, not: string | null, sonuc?: string) {
        const { count } = await this.prisma.musteriIncelemesi.updateMany({ where: { id: i.id, durum: i.durum, updated_at: i.updated_at }, data });
        if (!count) throw new ConflictException('İnceleme bu sırada güncellendi. Sayfayı yenileyip tekrar deneyin.');
        if (not) await notEkle(this.prisma, 'INCELEME', i.id, sonuc ? `${kayit}: ${sonuc}` : kayit, not, user.id);
        await this.kayitlar.createLog({ action: kayit, details: [`${i.no}.`, sonuc && `Sonuç: ${sonuc}.`, not && `Gerekçe: ${not}`].filter(Boolean).join(' '), targetType: 'MusteriIncelemesi', targetId: i.id });
        await akisIlerledi('MUSTERI_INCELEMESI', i.id);
    }
}
