import { BadRequestException } from '@nestjs/common';
import {
    isYearEndBlackout,
    validateFindingDueDate,
    SOLUTION_CATEGORIES,
    OFFICIAL_FINDING_STATUSES,
    MAX_DAYS_MATRIX,
} from './finding-policy.validator';

describe('FindingPolicyValidator (TFŞ Bulgu Takip Prosedürü & IIA Uyumu)', () => {
    it('should define all 4 official solution categories and status scopes', () => {
        expect(SOLUTION_CATEGORIES).toHaveLength(4);
        expect(OFFICIAL_FINDING_STATUSES.AUDIT_ONLY).toContain('Kapatıldı');
        expect(OFFICIAL_FINDING_STATUSES.AUDIT_ONLY).toContain('Risk Kabul Edildi');
        expect(OFFICIAL_FINDING_STATUSES.UNIT_SELECTABLE).not.toContain('Kapatıldı');
        expect(MAX_DAYS_MATRIX['Kritik']['Sistemsel geliştirme']).toBe(90);
    });

    it('should block action due dates inside year-end reporting blackout (1 Dec - 15 Jan)', () => {
        expect(isYearEndBlackout(new Date('2026-12-10'))).toBe(true);
        expect(isYearEndBlackout(new Date('2027-01-10'))).toBe(true);
        expect(isYearEndBlackout(new Date('2026-06-15'))).toBe(false);

        expect(() =>
            validateFindingDueDate({
                dueDate: '2026-12-20',
                notificationDate: '2026-11-01',
                risk: 'Orta',
                category: 'Sistemsel geliştirme',
            }),
        ).toThrow(BadRequestException);
    });

    it('should enforce branch audit 60-day maximum action limit', () => {
        expect(() =>
            validateFindingDueDate({
                dueDate: '2026-08-15',
                notificationDate: '2026-05-01',
                risk: 'Orta',
                category: 'Sistemsel geliştirme',
                isBranch: true,
            }),
        ).toThrow(BadRequestException);

        expect(() =>
            validateFindingDueDate({
                dueDate: '2026-06-15',
                notificationDate: '2026-05-01',
                risk: 'Orta',
                category: 'Sistemsel geliştirme',
                isBranch: true,
            }),
        ).not.toThrow();
    });

    it('should reject due dates exceeding the risk x solution category SLA matrix', () => {
        // Kritik + Politika = 30 gün (+5 gün tolerans = 35 gün)
        expect(() =>
            validateFindingDueDate({
                dueDate: '2026-07-15',
                notificationDate: '2026-05-01',
                risk: 'Kritik',
                category: 'Politika, prosedür, iş akışı ve kontrol noktası',
            }),
        ).toThrow(BadRequestException);

        expect(() =>
            validateFindingDueDate({
                dueDate: '2026-05-25',
                notificationDate: '2026-05-01',
                risk: 'Kritik',
                category: 'Politika, prosedür, iş akışı ve kontrol noktası',
            }),
        ).not.toThrow();
    });
});
