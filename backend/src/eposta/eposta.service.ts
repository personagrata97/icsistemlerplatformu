import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { yetkiliMi } from '../auth/permission.util';
import { aramaKosulu } from '../common/arama';
import { ayariDuzenler } from '../common/ayar-sahibi';
import { AuditLogService } from '../common/logs/audit-log.service';
import { kurumIciAdres } from '../common/kurum/kurum-kimligi';
import { MODUL_ADI } from '../common/modul-birimi';
import { parsePaginationParams } from '../common/pagination.util';
import { PrismaService } from '../common/prisma.service';
import { GIDEN_DURUMLARI, GidenListesiDto, MetinDto } from './eposta.dto';
import { DURUM, GondericiService } from './gonderici.service';
import { metniOku, platformAdresi } from './kuyruk';
import { bloklar, doldur, duzMetin, METIN_KODLARI, MetinKodu, metinTanimi, METINLER, metniDenetle } from './sablonlar';
import { epostaHtml } from './tasarim';

const bol = (x?: string) => (x ?? '').split(',').filter(Boolean);

@Injectable()
export class EpostaService {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private gonderici: GondericiService) { }

    // ---- Metinler ----

    async metinler(user: any) {
        const kodlar = METIN_KODLARI.filter(k => ayariDuzenler(user, metinTanimi(k).modul));
        return Promise.all(kodlar.map(async kod => {
            const t = metinTanimi(kod), { acik, degisti } = await metniOku(this.prisma, kod);
            return { kod, ad: t.ad, modul: t.modul, aciklama: t.aciklama, tur: t.tur ?? 'EPOSTA', acik, degisti };
        }));
    }

    async metin(kod: string, user: any) {
        const t = this.bul(kod, user);
        return {
            kod, ad: t.ad, modul: t.modul, aciklama: t.aciklama, tur: t.tur ?? 'EPOSTA', kapanmaz: !!t.kapanmaz, alanlar: Object.keys(t.alanlar),
            varsayilan: { konu: t.konu, metin: t.metin }, ...(await metniOku(this.prisma, kod as MetinKodu)), gecmis: await this.kayitlar.getHistory({ targetType: 'MetinSablonu', targetId: kod }),
        };
    }

    /** Kaydedilmemiş metnin örnek değerlerle görünüşü */
    onizle(kod: string, { konu, metin }: Pick<MetinDto, 'konu' | 'metin'>, user: any) {
        const t = this.bul(kod, user), hata = metniDenetle(kod as MetinKodu, konu, metin);
        if (hata) return { hata, konu: '', html: '' };
        const baslik = doldur(konu, t.alanlar);
        if (t.tur === 'YAZI') return { hata: null, konu: baslik, yazi: duzMetin(metin, t.alanlar), html: '' };
        const gonderen = t.modul === 'ethics' ? 'Etik Hat' : `${MODUL_ADI[t.modul as keyof typeof MODUL_ADI] ?? 'İç Sistemler Platformu'}. Bu ileti otomatik gönderildi.`;
        return { hata: null, konu: baslik, html: epostaHtml(baslik, { bloklar: bloklar(metin, t.alanlar), dugme: t.dugme, baglanti: t.dugme && platformAdresi(), gonderen }, '/api/v1/kurum/logo') };
    }

    async metniKaydet(kod: string, { konu, metin, acik }: MetinDto, user: any) {
        const t = this.bul(kod, user), hata = metniDenetle(kod as MetinKodu, konu, metin);
        if (hata) throw new BadRequestException(hata);
        if (!acik && (t.kapanmaz || t.tur)) throw new BadRequestException('Bu metin kapatılamaz; işin yürümesi için gereklidir.');
        const once = await metniOku(this.prisma, kod as MetinKodu), veri = { konu: konu.trim(), metin: metin.trim(), acik };
        if (once.konu === veri.konu && once.metin === veri.metin && once.acik === acik) return { success: true };
        // Varsayılana dönen metin için satır tutulmaz.
        if (veri.konu === t.konu && veri.metin === t.metin && acik) await this.prisma.metinSablonu.deleteMany({ where: { kod } });
        else await this.prisma.metinSablonu.upsert({ where: { kod }, create: { kod, ...veri }, update: veri });
        const fark = Object.fromEntries((['konu', 'metin', 'acik'] as const).filter(a => once[a] !== veri[a]).map(a => [a, { old: once[a], new: veri[a] }]));
        await this.kayitlar.createLog({ action: 'Metin şablonu değişti', details: `${t.ad}.`, targetType: 'MetinSablonu', targetId: kod, changeData: JSON.stringify(fark) });
        return { success: true };
    }

    private bul(kod: string, user: any) {
        if (!Object.keys(METINLER).includes(kod)) throw new NotFoundException('Metin bulunamadı.');
        const t = metinTanimi(kod as MetinKodu);
        if (!ayariDuzenler(user, t.modul)) throw new ForbiddenException('Bu metni ilgili modülün yöneticisi düzenler.');
        return t;
    }

    // ---- Gönderim ----

    /** Modül yöneticisi kendi modülünün e-postalarını görür. Etik Hat e-postalarının alıcısı ve konusu kimseye gösterilmez. */
    async giden(f: GidenListesiDto, user: any) {
        const { page, pageSize, skip, take } = parsePaginationParams({ page: Number(f.page) || 1, pageSize: Number(f.pageSize) || 20 });
        const moduller = this.moduller(user), [durum, modul] = [bol(f.durum).filter(d => GIDEN_DURUMLARI.includes(d)), bol(f.modul)];
        const temel: Prisma.GidenEpostaWhereInput = { modul: { in: moduller } };
        const where: Prisma.GidenEpostaWhereInput = { AND: [temel, durum.length ? { durum: { in: durum } } : {}, modul.length ? { modul: { in: modul } } : {}, f.ara ? { gizli: false, ...aramaKosulu(f.ara, ['konu', 'kime']) } : {}] };
        const [satirlar, total, gruplar] = await Promise.all([
            this.prisma.gidenEposta.findMany({ where, orderBy: [{ created_at: 'desc' }, { id: 'desc' }], skip, take }), this.prisma.gidenEposta.count({ where }),
            this.prisma.gidenEposta.groupBy({ by: ['durum'], where: temel, _count: true }),
        ]);
        const say = (...d: string[]) => gruplar.filter(g => d.includes(g.durum)).reduce((t, g) => t + g._count, 0);
        return {
            items: satirlar.map(e => ({
                id: e.id, tarih: e.created_at, gonderim: e.gonderim, modul: e.modul, tur: metinTanimi(e.metin as MetinKodu)?.ad ?? e.metin, durum: e.durum === DURUM.GONDERILIYOR ? DURUM.BEKLIYOR : e.durum, deneme: e.deneme, hata: e.hata,
                konu: e.gizli ? null : e.konu, kime: e.gizli ? null : JSON.parse(e.kime), bilgi: e.gizli || !e.bilgi ? [] : JSON.parse(e.bilgi),
            })),
            total, page, pageSize, ozet: { gonderildi: say(DURUM.GONDERILDI), bekliyor: say(DURUM.BEKLIYOR, DURUM.GONDERILIYOR), gonderilemedi: say(DURUM.GONDERILEMEDI) },
        };
    }

    async yenidenGonder(id: string, user: any) {
        const e = await this.prisma.gidenEposta.findFirst({ where: { id, modul: { in: this.moduller(user) } } });
        if (!e) throw new NotFoundException('E-posta bulunamadı.');
        const { count } = await this.prisma.gidenEposta.updateMany({ where: { id, durum: DURUM.GONDERILEMEDI }, data: { durum: DURUM.BEKLIYOR, deneme: 0, sonrakiDeneme: new Date() } });
        if (!count) throw new ConflictException('Yalnızca gönderilemeyen e-posta yeniden gönderilir. Sayfayı yenileyin.');
        await this.kayitlar.createLog({ action: 'E-posta yeniden gönderime alındı', details: e.gizli ? 'Etik Hat e-postası.' : `${e.konu}.`, targetType: 'GidenEposta', targetId: id });
        return { success: true };
    }

    baglanti = () => this.gonderici.durum();

    async dene(kime: string) {
        if (!kurumIciAdres(kime)) throw new BadRequestException('Deneme e-postası yalnızca kurumun e-posta uzantılarına gönderilir. Uzantılar Kurum Bilgileri ekranındadır.');
        const sonuc = await this.gonderici.dene(kime);
        await this.kayitlar.createLog({ action: 'Deneme e-postası gönderildi', details: `${kime}: ${sonuc.hata ?? 'gönderildi'}`, targetType: 'GidenEposta', targetId: 'deneme' });
        return sonuc;
    }

    private moduller = (user: any) => (yetkiliMi(user, 'ADMIN:PARAM_EDIT') ? ['audit', 'control', 'risk', 'sanction', 'ethics', 'settings'] : (['audit', 'control', 'risk', 'sanction', 'ethics'] as const).filter(m => ayariDuzenler(user, m))) as string[];
}
