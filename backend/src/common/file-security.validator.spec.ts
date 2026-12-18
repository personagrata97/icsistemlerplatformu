import { BadRequestException } from '@nestjs/common';
import { validateUploadedFileSecurity } from './file-security.validator';

describe('FileSecurityValidator (Magic-Byte & Extension Guard)', () => {
    it('should accept valid PDF, XLSX (PK zip header) and plain CSV files', () => {
        expect(() =>
            validateUploadedFileSecurity(
                { originalname: 'rapor.pdf', buffer: Buffer.from('%PDF-1.7\n1 0 obj') },
                ['.pdf']
            )
        ).not.toThrow();

        expect(() =>
            validateUploadedFileSecurity(
                { originalname: 'portfoy.xlsx', buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]) },
                ['.xlsx', '.csv']
            )
        ).not.toThrow();

        expect(() =>
            validateUploadedFileSecurity(
                { originalname: 'veri.csv', buffer: Buffer.from('sozlesme_no,tutar\nSZ-1,100000\n') },
                ['.xlsx', '.csv']
            )
        ).not.toThrow();
    });

    it('should reject spoofed PDF carrying Windows PE (MZ) executable header', () => {
        expect(() =>
            validateUploadedFileSecurity(
                { originalname: 'zararli.pdf', buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]) },
                ['.pdf']
            )
        ).toThrow(BadRequestException);
    });

    it('should reject double-extension executable filenames like rapor.xlsx.exe', () => {
        expect(() =>
            validateUploadedFileSecurity(
                { originalname: 'rapor.xlsx.exe', buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04]) },
                ['.xlsx']
            )
        ).toThrow(BadRequestException);
    });

    it('should reject text files claiming to be XLSX without PK header', () => {
        expect(() =>
            validateUploadedFileSecurity(
                { originalname: 'sahte.xlsx', buffer: Buffer.from('bu gercek excel degil') },
                ['.xlsx']
            )
        ).toThrow(BadRequestException);
    });
});
