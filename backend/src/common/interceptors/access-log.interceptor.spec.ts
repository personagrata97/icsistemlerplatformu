import { Reflector } from '@nestjs/core';
import { lastValueFrom, of, throwError } from 'rxjs';
import { AccessLogInterceptor, GoruntulemeKaydi } from './access-log.interceptor';

class Uc {
    @GoruntulemeKaydi('Finding') tek() { /* örnek uç */ }
    @GoruntulemeKaydi('SuspiciousTransaction') liste() { /* örnek uç */ }
    isaretsiz() { /* örnek uç */ }
}

describe('Görüntüleme kaydı', () => {
    const auditLogService = { createLog: jest.fn().mockResolvedValue(null) };
    const kesici = new AccessLogInterceptor(new Reflector(), auditLogService as any);
    const baglam = (yontem: keyof Uc, params: any = {}) => ({
        getHandler: () => Uc.prototype[yontem],
        switchToHttp: () => ({ getRequest: () => ({ params }) }),
    }) as any;
    beforeEach(() => auditLogService.createLog.mockClear());

    it('işaretli uçta kaydın kimliğiyle yazılır', async () => {
        await lastValueFrom(kesici.intercept(baglam('tek', { id: 'b1' }), { handle: () => of({}) }));
        expect(auditLogService.createLog).toHaveBeenCalledWith({ action: 'VIEW', details: 'Bulgu görüntülendi.', targetType: 'Finding', targetId: 'b1' });
    });

    it('listede kimlik olmadan yazılır', async () => {
        await lastValueFrom(kesici.intercept(baglam('liste'), { handle: () => of([]) }));
        expect(auditLogService.createLog.mock.calls[0][0]).toMatchObject({ targetId: null, details: 'Şüpheli işlem listesi görüntülendi.' });
    });

    it('işaretsiz uçta ve hata dönen istekte yazılmaz', async () => {
        await lastValueFrom(kesici.intercept(baglam('isaretsiz', { id: 'x' }), { handle: () => of({}) }));
        await expect(lastValueFrom(kesici.intercept(baglam('tek', { id: 'x' }), { handle: () => throwError(() => new Error('yetki yok')) }))).rejects.toThrow();
        expect(auditLogService.createLog).not.toHaveBeenCalled();
    });
});
