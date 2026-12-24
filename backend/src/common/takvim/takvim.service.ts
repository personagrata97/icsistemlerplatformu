import { BadRequestException, ConflictException, Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { aktifTatilleriAyarla, gunAnahtari, tatilTakvimi } from '../is-gunu';
import { diniBayramlar } from './dini-bayram';
import { TatilDto } from './tatil.dto';

/** Sabit günler ve ilan edilmiş dini bayramlar; yalnızca liste boşken yazılır. Sonraki yılların bayramları hesaplanır. */
const ILK_TATILLER: [string, string, boolean?][] = [
    ['2000-01-01', 'Yılbaşı', true],
    ['2000-04-23', 'Ulusal Egemenlik ve Çocuk Bayramı', true],
    ['2009-05-01', 'Emek ve Dayanışma Günü', true],
    ['2000-05-19', "Atatürk'ü Anma, Gençlik ve Spor Bayramı", true],
    ['2017-07-15', 'Demokrasi ve Millî Birlik Günü', true],
    ['2000-08-30', 'Zafer Bayramı', true],
    ['2000-10-29', 'Cumhuriyet Bayramı', true],
    ['2026-03-20', 'Ramazan Bayramı 1. gün'], ['2026-03-21', 'Ramazan Bayramı 2. gün'], ['2026-03-22', 'Ramazan Bayramı 3. gün'],
    ['2026-05-27', 'Kurban Bayramı 1. gün'], ['2026-05-28', 'Kurban Bayramı 2. gün'], ['2026-05-29', 'Kurban Bayramı 3. gün'], ['2026-05-30', 'Kurban Bayramı 4. gün'],
    ['2027-03-09', 'Ramazan Bayramı 1. gün'], ['2027-03-10', 'Ramazan Bayramı 2. gün'], ['2027-03-11', 'Ramazan Bayramı 3. gün'],
    ['2027-05-16', 'Kurban Bayramı 1. gün'], ['2027-05-17', 'Kurban Bayramı 2. gün'], ['2027-05-18', 'Kurban Bayramı 3. gün'], ['2027-05-19', 'Kurban Bayramı 4. gün'],
];

@Injectable()
export class TakvimService implements OnApplicationBootstrap {
    private takvim = tatilTakvimi([]);

    constructor(private readonly prisma: PrismaService) { }

    async onApplicationBootstrap() {
        if ((await this.prisma.holiday.count()) === 0) {
            await this.prisma.holiday.createMany({
                data: ILK_TATILLER.map(([gun, name, isRecurring = false]) => ({ date: new Date(gun), name, isRecurring, type: isRecurring ? 'Ulusal' : 'Dini' })),
            });
        }
        await this.yukle();
    }

    private async yukle() {
        this.takvim = tatilTakvimi(await this.prisma.holiday.findMany({ select: { date: true, isRecurring: true, type: true } }), diniBayramlar);
        aktifTatilleriAyarla(this.takvim);
    }

    /** Seçilen yılın tatilleri; henüz onaylanmamış dini bayramlar "hesaplandi" işaretiyle gelir. */
    async listele(yil: number) {
        const kayitlar = await this.prisma.holiday.findMany();
        const girilen = kayitlar
            .map(({ id, date, name, type, isRecurring }) => ({ id, tarih: gunAnahtari(date), ad: name, tur: type, herYil: isRecurring, hesaplandi: false }))
            .filter(t => (t.herYil ? Number(t.tarih.slice(0, 4)) <= yil : t.tarih.startsWith(`${yil}-`)))
            .map(t => ({ ...t, gun: `${yil}${t.tarih.slice(4)}` }));
        const hesaplanan = this.takvim.hesaplanan(yil).filter(g => g.gun.startsWith(`${yil}-`)).map(({ gun, ad }) => ({ id: gun, tarih: gun, gun, ad, tur: 'Dini', herYil: false, hesaplandi: true }));
        return [...girilen, ...hesaplanan].sort((a, b) => a.gun.localeCompare(b.gun));
    }

    /** Hesaplanan bayram günlerini kalıcı kayda çevirir. */
    async onayla(yil: number) {
        const gunler = this.takvim.hesaplanan(yil);
        if (gunler.length === 0) throw new BadRequestException(`${yil} yılında onay bekleyen bayram günü yok.`);
        await this.prisma.holiday.createMany({ data: gunler.map(({ gun, ad }) => ({ date: new Date(gun), name: ad, type: 'Dini', isRecurring: false })) });
        await this.yukle();
    }

    async kaydet(dto: TatilDto, id?: string) {
        const date = new Date(dto.tarih);
        if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dto.tarih) throw new BadRequestException('Geçerli bir tarih girin.');
        if (await this.prisma.holiday.findFirst({ where: { date, id: { not: id } }, select: { id: true } })) {
            throw new ConflictException('Bu tarih için kayıtlı bir tatil var.');
        }
        const data = { date, name: dto.ad, type: dto.tur, isRecurring: dto.herYil };
        if (id) {
            await this.bul(id);
            await this.prisma.holiday.update({ where: { id }, data });
        } else {
            await this.prisma.holiday.create({ data });
        }
        await this.yukle();
    }

    async sil(id: string) {
        await this.bul(id);
        await this.prisma.holiday.delete({ where: { id } });
        await this.yukle();
    }

    private async bul(id: string) {
        if (!(await this.prisma.holiday.count({ where: { id } }))) throw new NotFoundException('Tatil kaydı bulunamadı.');
    }
}
