import { Prisma } from '@prisma/client';
import { BIRIM_ADI_ALANLARI, BIRIM_ADI_OLMAYAN } from './birim-adlari';

const modeller = Prisma.dmmf.datamodel.models;
const modelAdi = (tablo: string) => tablo.charAt(0).toUpperCase() + tablo.slice(1);

describe('birim adını tutan alanlar', () => {
    const tanimli = BIRIM_ADI_ALANLARI.map(a => `${modelAdi(a.tablo)}.${a.alan}`);

    it('şemadaki her birim alanı ya listede ya da nedeni yazılı ayrık alanlardadır', () => {
        const adaylar = modeller.flatMap(m => m.fields
            .filter(f => f.type === 'String' && !f.relationName && /^(.*department|.*[uU]nit(Name)?|birim(Adi|Id)?|.*Birim(i|Id|Adi)?)$/i.test(f.name))
            .map(f => `${m.name}.${f.name}`));
        // `unit` adlı alan göstergelerde ölçü birimidir.
        expect(adaylar.filter(a => !tanimli.includes(a) && !BIRIM_ADI_OLMAYAN[a] && !a.endsWith('.unit'))).toEqual([]);
    });

    it('listedeki alanlar şemada vardır ve metindir', () => {
        for (const a of [...tanimli, ...Object.keys(BIRIM_ADI_OLMAYAN)]) {
            const [model, alan] = a.split('.');
            expect([a, modeller.find(m => m.name === model)?.fields.find(f => f.name === alan)?.type]).toEqual([a, 'String']);
        }
    });

    it('açık kayıt koşullarındaki alanlar şemada vardır', () => {
        for (const { tablo, acik } of BIRIM_ADI_ALANLARI) for (const alan of Object.keys(acik?.kosul ?? {})) {
            expect([tablo, alan, modeller.find(m => m.name === modelAdi(tablo))!.fields.some(f => f.name === alan)]).toEqual([tablo, alan, true]);
        }
    });
});
