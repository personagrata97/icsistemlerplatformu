import { subeMi } from '../../audit/bulgu-suresi';
import { geciciVeritabani } from '../../../test/gecici-veritabani';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { AuditLogService } from '../logs/audit-log.service';
import { denetimAnahtari } from '../numara/numara';
import { NumaraService } from '../numara/numara.service';
import type { PrismaService } from '../prisma.service';
import { ListeService } from './liste.service';
import { LISTE_KODLARI, listedeOlmali, ozelligi, secenekler, varsayilani, varsayilanSecenekler } from './listeler';

describe('Seçim listeleri', () => {
    let db: PrismaService, kapat: () => Promise<void>, servis: ListeService, numaralar: NumaraService;
    const mudur = rolKullanicisi('TEFTIS_KURULU_MUDURU', { id: 'mudur' }), yonetici = { permissions: [{ module: 'ADMIN', action: 'PARAM_EDIT', scope: 'ALL' }] };
    const satir = async (kod: string, ad: string, user: any = mudur) => (await servis.liste(kod, user)).secenekler.find(s => s.ad === ad)!;
    const bulgu = (alanlar: object) => db.finding.create({ data: { auditId: 'd1', title: 'Bulgu', risk: 'Orta', status: 'Taslak', ...alanlar } });

    beforeAll(async () => {
        ({ db, kapat } = await geciciVeritabani('listeler'));
        const kayitlar = new AuditLogService(db);
        numaralar = new NumaraService(db, kayitlar);
        servis = new ListeService(db, kayitlar, numaralar);
        await servis.onModuleInit();
        await db.audit.create({ data: { id: 'd1', title: 'Kadıköy', type: 'Şube Denetimi', status: 'Taslak', startDate: '2026-12-01' } });
    }, 60_000);
    afterAll(() => kapat());

    it('ilk açılışta varsayılanları yazar, sonraki açılışta silinen seçeneği geri getirmez', async () => {
        await servis.sil((await satir('OLAY_TURU', 'Yetki Aşımı')).id, mudur);
        await servis.onModuleInit();
        expect(secenekler('OLAY_TURU').map(s => s.ad)).not.toContain('Yetki Aşımı');
        for (const k of LISTE_KODLARI) expect(new Set(varsayilanSecenekler(k).map(s => s.ad)).size).toBe(varsayilanSecenekler(k).length);
    });

    it('modül yöneticisi yalnızca kendi listelerini görür ve düzenler', async () => {
        expect(new Set((await servis.listeler(mudur)).map(l => l.modul))).toEqual(new Set(['audit', 'ethics']));
        expect(await servis.listeler(yonetici)).toHaveLength(LISTE_KODLARI.length);
        await expect(servis.liste('IZIN_TURU', mudur)).rejects.toThrow('ilgili modülün yöneticisi');
        await expect(servis.sil((await satir('IZIN_TURU', 'Ölüm İzni', yonetici)).id, mudur)).rejects.toThrow('ilgili modülün yöneticisi');
    });

    it('denetim türünün adı değişince denetim, numara sırası ve özel davranış yeni ada geçer', async () => {
        await db.audit.update({ where: { id: 'd1' }, data: { auditCode: await numaralar.sonraki(denetimAnahtari('Şube Denetimi'), { yil: 2026 }) } });
        const sube = await satir('DENETIM_TURU', 'Şube Denetimi');
        expect(await servis.guncelle(sube.id, { ad: 'Şube ve Temsilcilik Denetimi', ozellik: 'SUBE' }, mudur)).toMatchObject({ degisen: 1 });
        expect((await db.audit.findUnique({ where: { id: 'd1' } }))!.type).toBe('Şube ve Temsilcilik Denetimi');
        expect(await numaralar.sonraki(denetimAnahtari('Şube ve Temsilcilik Denetimi'), { yil: 2026 })).toBe('ŞUB-2026-02');
        expect(varsayilani('DENETIM_TURU', 'SUBE')).toBe('Şube ve Temsilcilik Denetimi');
    });

    it('yeni denetim türü kısaltmasıyla eklenir; kullanılan kısaltma ve aynı ad kabul edilmez', async () => {
        await expect(servis.ekle('DENETIM_TURU', { ad: 'Acente Denetimi', kisaltma: 'SÜR' }, mudur)).rejects.toThrow('Süreç Denetimi');
        await expect(servis.ekle('DENETIM_TURU', { ad: 'Acente Denetimi' }, mudur)).rejects.toThrow('Kısaltma');
        await expect(servis.ekle('DENETIM_TURU', { ad: 'uyum  denetimi', kisaltma: 'ACE' }, mudur)).rejects.toThrow('listede var');
        await servis.ekle('DENETIM_TURU', { ad: 'Acente Denetimi', kisaltma: 'ace' }, mudur);
        expect(await numaralar.sonraki(denetimAnahtari('Acente Denetimi'), { yil: 2026 })).toBe('ACE-2026-01');
    });

    it('birden çok kategorisi olan bulguda yalnızca o kategori değişir; açıklamalı kök neden korunur', async () => {
        const [b1, b2] = [await bulgu({ category: 'Finansal, İtibar', rootCause: 'Diğer: Yetki devri unutulmuş' }), await bulgu({ category: 'Finansal Olmayan' })];
        await servis.guncelle((await satir('BULGU_KATEGORISI', 'Finansal')).id, { ad: 'Mali' }, mudur);
        await servis.guncelle((await satir('KOK_NEDEN', 'Diğer')).id, { ad: 'Başka Neden', ozellik: 'ACIKLAMA' }, mudur);
        expect(await db.finding.findUnique({ where: { id: b1.id } })).toMatchObject({ category: 'Mali, İtibar', rootCause: 'Başka Neden: Yetki devri unutulmuş' });
        expect((await db.finding.findUnique({ where: { id: b2.id } }))!.category).toBe('Finansal Olmayan');
        await expect(servis.guncelle((await satir('BULGU_KATEGORISI', 'Mali')).id, { ad: 'Mali, İdari' }, mudur)).rejects.toThrow('virgül');
    });

    it('kullanılan seçenek silinmez, pasife alınır; listede olmayan ad bağlanır', async () => {
        const mali = await satir('BULGU_KATEGORISI', 'Mali');
        expect(mali.kayit).toBe(1);
        await expect(servis.sil(mali.id, mudur)).rejects.toThrow('pasife alınır');
        await servis.durum(mali.id, false, mudur);
        expect(secenekler('BULGU_KATEGORISI').find(s => s.ad === 'Mali')!.aktif).toBe(false);
        expect((await servis.liste('BULGU_KATEGORISI', mudur)).tanimsiz).toEqual([{ ad: 'Finansal Olmayan', kayit: 1 }]);
        expect(await servis.bagla('Finansal Olmayan', (await satir('BULGU_KATEGORISI', 'İtibar')).id, mudur)).toEqual({ degisen: 1 });
        expect((await servis.liste('BULGU_KATEGORISI', mudur)).tanimsiz).toEqual([]);
    });

    it('serbest alanda listede olmayan değer yalnızca kayıtta önceden varsa kabul edilir', () => {
        expect(() => listedeOlmali('BULGU_KATEGORISI', 'Kategori', 'İtibar, Uydurma')).toThrow('Uydurma');
        expect(() => listedeOlmali('BULGU_KATEGORISI', 'Kategori', 'İtibar, Eski Ad', 'Eski Ad')).not.toThrow();
        expect(() => listedeOlmali('KOK_NEDEN', 'Kök neden', 'Başka Neden: açıklama')).not.toThrow();
        expect(() => listedeOlmali('DISIPLIN_ONERISI', 'Disiplin önerisi', 'Karar Bekleniyor')).not.toThrow();
    });

    it('sıra değişir, son etkin seçenek kapatılamaz', async () => {
        await servis.sirala((await satir('BULGU_KATEGORISI', 'İtibar')).id, 'yukari', mudur);
        expect((await servis.liste('BULGU_KATEGORISI', mudur)).secenekler.map(s => s.ad).slice(-3)).toEqual(['İtibar', 'İş Sürekliliği', 'Diğer']);
        const l = (await servis.liste('OLAY_TURU', mudur)).secenekler;
        for (const s of l.slice(1)) await servis.durum(s.id, false, mudur);
        await expect(servis.durum(l[0].id, false, mudur)).rejects.toThrow('en az bir');
    });

    it('şube, adından değil organizasyon yapısındaki türünden anlaşılır', async () => {
        await db.orgUnit.createMany({ data: [{ code: 'KAD', name: 'Kadıköy', type: 'Şube' }, { code: 'ŞBY', name: 'Şube Yönetimi', type: 'Müdürlük' }] });
        expect(await subeMi(db, 'Süreç Denetimi', 'Kadıköy')).toBe(true);
        expect(await subeMi(db, 'Süreç Denetimi', 'Şube Yönetimi', null)).toBe(false);
        expect(await subeMi(db, 'Şube ve Temsilcilik Denetimi')).toBe(true);
        expect(ozelligi('BIRIM_TURU', null)).toBeNull();
    });
});
