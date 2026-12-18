import { ForbiddenException } from '@nestjs/common';
import { JobProgressService } from './job-progress.service';

describe('JobProgressService', () => {
    let service: JobProgressService;

    beforeEach(() => {
        service = new JobProgressService();
    });

    it('başlatma, ilerleme güncelleme ve tamamlama yaşam döngüsünü doğru yönetir', () => {
        const started = service.start('job-1', 'u-1', 'Veri Yükleme', 'Başlatıldı', 5000);
        expect(started.status).toBe('running');
        expect(started.percent).toBe(5);
        expect(started.totalItems).toBe(5000);

        const updated = service.update('job-1', {
            stage: 'Kayıtlar işleniyor',
            percent: 45,
            processedItems: 2500,
        });
        expect(updated?.percent).toBe(45);
        expect(updated?.processedItems).toBe(2500);

        const completed = service.complete('job-1', '5000 kayıt yüklendi');
        expect(completed?.status).toBe('completed');
        expect(completed?.percent).toBe(100);
        expect(completed?.etaSeconds).toBe(0);
        expect(completed?.message).toBe('5000 kayıt yüklendi');
    });

    it('yüzde düşmesini engeller ve hata durumunda fail statüsüne geçer', () => {
        service.start('job-2', 'u-1', 'Tarama', 'Başladı');
        service.update('job-2', { percent: 60 });
        const clamped = service.update('job-2', { percent: 30 });
        expect(clamped?.percent).toBe(60);

        const failed = service.fail('job-2', 'Bağlantı hatası');
        expect(failed?.status).toBe('failed');
        expect(failed?.error).toBe('Bağlantı hatası');
    });

    it('başka kullanıcının job kaydına erişimi engeller (IDOR koruması)', () => {
        service.start('job-3', 'u-1', 'Özel İş', 'Devam ediyor');
        expect(() => service.get('job-3', { id: 'u-2', roles: [] })).toThrow(ForbiddenException);

        const ownerView = service.get('job-3', { id: 'u-1', roles: [] });
        expect(ownerView.jobId).toBe('job-3');
        expect((ownerView as any).ownerId).toBeUndefined();
    });

    it('kayıt henüz oluşturulmamışsa pending durumu döner', () => {
        const pending = service.get('unknown-job', { id: 'u-1', roles: [] });
        expect(pending.status).toBe('pending');
        expect(pending.percent).toBe(0);
    });
});
