import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ayariDuzenler } from '../ayar-sahibi';
import { AuditLogService } from '../logs/audit-log.service';
import { PrismaService } from '../prisma.service';
import { BICIMLER, Bicim, NumaraDuzeni, NumaraTuru, numaraTurleri, numaraYaz, siraOku } from './numara';
import type { NumaraDuzeniDto } from './numara.dto';

@Injectable()
export class NumaraService {
    constructor(private readonly prisma: PrismaService, private readonly kayit: AuditLogService) { }

    private tur(anahtar: string) {
        const t = numaraTurleri().find(x => x.anahtar === anahtar);
        if (!t) throw new NotFoundException('Numara türü bulunamadı.');
        return t;
    }

    private duzeni(t: NumaraTuru, ayar?: { onek: string; bicim: string; hane: number } | null): NumaraDuzeni {
        return { onek: ayar?.onek ?? t.onek, hane: ayar?.hane ?? t.hane, bicim: (ayar?.bicim as Bicim) ?? BICIMLER[0] };
    }

    /** Sıradaki numara. Verilen numara, kaydı silinse de yeniden verilmez. */
    async sonraki(anahtar: string, { onek, yil = new Date().getFullYear() }: { onek?: string; yil?: number } = {}): Promise<string> {
        const t = this.tur(anahtar), ayar = this.duzeni(t, await this.prisma.numaraDuzeni.findUnique({ where: { anahtar } }));
        const duzen = { ...ayar, onek: onek || ayar.onek };
        const mevcut = await t.mevcut(this.prisma, duzen.onek), kullanilan = new Set(mevcut);
        const sayac = { anahtar_yil: { anahtar: t.onekKaynagi ? `${anahtar}:${duzen.onek}` : anahtar, yil } };
        if (!(await this.prisma.numaraSayaci.findUnique({ where: sayac }))) {
            // Sayaç ilk kez açılırken eldeki en büyük numaradan sürer; aynı anda açan başka istek varsa onunki kalır.
            await this.prisma.numaraSayaci.upsert({ where: sayac, create: { ...sayac.anahtar_yil, son: Math.max(0, ...mevcut.map(n => siraOku(n, duzen.onek, yil))) }, update: {} });
        }
        for (; ;) {
            const { son } = await this.prisma.numaraSayaci.update({ where: sayac, data: { son: { increment: 1 } } });
            const no = numaraYaz(duzen, yil, son);
            if (!kullanilan.has(no)) return no;
        }
    }

    /** Kişi yalnızca düzenleyebildiği modüllerin satırlarını görür. */
    async liste(user: any) {
        const gorunen = new Set(numaraTurleri().filter(t => ayariDuzenler(user, t.modul)).map(t => t.anahtar));
        return (await this.hepsi()).filter(s => gorunen.has(s.anahtar));
    }

    private async hepsi() {
        const ayarlar = new Map((await this.prisma.numaraDuzeni.findMany()).map(a => [a.anahtar, a])), yil = new Date().getFullYear();
        return numaraTurleri().map(t => {
            const duzen = this.duzeni(t, ayarlar.get(t.anahtar));
            return { anahtar: t.anahtar, ad: t.ad, modul: t.modul, onekKaynagi: t.onekKaynagi ?? null, ...duzen, ornek: numaraYaz(duzen, yil, 1) };
        });
    }

    /** Kısaltmayı büyük harfe çevirir; biçimi bozuksa ya da başka kayıt türü kullanıyorsa kabul etmez. */
    async kisaltmaDenetle(ham: string, anahtar?: string): Promise<string> {
        const onek = ham.trim().toLocaleUpperCase('tr-TR');
        if (!/^[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9]{1,4}$/.test(onek)) throw new BadRequestException('Kısaltma 2-5 harf ya da rakamdan oluşur ve harfle başlar.');
        const ayni = (await this.hepsi()).find(s => s.anahtar !== anahtar && s.onek === onek);
        if (ayni) throw new ConflictException(`"${onek}" kısaltmasını ${ayni.ad} kullanıyor.`);
        return onek;
    }

    /** Kayıt türlerinin kullandığı kısaltmalar */
    kisaltmalar = async () => (await this.hepsi()).map(s => s.onek);

    duzen = async (anahtar: string) => this.duzeni(this.tur(anahtar), await this.prisma.numaraDuzeni.findUnique({ where: { anahtar } }));

    /** Denetim türünün adı değişince kısaltması ve sırası yeni ada geçer. */
    async anahtariDegistir(tx: Prisma.TransactionClient, eski: string, yeni: string, duzen: NumaraDuzeni) {
        await tx.numaraDuzeni.deleteMany({ where: { anahtar: { in: [eski, yeni] } } });
        await tx.numaraDuzeni.create({ data: { anahtar: yeni, ...duzen } });
        await tx.numaraSayaci.deleteMany({ where: { anahtar: yeni } });
        await tx.numaraSayaci.updateMany({ where: { anahtar: eski }, data: { anahtar: yeni } });
    }

    async guncelle(anahtar: string, dto: NumaraDuzeniDto, user: any) {
        const t = this.tur(anahtar);
        if (!ayariDuzenler(user, t.modul)) throw new ForbiddenException('Bu kaydın numara düzenini ilgili modülün yöneticisi değiştirir.');
        const satirlar = await this.hepsi(), onceki = satirlar.find(s => s.anahtar === anahtar)!;
        const onek = t.onekKaynagi ? t.onek : await this.kisaltmaDenetle(dto.onek, anahtar);
        const veri = { onek, bicim: dto.bicim, hane: dto.hane };
        await this.prisma.numaraDuzeni.upsert({ where: { anahtar }, create: { anahtar, ...veri }, update: veri });
        const yeni = numaraYaz(veri, new Date().getFullYear(), 1);
        await this.kayit.createLog({ action: 'Numara düzeni değiştirildi', details: `${t.ad}: ${onceki.ornek} yerine ${yeni}.`, targetType: 'NumaraDuzeni', targetId: anahtar });
        return { success: true };
    }
}
