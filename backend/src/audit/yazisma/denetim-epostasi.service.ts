import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import { EPOSTA_UZANTILARI, epostaDosyasiniOku, type EpostaDosyasi, type EpostaKisisi } from '../../common/eposta-dosyasi';
import { validateUploadedFileSecurity } from '../../common/file-security.validator';
import { KANIT_UZANTILARI, VARSAYILAN_KLASOR } from '../../common/kanit/kanit.service';
import { AuditLogService } from '../../common/logs/audit-log.service';
import { PrismaService } from '../../common/prisma.service';
import { tarihSaatYaz } from '../../common/tarih';
import { dosyayiSakla, saklananDosya, saklananDosyayiSil, yuklenenDosyaAdi } from '../../common/yuklenen-dosya';
import { CommunicationService } from '../communication.service';
import { icerikDegisebilir } from '../denetim-akisi';
import { FindingService } from '../finding.service';
import type { EpostaKanitiDto } from './yazisma.dto';

const kisiAdi = (k: EpostaKisisi) => (k.ad && k.adres && k.ad.toLowerCase() !== k.adres ? `${k.ad} (${k.adres})` : k.ad || k.adres || 'Bilinmiyor');
/** İçine eklenmiş e-postaların ekleri de listelenir; sıra numarası dosya indirirken kullanılır. */
const butunEkler = (e: EpostaDosyasi): EpostaDosyasi['ekler'] => [...e.ekler, ...e.icIletiler.flatMap(butunEkler)];
const butunIletiler = (e: EpostaDosyasi): EpostaDosyasi[] => e.icIletiler.flatMap(i => [i, ...butunIletiler(i)]);

/** Outlook'ta yürüyen yazışmadan denetime eklenen e-postalar. Özgün dosya değişmeden saklanır, metin ve ekler her açılışta ondan okunur. */
@Injectable()
export class DenetimEpostasiService {
    constructor(private prisma: PrismaService, private yazismalar: CommunicationService, private bulgular: FindingService, private kayitlar: AuditLogService) { }

    async liste(auditId: string, user: any) {
        await this.yazismalar.denetim(auditId, user);
        return this.prisma.denetimEpostasi.findMany({
            where: { auditId }, orderBy: { tarih: 'desc' }, select: { id: true, konu: true, gonderen: true, alicilar: true, tarih: true, ekSayisi: true, created_at: true, ekleyen: { select: { id: true, displayName: true } } },
        });
    }

    async ekle(auditId: string, dosya: Express.Multer.File | undefined, user: any) {
        await this.yazismalar.yaziIcin(auditId, user);
        if (!dosya) throw new BadRequestException('E-posta dosyasını seçin.');
        const e = await epostaDosyasiniOku({ originalname: yuklenenDosyaAdi(dosya), buffer: dosya.buffer });
        if (await this.prisma.denetimEpostasi.count({ where: { auditId, kimlik: e.kimlik } })) throw new ConflictException('Bu e-posta denetime daha önce eklenmiş.');
        const saklanan = dosyayiSakla(dosya, VARSAYILAN_KLASOR, EPOSTA_UZANTILARI), konu = e.konu || 'Konusuz e-posta', gonderen = kisiAdi(e.gonderen);
        try {
            const { id } = await this.prisma.denetimEpostasi.create({
                data: { auditId, kimlik: e.kimlik, konu, gonderen, alicilar: e.alicilar.map(kisiAdi).join(', '), tarih: e.tarih, ekSayisi: butunEkler(e).length, dosya: saklanan.dosya, dosyaAdi: saklanan.ad, ekleyenId: user.id },
            });
            await this.kaydet(auditId, 'E-posta eklendi', `"${konu}". Gönderen: ${gonderen}.`);
            return { id };
        } catch (hata: any) {
            saklananDosyayiSil(VARSAYILAN_KLASOR, saklanan.dosya);
            // Aynı dosya iki pencereden aynı anda bırakılmış olabilir.
            if (hata?.code === 'P2002') throw new ConflictException('Bu e-posta denetime daha önce eklenmiş.');
            throw hata;
        }
    }

    async ayrinti(auditId: string, id: string, user: any) {
        const denetim = await this.yazismalar.denetim(auditId, user), kayit = await this.kayit(auditId, id), e = await this.oku(kayit), gorevli = this.yazismalar.gorevli(denetim, user);
        const bulgular = gorevli ? await this.prisma.finding.findMany({ where: { auditId, isDeleted: false }, select: { id: true, code: true, title: true }, orderBy: { created_at: 'asc' } }) : [];
        const { ekleyen } = await this.prisma.denetimEpostasi.findUniqueOrThrow({ where: { id }, select: { ekleyen: { select: { displayName: true } } } });
        return {
            id, konu: kayit.konu, gonderen: kayit.gonderen, alicilar: kayit.alicilar, tarih: kayit.tarih, ekleyen: ekleyen.displayName, eklenme: kayit.created_at, metin: e.metin,
            ekler: butunEkler(e).map(x => ({ ad: yuklenenDosyaAdi({ originalname: x.ad }), boyut: x.icerik.length })),
            icIletiler: butunIletiler(e).map(i => ({ konu: i.konu || 'Konusuz e-posta', gonderen: kisiAdi(i.gonderen), tarih: i.tarih, metin: i.metin })),
            bulgular, silinebilir: gorevli && icerikDegisebilir(denetim.status),
        };
    }

    async dosya(auditId: string, id: string, user: any) {
        await this.yazismalar.denetim(auditId, user);
        const kayit = await this.kayit(auditId, id);
        return { ad: kayit.dosyaAdi, icerik: await this.icerik(kayit.dosya) };
    }

    async ek(auditId: string, id: string, sira: number, user: any) {
        await this.yazismalar.denetim(auditId, user);
        return this.ekiAl(await this.kayit(auditId, id), sira);
    }

    /** Seçilen dosyanın bir nüshası bulgunun kanıtlarına girer; e-posta denetimden silinse de kanıt kalır. */
    async kanitYap(auditId: string, id: string, dto: EpostaKanitiDto, user: any) {
        await this.yazismalar.gorevliOlmali(auditId, user);
        const kayit = await this.kayit(auditId, id);
        if (!(await this.prisma.finding.count({ where: { id: dto.bulguId, auditId, isDeleted: false } }))) throw new BadRequestException('Seçilen bulgu bu denetimde yok.');
        const { ad, icerik } = dto.ek === undefined ? { ad: kayit.dosyaAdi, icerik: await this.icerik(kayit.dosya) } : await this.ekiAl(kayit, dto.ek);
        return this.bulgular.uploadEvidence(dto.bulguId, { originalname: ad, buffer: icerik }, {
            ad, kanitTuru: 'Belge', kaynagi: kayit.gonderen.slice(0, 300), eldeEdilmeYontemi: `${kayit.tarih ? `${tarihSaatYaz(kayit.tarih)} tarihli ` : ''}e-posta`, aciklama: dto.aciklama?.trim() || `E-postanın konusu: ${kayit.konu}`,
        } as any, user);
    }

    async sil(auditId: string, id: string, gerekce: string, user: any) {
        const denetim = await this.yazismalar.gorevliOlmali(auditId, user);
        if (!icerikDegisebilir(denetim.status)) throw new BadRequestException(`E-posta silinemez. Denetimin durumu: ${denetim.status}.`);
        const kayit = await this.kayit(auditId, id);
        await this.prisma.denetimEpostasi.delete({ where: { id } });
        saklananDosyayiSil(VARSAYILAN_KLASOR, kayit.dosya);
        await this.kaydet(auditId, 'E-posta silindi', `"${kayit.konu}". Gönderen: ${kayit.gonderen}. Gerekçe: ${gerekce}`);
    }

    private async kayit(auditId: string, id: string) {
        const k = await this.prisma.denetimEpostasi.findFirst({ where: { id, auditId } });
        if (!k) throw new NotFoundException('E-posta bulunamadı.');
        return k;
    }

    private async icerik(dosya: string) {
        const yol = saklananDosya(VARSAYILAN_KLASOR, dosya);
        if (!yol) throw new NotFoundException('E-postanın dosyası sunucuda bulunamadı.');
        return fs.promises.readFile(yol);
    }

    private oku = async (k: { dosya: string }) => epostaDosyasiniOku({ originalname: k.dosya, buffer: await this.icerik(k.dosya) });

    private async ekiAl(kayit: { dosya: string }, sira: number) {
        const ek = butunEkler(await this.oku(kayit))[sira];
        if (!ek) throw new NotFoundException('E-postanın eki bulunamadı.');
        const ad = yuklenenDosyaAdi({ originalname: ek.ad });
        // Dışarıdan gelen ek, elle yüklenen dosyayla aynı denetimden geçer; program dosyası bilgisayara inmez.
        validateUploadedFileSecurity({ originalname: ad, buffer: ek.icerik }, KANIT_UZANTILARI);
        return { ad, icerik: ek.icerik };
    }

    private kaydet = (auditId: string, action: string, details: string) => this.kayitlar.createLog({ action, details, targetType: 'Audit', targetId: auditId });
}
