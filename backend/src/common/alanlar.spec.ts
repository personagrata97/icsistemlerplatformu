import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { IsString } from 'class-validator';
import { dogrulamaHatasi, EvetHayir, Kimlik, Kismi, Liste, Metin, Sayi, Secenek, Tarih } from './alanlar';

class Satir { @Metin('Ad', { zorunlu: true }) ad: string; }
class Govde {
    @Metin('Başlık', { zorunlu: true, enFazla: 10 }) baslik: string;
    @Metin('Not') not?: string;
    @Secenek('Risk düzeyi', ['Orta', 'Yüksek']) risk?: string;
    @Sayi('Gün', { tam: true, enCok: 100 }) gun?: number;
    @Tarih('Başlangıç') ilk?: string;
    @Kimlik('Birim') birimId?: string;
    @EvetHayir('Gizli') gizli?: boolean;
    @Liste('Satırlar', () => Satir) satirlar?: Satir[];
}
class KismiGovde extends Kismi(Govde) { }
class Eski { @IsString() title: string; }

const boru = new ValidationPipe({ whitelist: true, transform: true, exceptionFactory: dogrulamaHatasi });
const gecir = (govde: object, sinif: any = Govde) => boru.transform(govde, { type: 'body', metatype: sinif });

describe('İstek gövdesi kuralları', () => {
    it('sınıfta olmayan alan servise ulaşmaz; metin kırpılır, sayı ve evet/hayır çevrilir', async () => {
        expect({ ...(await gecir({ baslik: ' Ad ', gun: '12', gizli: 'true', birimId: '', status: 'Onaylandı' })) }).toEqual({ baslik: 'Ad', gun: 12, gizli: true, birimId: null });
    });

    it.each([
        [{}, 'Başlık'], [{ baslik: '  ' }, 'Başlık zorunludur.'], [{ baslik: 'x'.repeat(11) }, 'Başlık en fazla 10 karakter'], [{ baslik: { contains: '' } }, 'Başlık'],
        [{ baslik: 'a', risk: 'Çok' }, 'Risk düzeyi geçersiz.'], [{ baslik: 'a', gun: 'on' }, 'Gün'], [{ baslik: 'a', gun: -1 }, 'Gün sıfırdan küçük olamaz.'],
        [{ baslik: 'a', ilk: '2027-02-31' }, 'Başlangıç geçersiz.'], [{ baslik: 'a', ilk: '0207-02-01' }, 'Başlangıç geçersiz.'],
        [{ baslik: 'a', birimId: '../x' }, 'Birim geçersiz.'], [{ baslik: 'a', satirlar: [{ ad: 'a' }, {}] }, '2. satır: Ad'],
    ])('%j reddedilir', async (govde, ileti) => {
        await expect(gecir(govde)).rejects.toThrow(ileti);
    });

    it('güncellemede gönderilmeyen alan aranmaz, zorunlu alan boşaltılamaz', async () => {
        expect({ ...(await gecir({ not: 'x' }, KismiGovde)) }).toEqual({ not: 'x' });
        await expect(gecir({ baslik: '' }, KismiGovde)).rejects.toThrow('Başlık zorunludur.');
        await expect(gecir({ baslik: null }, KismiGovde)).rejects.toThrow('Başlık');
    });

    it('iletisi yazılmamış kural da Türkçe söylenir', async () => {
        await expect(gecir({ title: 5 }, Eski)).rejects.toThrow('Başlık metin olmalıdır.');
    });
});
