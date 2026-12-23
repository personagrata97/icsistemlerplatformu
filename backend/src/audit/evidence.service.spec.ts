import * as fs from 'fs';
import * as path from 'path';
import { NotFoundException } from '@nestjs/common';
import { ROL } from '../auth/permission-catalog';
import { rolKullanicisi } from '../../test/rol-kullanicisi';
import { EvidenceService } from './evidence.service';

describe('EvidenceService', () => {
    const DOSYA = path.join(process.cwd(), 'uploads', 'evidence', 'kanit-deneme.pdf');
    const user = rolKullanicisi(ROL.MUFETTIS);
    const kanit = { id: 'k1', kaynakTuru: 'BULGU', kaynakId: 'f1', dosyaId: 'kanit-deneme.pdf', ad: 'Tutanak', yukleyenId: 'baskasi', gecersizMi: false };
    let prisma: any;
    let servis: EvidenceService;

    beforeAll(() => { fs.mkdirSync(path.dirname(DOSYA), { recursive: true }); fs.writeFileSync(DOSYA, 'x'); });
    afterAll(() => fs.unlinkSync(DOSYA));
    beforeEach(() => {
        prisma = {
            evidence: { findUnique: jest.fn().mockResolvedValue(kanit), update: jest.fn().mockResolvedValue(kanit) },
            finding: { count: jest.fn().mockResolvedValue(1), findFirst: jest.fn().mockResolvedValue(null) },
        };
        servis = new EvidenceService(prisma);
    });

    it('bulguyu gören kanıtını indirir; dosya adı uzantısını korur', async () => {
        await expect(servis.dosya('k1', user)).resolves.toEqual({ yol: DOSYA, ad: 'Tutanak.pdf' });
    });

    it('bulguyu göremeyen kanıtı indiremez, doğrulayamaz, geçersiz kılamaz', async () => {
        prisma.finding.count.mockResolvedValue(0);
        await expect(servis.dosya('k1', user)).rejects.toThrow(NotFoundException);
        await expect(servis.verifyEvidence('k1', user)).rejects.toThrow(NotFoundException);
        await expect(servis.invalidateEvidence('k1', 'gerekçe', user)).rejects.toThrow(NotFoundException);
        await expect(servis.getEvidenceChain('f1', user)).rejects.toThrow(NotFoundException);
        expect(prisma.evidence.update).not.toHaveBeenCalled();
    });

    it('kanıt klasörünün dışına çıkılamaz', async () => {
        prisma.evidence.findUnique.mockResolvedValue({ ...kanit, dosyaId: '../../package.json' });
        await expect(servis.dosya('k1', user)).rejects.toThrow('Kanıt dosyası bulunamadı.');
    });

    it('yükleyen kendi kanıtını doğrulayamaz', async () => {
        prisma.evidence.findUnique.mockResolvedValue({ ...kanit, yukleyenId: user.id });
        await expect(servis.verifyEvidence('k1', user)).rejects.toThrow('Kendi yüklediğiniz kanıtı doğrulayamazsınız.');
    });
});
