import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import type { ListeSecenegi, Prisma } from '@prisma/client';
import { ayariDuzenler } from '../ayar-sahibi';
import { AuditLogService } from '../logs/audit-log.service';
import { BICIMLER, denetimAnahtari } from '../numara/numara';
import { NumaraService } from '../numara/numara.service';
import { PrismaService } from '../prisma.service';
import type { SecenekDto } from './liste.dto';
import { type Baglanti, LISTE_KODLARI, type ListeKodu, listeleriOku, listeTanimi, secenekler, varsayilanSecenekler } from './listeler';

const tablo = (db: Baglanti, ad: string) => (db as any)[ad];
const AYRAC = ', ';

/** Formlardaki seçim listelerinin ekrandan yönetimi */
@Injectable()
export class ListeService implements OnModuleInit {
    constructor(private prisma: PrismaService, private kayitlar: AuditLogService, private numaralar: NumaraService) { }

    async onModuleInit() {
        const dolu = new Set((await this.prisma.listeSecenegi.groupBy({ by: ['liste'] })).map(l => l.liste));
        const data = LISTE_KODLARI.filter(k => !dolu.has(k)).flatMap(liste => varsayilanSecenekler(liste).map(({ aktif, ...s }, i) => ({ liste, sira: i + 1, isActive: aktif, ...s })));
        if (data.length) await this.prisma.listeSecenegi.createMany({ data });
        await listeleriOku(this.prisma);
    }

    /** Formların kullandığı seçenekler; pasif olanlar eski kayıtları gösterebilmek için dahildir. */
    hepsi = () => Object.fromEntries(LISTE_KODLARI.map(k => [k, secenekler(k)]));

    async listeler(user: any) {
        const satirlar = await this.prisma.listeSecenegi.findMany({ select: { liste: true, isActive: true } });
        return LISTE_KODLARI.filter(k => ayariDuzenler(user, listeTanimi(k).modul)).map(kod => {
            const { ad, modul, aciklama } = listeTanimi(kod), l = satirlar.filter(s => s.liste === kod);
            return { kod, ad, modul, aciklama, secenek: l.filter(s => s.isActive).length, pasif: l.filter(s => !s.isActive).length };
        });
    }

    async liste(kod: string, user: any) {
        const k = this.yetkili(kod, user), { ad, modul, aciklama, ozellikler, sabit } = listeTanimi(k);
        const [satirlar, { sayi, serbest }] = await Promise.all([this.satirlar(this.prisma, k), this.kullanim(k)]);
        const adlar = new Set([...satirlar.map(s => s.ad), ...(sabit ?? [])]);
        return {
            kod: k, ad, modul, aciklama, ozellikler: ozellikler ?? {},
            secenekler: satirlar.map(({ id, ad, aciklama, ozellik, isActive }) => ({ id, ad, aciklama, ozellik, isActive, kayit: sayi.get(ad) ?? 0 })),
            // Serbest metin de yazılabilen alanda listede olmayan değer eksik sayılmaz.
            tanimsiz: serbest ? [] : [...sayi].filter(([ad]) => !adlar.has(ad)).map(([ad, kayit]) => ({ ad, kayit })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
        };
    }

    async ekle(kod: string, dto: SecenekDto, user: any) {
        const k = this.yetkili(kod, user), veri = await this.veri(this.prisma, k, dto);
        const onek = k === 'DENETIM_TURU' ? await this.numaralar.kisaltmaDenetle(dto.kisaltma ?? '') : null;
        const id = await this.prisma.$transaction(async tx => {
            const sira = (await this.satirlar(tx, k)).length + 1, { id } = await tx.listeSecenegi.create({ data: { liste: k, sira, ...veri }, select: { id: true } });
            if (onek) {
                const anahtar = denetimAnahtari(veri.ad), duzen = { onek, bicim: BICIMLER[0], hane: 2 };
                await tx.numaraDuzeni.upsert({ where: { anahtar }, create: { anahtar, ...duzen }, update: duzen });
            }
            return id;
        });
        await listeleriOku(this.prisma);
        return { id };
    }

    async guncelle(id: string, dto: SecenekDto, user: any) {
        const eski = await this.bul(id, user), kod = eski.liste as ListeKodu, veri = await this.veri(this.prisma, kod, dto, id);
        const duzen = kod === 'DENETIM_TURU' && veri.ad !== eski.ad ? await this.numaralar.duzen(denetimAnahtari(eski.ad)) : null;
        const degisen = await this.prisma.$transaction(async tx => {
            await tx.listeSecenegi.update({ where: { id }, data: veri });
            if (duzen) await this.numaralar.anahtariDegistir(tx, denetimAnahtari(eski.ad), denetimAnahtari(veri.ad), duzen);
            return veri.ad === eski.ad ? 0 : this.adiDegistir(tx, kod, eski.ad, veri.ad);
        }, { timeout: 60_000 });
        await listeleriOku(this.prisma);
        return { id, degisen };
    }

    async durum(id: string, aktif: boolean, user: any) {
        const s = await this.bul(id, user);
        if (!aktif && !(await this.prisma.listeSecenegi.count({ where: { liste: s.liste, isActive: true, id: { not: id } } }))) throw new ConflictException('Listede en az bir etkin seçenek kalır.');
        await this.prisma.listeSecenegi.update({ where: { id }, data: { isActive: aktif } });
        await listeleriOku(this.prisma);
        return { id };
    }

    async sil(id: string, user: any) {
        const s = await this.bul(id, user), kod = s.liste as ListeKodu;
        if ((await this.kullanim(kod)).sayi.get(s.ad)) throw new ConflictException('Bu seçenek kayıtlarda kullanıldığı için silinemez. Pasife alabilirsiniz.');
        if (s.isActive && !(await this.prisma.listeSecenegi.count({ where: { liste: kod, isActive: true, id: { not: id } } }))) throw new ConflictException('Listede en az bir etkin seçenek kalır.');
        await this.prisma.$transaction(async tx => {
            await tx.listeSecenegi.delete({ where: { id } });
            if (kod === 'DENETIM_TURU') await tx.numaraDuzeni.deleteMany({ where: { anahtar: denetimAnahtari(s.ad) } });
        });
        await listeleriOku(this.prisma);
        return { id };
    }

    async sirala(id: string, yon: 'yukari' | 'asagi', user: any) {
        const s = await this.bul(id, user);
        await this.prisma.$transaction(async tx => {
            const l = await this.satirlar(tx, s.liste), yer = l.findIndex(x => x.id === id), hedef = yer + (yon === 'yukari' ? -1 : 1);
            if (!l[hedef]) return;
            [l[yer], l[hedef]] = [l[hedef], l[yer]];
            for (const [i, x] of l.entries()) if (x.sira !== i + 1) await tx.listeSecenegi.update({ where: { id: x.id }, data: { sira: i + 1 } });
        });
        await listeleriOku(this.prisma);
        return { id };
    }

    /** Kayıtlarda geçen ama listede olmayan adı bir seçeneğe çevirir. */
    async bagla(ad: string, secenekId: string, user: any) {
        const s = await this.bul(secenekId, user), kod = s.liste as ListeKodu;
        if (secenekler(kod).some(x => x.ad === ad)) throw new ConflictException(`${ad} listede kayıtlı bir seçenek.`);
        return this.prisma.$transaction(async tx => {
            const degisen = await this.adiDegistir(tx, kod, ad, s.ad);
            if (!degisen) throw new NotFoundException('Bu adı taşıyan kayıt kalmamış.');
            await this.kayitlar.createLog({ action: 'Liste seçeneği eşleştirildi', details: `${listeTanimi(kod).ad}: ${ad} yerine ${s.ad}. ${degisen} kayıt.`, targetType: 'ListeSecenegi', targetId: s.id });
            return { degisen };
        }, { timeout: 60_000 });
    }

    private yetkili(kod: string, user: any): ListeKodu {
        if (!LISTE_KODLARI.includes(kod as ListeKodu)) throw new NotFoundException('Liste bulunamadı.');
        if (!ayariDuzenler(user, listeTanimi(kod as ListeKodu).modul)) throw new ForbiddenException('Bu listeyi ilgili modülün yöneticisi düzenler.');
        return kod as ListeKodu;
    }

    private async bul(id: string, user: any): Promise<ListeSecenegi> {
        const s = await this.prisma.listeSecenegi.findUnique({ where: { id } });
        if (!s) throw new NotFoundException('Seçenek bulunamadı.');
        this.yetkili(s.liste, user);
        return s;
    }

    private satirlar = (db: Baglanti, liste: string) => db.listeSecenegi.findMany({ where: { liste }, orderBy: [{ sira: 'asc' }, { ad: 'asc' }] });

    private async veri(db: Baglanti, kod: ListeKodu, dto: SecenekDto, id?: string) {
        const { ozellikler, kullanim, sabit } = listeTanimi(kod), ad = dto.ad.replace(/\s+/g, ' ').trim(), kucuk = ad.toLocaleLowerCase('tr-TR');
        if (dto.ozellik && !ozellikler?.[dto.ozellik]) throw new BadRequestException('Özellik geçersiz.');
        if (kullanim.some(k => k.coklu) && ad.includes(',')) throw new BadRequestException('Bu listede adın içinde virgül kullanılamaz.');
        if (kullanim.some(k => k.aciklamali) && ad.includes(':')) throw new BadRequestException('Bu listede adın içinde iki nokta kullanılamaz.');
        const digerleri = [...(await this.satirlar(db, kod)).filter(s => s.id !== id).map(s => s.ad), ...(sabit ?? [])];
        if (digerleri.some(x => x.toLocaleLowerCase('tr-TR') === kucuk)) throw new ConflictException(`${ad} listede var.`);
        return { ad, aciklama: dto.aciklama || null, ozellik: dto.ozellik || null };
    }

    /** Seçeneklerin kayıtlarda kaç kez geçtiği */
    private async kullanim(kod: ListeKodu) {
        const sayi = new Map<string, number>(), { kullanim } = listeTanimi(kod), adlar = secenekler(kod).map(s => s.ad);
        for (const { tablo: t, alan, kosul, coklu, aciklamali } of kullanim) {
            const gruplar: Record<string, any>[] = await tablo(this.prisma, t).groupBy({ by: [alan], where: kosul, _count: { _all: true } });
            for (const g of gruplar) {
                const deger: string | null = g[alan];
                if (!deger) continue;
                const parcalar = coklu ? deger.split(AYRAC) : [(aciklamali && adlar.find(a => deger.startsWith(`${a}: `))) || deger];
                for (const p of new Set(parcalar.map(x => x.trim()).filter(Boolean))) sayi.set(p, (sayi.get(p) ?? 0) + g._count._all);
            }
        }
        return { sayi, serbest: kullanim.some(k => k.aciklamali) };
    }

    private async adiDegistir(tx: Prisma.TransactionClient, kod: ListeKodu, eski: string, yeni: string): Promise<number> {
        let toplam = 0;
        for (const { tablo: t, alan, kosul, coklu, aciklamali } of listeTanimi(kod).kullanim) {
            const cevir = async (once: string, sonra: string) => { toplam += (await tablo(tx, t).updateMany({ where: { ...kosul, [alan]: once }, data: { [alan]: sonra } })).count; };
            if (!coklu) await cevir(eski, yeni);
            if (!coklu && !aciklamali) continue;
            const degerler: string[] = (await tablo(tx, t).groupBy({ by: [alan], where: { ...kosul, [alan]: { contains: eski } } })).map((g: any) => g[alan]);
            for (const d of degerler) {
                const parcalar = d.split(AYRAC).map(p => p.trim());
                if (coklu && parcalar.includes(eski)) await cevir(d, [...new Set(parcalar.map(p => (p === eski ? yeni : p)))].join(AYRAC));
                if (aciklamali && d.startsWith(`${eski}: `)) await cevir(d, yeni + d.slice(eski.length));
            }
        }
        return toplam;
    }
}
