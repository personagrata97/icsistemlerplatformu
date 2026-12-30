import { ROL } from '../permission-catalog';
import { rolKullanicisi } from '../../../test/rol-kullanicisi';
import { ForbiddenException } from '@nestjs/common';
import { getActiveGovernanceConfig } from '../../common/governance-config.types';
import { IndependenceGuard } from './independence.guard';

describe('IndependenceGuard', () => {
    let beyan: any;
    let engeller: any[];
    let bulgu: any;
    let aranmaz: boolean;
    const guard = () => new IndependenceGuard({
        independenceDeclaration: { findFirst: async () => beyan, findMany: async () => engeller },
        finding: { findUnique: async () => bulgu, findMany: async () => [], count: async () => 0 },
        auditWorkpaper: { findMany: async ({ where }: any) => (where.id.in.includes('k-gizli') ? [{ auditId: 'gizli' }] : []) },
        audit: { findMany: async ({ where }: any) => where.id.in.filter((i: string) => i === 'gizli' || i === 'acik').map((id: string) => ({ id })), count: async ({ where }: any) => where.AND[0].id.in.filter((i: string) => i !== 'gizli').length },
    } as any, { getAllAndOverride: (k: string) => k === 'beyanAranmaz' && aranmaz } as any);
    const istek = (rol: string, params = {}) => ({
        getHandler: () => null, getClass: () => null,
        switchToHttp: () => ({ getRequest: () => ({ user: rolKullanicisi(rol, { id: 'u1' }), params }) }),
    }) as any;

    beforeEach(() => { beyan = null; engeller = []; bulgu = null; aranmaz = false; });

    it('beyanı olmayan müfettişi durdurur, onaylı beyanla geçirir', async () => {
        await expect(guard().canActivate(istek(ROL.MUFETTIS))).rejects.toThrow('henüz vermediniz');
        beyan = { status: 'Geçerli' };
        await expect(guard().canActivate(istek(ROL.MUFETTIS))).resolves.toBe(true);
    });
    it.each([['Onay Bekliyor', 'inceleniyor'], ['İnceleme Bekliyor', 'inceleniyor'], ['Görev Alamaz', 'görev alamayacağınıza']])('%s durumundaki beyanla geçirmez', async (status, metin) => {
        beyan = { status };
        await expect(guard().canActivate(istek(ROL.GOZETIM))).rejects.toThrow(metin);
    });
    it('birimi yazılı çatışma bütün kayıtları kapatmaz', async () => {
        beyan = { status: 'İnceleme Bekliyor', birimler: '[{"id":"b","ad":"Kadıköy Şubesi"}]' };
        await expect(guard().canActivate(istek(ROL.MUFETTIS))).resolves.toBe(true);
    });
    it('müdür de yıllık beyan verir', async () => {
        await expect(guard().canActivate(istek(ROL.TEFTIS_MUDURU))).rejects.toThrow('henüz vermediniz');
    });
    it('müdür dahil herkesi çatışma bildirdiği denetimden ve o denetimin bulgusundan uzak tutar', async () => {
        engeller = [{ auditId: 'd1' }];
        beyan = { status: 'Geçerli' };
        await expect(guard().canActivate(istek(ROL.TEFTIS_MUDURU, { id: 'd1' }))).rejects.toThrow(ForbiddenException);
        await expect(guard().canActivate(istek(ROL.MUFETTIS, { id: 'd2' }))).resolves.toBe(true);
        bulgu = { auditId: 'd1' };
        await expect(guard().canActivate(istek(ROL.MUFETTIS, { id: 'b1' }))).rejects.toThrow(ForbiddenException);
    });
    it('kadro uçlarında ve kural kapalıyken yıllık beyan aramaz', async () => {
        aranmaz = true;
        await expect(guard().canActivate(istek(ROL.MUFETTIS))).resolves.toBe(true);
        aranmaz = false;
        const wf = getActiveGovernanceConfig().workflow;
        const eski = wf.requireIndependenceDeclaration;
        wf.requireIndependenceDeclaration = false;
        await expect(guard().canActivate(istek(ROL.MUFETTIS))).resolves.toBe(true);
        wf.requireIndependenceDeclaration = eski;
    });
    it('göremediği denetimi ve o denetimin çalışma kâğıdını hangi uçtan istenirse istensin bulunamadı sayar', async () => {
        beyan = { status: 'Geçerli' };
        await expect(guard().canActivate(istek(ROL.MUFETTIS, { id: 'gizli' }))).rejects.toThrow('Kayıt bulunamadı.');
        await expect(guard().canActivate(istek(ROL.MUFETTIS, { id: 'k-gizli' }))).rejects.toThrow('Kayıt bulunamadı.');
        await expect(guard().canActivate(istek(ROL.MUFETTIS, { auditId: 'acik' }))).resolves.toBe(true);
    });
});
