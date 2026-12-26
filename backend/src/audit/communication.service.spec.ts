import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { ROL } from '../auth/permission-catalog';
import { CommunicationService } from './communication.service';
import { DENETIM } from './denetim-durumu';

const MUFETTIS = rolKullanicisi(ROL.MUFETTIS, { id: 'mufettis', displayName: 'M' });
const BASKA = rolKullanicisi(ROL.MUFETTIS, { id: 'baska', displayName: 'B' });

describe('Denetim yazışmaları ve toplantıları', () => {
    let prisma: any; let servis: CommunicationService; let denetim: any;
    const toplanti = { type: 'OPENING', title: 'Açılış', meetingDate: '2026-01-05T10:00:00.000Z', status: 'Gerçekleşti', minutes: 'Kapsam görüşüldü.' };
    beforeEach(() => {
        denetim = { id: 'a1', status: DENETIM.SAHADA, creatorId: null, supervisorId: null, teamMembers: [{ userId: 'mufettis' }] };
        prisma = {
            audit: { findFirst: jest.fn(async () => denetim) },
            auditCommunication: {
                findMany: jest.fn().mockResolvedValue([]), create: jest.fn(async ({ data }: any) => data), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
                findUniqueOrThrow: jest.fn().mockResolvedValue({ subject: 'K', status: 'Taslak' }), findFirst: jest.fn().mockResolvedValue({ subject: 'K' }),
                deleteMany: jest.fn().mockResolvedValue({ count: 0 }), count: jest.fn().mockResolvedValue(1),
            },
            auditMeeting: {
                findMany: jest.fn().mockResolvedValue([]), create: jest.fn(async ({ data }: any) => data), update: jest.fn(async ({ data }: any) => data),
                findFirst: jest.fn().mockResolvedValue({ id: 't1', title: 'Açılış', meetingDate: new Date('2026-01-05'), status: 'Planlandı', minutes: null }), delete: jest.fn(),
            },
        };
        Object.assign(prisma, { $transaction: (is: any) => is(prisma), auditTeamMember: { findMany: jest.fn().mockResolvedValue([]) }, orgUnit: { findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn().mockResolvedValue(null) } });
        servis = new CommunicationService(prisma, { createLog: jest.fn() } as any);
    });

    it('görülemeyen denetimin yazışması okunmaz', async () => {
        prisma.audit.findFirst.mockResolvedValue(null);
        await expect(servis.yazilar('a1', MUFETTIS)).rejects.toMatchObject({ status: 404 });
        await expect(servis.toplantilar('a1', MUFETTIS)).rejects.toMatchObject({ status: 404 });
        await expect(servis.toplantiSil('a1', 't1', MUFETTIS)).rejects.toMatchObject({ status: 404 });
        expect(JSON.stringify(prisma.audit.findFirst.mock.calls[0][0].where)).toContain('declarations');
    });

    it('denetimde görevli olmayan okur ama değiştiremez', async () => {
        expect((await servis.yazilar('a1', BASKA)).duzenlenebilir).toBe(false);
        expect((await servis.toplantilar('a1', MUFETTIS)).duzenlenebilir).toBe(true);
        await expect(servis.yaziEkle('a1', { type: 'OTHER', subject: 'K', content: 'M' }, BASKA)).rejects.toThrow('görevli olanlar');
        await expect(servis.toplantiEkle('a1', toplanti, BASKA)).rejects.toThrow('görevli olanlar');
    });

    it('gönderilen yazı değişmez ve silinmez, göndereni kaydedilir', async () => {
        expect(await servis.yaziEkle('a1', { type: 'OTHER', subject: 'K', content: 'M', status: 'Gönderildi' }, MUFETTIS)).toMatchObject({ sentById: 'mufettis', sentAt: expect.any(Date) });
        prisma.auditCommunication.updateMany.mockResolvedValue({ count: 0 });
        await expect(servis.yaziGuncelle('a1', 'y1', { subject: 'X' }, MUFETTIS)).rejects.toThrow('Gönderilmiş yazı değiştirilemez');
        await expect(servis.yaziSil('a1', 'y1', MUFETTIS)).rejects.toThrow('Gönderilmiş yazı silinemez');
        prisma.auditCommunication.count.mockResolvedValue(0);
        await expect(servis.yaziGuncelle('a1', 'y9', {}, MUFETTIS)).rejects.toMatchObject({ status: 404 });
    });

    it('gönderilen yazı gerekçeyle taslağa döner, gerçekleşen toplantı silinmez', async () => {
        await expect(servis.yaziGeriCek('a1', 'y1', 'Yanlış birime yazıldı.', MUFETTIS)).resolves.toBeTruthy();
        expect(prisma.auditCommunication.updateMany.mock.calls[0][0]).toMatchObject({ where: { status: 'Gönderildi' }, data: { status: 'Taslak', sentAt: null } });
        prisma.auditCommunication.updateMany.mockResolvedValue({ count: 0 });
        await expect(servis.yaziGeriCek('a1', 'y1', 'Yanlış birime yazıldı.', MUFETTIS)).rejects.toThrow('gönderilmiş yazı');
        await expect(servis.yaziGeriCek('a1', 'y1', 'Yanlış birime yazıldı.', BASKA)).rejects.toThrow('görevli olanlar');
        prisma.auditMeeting.findFirst.mockResolvedValue({ id: 't1', title: 'Açılış', status: 'Gerçekleşti' });
        await expect(servis.toplantiSil('a1', 't1', MUFETTIS)).rejects.toThrow('Gerçekleşen toplantı silinemez');
    });

    it('tamamlanan denetimde rapor yazısı yazılır, toplantı değişmez', async () => {
        denetim.status = DENETIM.TAMAMLANDI;
        await expect(servis.yaziEkle('a1', { type: 'FINAL_REPORT', subject: 'K', content: 'M' }, MUFETTIS)).resolves.toMatchObject({ status: 'Taslak' });
        await expect(servis.toplantiEkle('a1', toplanti, MUFETTIS)).rejects.toThrow('Toplantı kayıtları değiştirilemez');
        denetim.status = DENETIM.IPTAL;
        await expect(servis.yaziEkle('a1', { type: 'OTHER', subject: 'K', content: 'M' }, MUFETTIS)).rejects.toThrow('İptal edilen');
    });

    it('gerçekleşen toplantı ileri tarihli olamaz ve kararları yazılır', async () => {
        await expect(servis.toplantiEkle('a1', { ...toplanti, meetingDate: '2199-01-01' }, MUFETTIS)).rejects.toThrow('İleri tarihli');
        await expect(servis.toplantiGuncelle('a1', 't1', { status: 'Gerçekleşti' }, MUFETTIS)).rejects.toThrow('kararları yazın');
        await expect(servis.toplantiGuncelle('a1', 't1', { status: 'Gerçekleşti', minutes: 'Görüşüldü' }, MUFETTIS)).resolves.toMatchObject({ status: 'Gerçekleşti' });
    });
});
