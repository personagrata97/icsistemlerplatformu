import * as fs from 'fs';
import { BadRequestException, Injectable } from '@nestjs/common';
import { belgeKur } from '../common/belge/belge';
import { wordKur, type BelgeYazici } from '../common/belge/word';
import { AuditLogService } from '../common/logs/audit-log.service';
import { PrismaService } from '../common/prisma.service';
import { dosyayiSakla, saklananDosya, saklananDosyayiSil } from '../common/yuklenen-dosya';
import { kidem } from './kidem';
import { OzlukService } from './ozluk.service';

const KLASOR = 'photos', ADRES = '/api/v1/secure-files/photos/';
const ENBUYUK_FOTOGRAF = 5 * 1024 * 1024;

/** Virgülle ayrılmış eski metin ya da JSON dizi olarak saklanan listeler */
export const metinListesi = (ham: string | null): string[] => {
    try {
        const liste = JSON.parse(ham || '[]');
        if (Array.isArray(liste)) return liste.map(String).filter(Boolean);
    } catch { /* düz metin */ }
    return (ham ?? '').split(',').map(s => s.trim()).filter(Boolean);
};
const gun = (t: Date | null | undefined) => t?.toLocaleDateString('tr-TR', { timeZone: 'UTC' }) ?? '-';
const aralik = (ilk: Date, son: Date | null) => (son && +son !== +ilk ? `${gun(ilk)} - ${gun(son)}` : gun(ilk));

/** 05321234567 → 0532 123 45 67 */
const telefon = (no: string) => no.replace(/\D/g, '').replace(/^0?(\d{3})(\d{3})(\d{2})(\d{2})$/, '0$1 $2 $3 $4');

/** Personelin fotoğrafı ve özlük kayıtlarından üretilen özgeçmişi */
@Injectable()
export class OzgecmisService {
    constructor(private readonly prisma: PrismaService, private readonly ozluk: OzlukService, private readonly kayitlar: AuditLogService) { }

    async belge(kisi: string, { amac, bicim = 'pdf' }: { amac: string; bicim?: 'pdf' | 'docx' }, user: any) {
        const { id } = await this.ozluk.kimin(kisi, user);
        const [u, o] = await Promise.all([
            this.prisma.user.findUniqueOrThrow({ where: { id }, select: { displayName: true, title: true, department: true, registerNumber: true, email: true, phoneNumber: true, jobStartDate: true, summary: true, skills: true, languages: true, photoUrl: true, departureDate: true } }),
            this.ozluk.oku(kisi, user),
        ]);
        const sure = kidem({ ...u, deneyimler: o.deneyimler });
        const ayar = { ad: 'Özgeçmiş', kayit: u.displayName, hazirlayan: user.displayName };
        const b: BelgeYazici = bicim === 'docx' ? wordKur(ayar) : belgeKur(ayar);
        const foto = saklananDosya(KLASOR, u.photoUrl);
        b.belgeBasligi(u.displayName, [u.title, u.department].filter(Boolean).join(', '), foto && /\.(png|jpe?g)$/.test(foto) ? fs.readFileSync(foto) : undefined);
        b.bilgi([
            ['Sicil No', u.registerNumber], ['İşe Başlama', u.jobStartDate && gun(new Date(u.jobStartDate))], ['Kurumda', sure.kurumda], ['Toplam Deneyim', sure.toplam], ['E-posta', u.email], ['Telefon', u.phoneNumber && telefon(u.phoneNumber)],
            ['Yabancı Diller', metinListesi(u.languages).join(', ')], ['Uzmanlık Alanları', metinListesi(u.skills).join(', ')],
        ]);
        if (u.summary) { b.baslik('Mesleki Özet', { numara: false }); b.paragraf(u.summary); }
        const bolum = (ad: string, kolonlar: Parameters<BelgeYazici['tablo']>[0]['kolonlar'], satirlar: Parameters<BelgeYazici['tablo']>[0]['satirlar']) => { if (satirlar.length) { b.baslik(ad, { numara: false }); b.tablo({ kolonlar, satirlar }); } };
        const sol = (ad: string) => ({ ad, hiza: 'left' as const });
        bolum('Görev Değişiklikleri', ['Tarih', 'Tür', sol('Ünvan'), sol('Birim')], o.gorevler.map(g => [aralik(g.promotionDate, g.endDate), g.type, g.title, g.department]));
        bolum('İş Deneyimi', ['Tarih', sol('Kurum'), sol('Görev')], o.deneyimler.map(d => [d.isCurrent ? `${gun(d.startDate)} - sürüyor` : aralik(d.startDate, d.endDate), [d.companyName, d.department], [d.position, d.description]]));
        bolum('Öğrenim', ['Mezuniyet Yılı', sol('Okul'), sol('Bölüm'), 'Derece'], o.ogrenimler.map(e => [e.graduationYear, e.schoolName, [e.department, e.faculty], e.degree]));
        bolum('Sertifikalar', [sol('Sertifika'), sol('Veren Kurum'), 'Alındığı Tarih'], o.sertifikalar.map(s => [s.name, s.provider, s.date && /^\d{4}-\d{2}-\d{2}/.test(s.date) ? gun(new Date(s.date)) : s.date]));
        bolum('Mesleki Eğitimler', ['Tarih', sol('Eğitim'), 'Süre (Saat)'], o.egitimler.filter(e => e.status === 'Tamamlandı').map(e => [aralik(e.startDate, e.endDate), [e.name, e.provider], e.hours]));
        await this.kayitlar.createLog({ action: 'Özgeçmiş alındı', details: `${u.displayName} (${bicim === 'docx' ? 'Word' : 'PDF'}). Amaç: ${amac}`, targetType: 'Staff', targetId: id });
        return { icerik: await b.bitir(), ad: `${u.displayName} Özgeçmiş`, bicim };
    }

    async fotografYukle(kisi: string, dosya: Express.Multer.File | undefined, user: any) {
        const { id } = await this.ozluk.kimin(kisi, user);
        if (dosya && dosya.size > ENBUYUK_FOTOGRAF) throw new BadRequestException('Fotoğraf en fazla 5 MB olabilir.');
        // Word ve PDF belgelerine konabilen biçimler
        const { dosya: ad } = dosyayiSakla(dosya, KLASOR, ['.png', '.jpg', '.jpeg']);
        return this.yaz(id, ADRES + ad);
    }
    async fotografKaldir(kisi: string, user: any) { return this.yaz((await this.ozluk.kimin(kisi, user)).id, null); }

    private async yaz(id: string, photoUrl: string | null) {
        const eski = await this.prisma.user.findUniqueOrThrow({ where: { id }, select: { photoUrl: true } });
        await this.prisma.user.update({ where: { id }, data: { photoUrl }, select: { id: true } });
        saklananDosyayiSil(KLASOR, eski.photoUrl);
        return { photoUrl };
    }
}
