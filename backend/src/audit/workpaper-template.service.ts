import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { WorkpaperTemplate } from '@prisma/client';

import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';

@Injectable()
export class WorkpaperTemplateService {
    constructor(private prisma: PrismaService) { }

    async findAll(params?: PaginationParams) {
        await this.seedTemplates();
        const { page, pageSize, skip, take, sortBy, sortDir } = parsePaginationParams(params);
        const where = { isActive: true };
        const [items, total] = await Promise.all([
            this.prisma.workpaperTemplate.findMany({
                where,
                skip,
                take,
                orderBy: sortBy ? { [sortBy]: sortDir } : { name: 'asc' }
            }),
            this.prisma.workpaperTemplate.count({ where })
        ]);
        return buildPaginatedResponse(items, total, page, pageSize);
    }

    async findOne(id: string): Promise<WorkpaperTemplate> {
        const template = await this.prisma.workpaperTemplate.findUnique({
            where: { id }
        });
        if (!template) throw new NotFoundException('Şablon bulunamadı');
        return template;
    }

    async create(data: any): Promise<WorkpaperTemplate> {
        return this.prisma.workpaperTemplate.create({
            data: {
                name: data.name,
                code: data.code,
                category: data.category,
                description: data.description,
                templatePath: data.templatePath,
                format: data.format,
                isActive: true
            }
        });
    }

    async update(id: string, data: any): Promise<WorkpaperTemplate> {
        return this.prisma.workpaperTemplate.update({
            where: { id },
            data
        });
    }

    async delete(id: string): Promise<void> {
        await this.prisma.workpaperTemplate.delete({ where: { id } });
    }

    // Seed initial templates if none exist or upgrade legacy banking templates
    async seedTemplates() {
        const tfCount = await this.prisma.workpaperTemplate.count({
            where: { code: { startsWith: 'WP-TF-' } }
        });
        if (tfCount > 0) return;

        // Deactivate legacy commercial banking templates if present
        await this.prisma.workpaperTemplate.updateMany({
            where: { code: { in: ['WP-DEP-01', 'WP-LOAN-01'] } },
            data: { isActive: false }
        });

        const templates = [
            {
                name: 'Tasarruf Finansman Sözleşmesi ve 14 Gün Cayma Hakkı İnceleme Formu',
                code: 'WP-TF-01',
                category: 'Sözleşme ve Cayma',
                description: 'Sözleşme zorunlu unsurları, aydınlatma metni ve 14 gün içinde cayma taleplerinde organizasyon ücreti dahil tam iade kontrolleri.',
                format: 'XLSX',
                templatePath: '/templates/tf_contract_withdrawal_audit.xlsx'
            },
            {
                name: 'Çekiliş, Sıra Tespiti ve Noter Mutabakat Kontrol Çizelgesi',
                code: 'WP-TF-02',
                category: 'Çekiliş ve Tahsisat',
                description: 'Çekilişli gruplarda noter huzurunda yapılan sıra tespiti listelerinin sistem kayıtları ve katılımcı gruplarıyla mutabakatı.',
                format: 'XLSX',
                templatePath: '/templates/tf_draw_notary_reconciliation.xlsx'
            },
            {
                name: 'Tahsisat, Teslimat ve Teminat (İpotek/Rehin) Dosya İnceleme Kağıdı',
                code: 'WP-TF-03',
                category: 'Tahsisat ve Teslimat',
                description: 'Waiting period (%40 birikim ve asgari süre) şartları, ekspertiz raporu, ipotek/araç rehni tesisi ve satıcıya doğrudan ödeme kontrolleri.',
                format: 'XLSX',
                templatePath: '/templates/tf_allocation_delivery_review.xlsx'
            },
            {
                name: 'Tasarruf Fon Havuzu ve Şirket Özvarlık Ayrımı Doğrulama Tablosu',
                code: 'WP-TF-04',
                category: 'Fon Havuzu ve Finans',
                description: 'Tasarruf sahiplerinin birikimlerinin şirket hesaplarından ayrı izlenmesi, likidite karşılıkları ve katılım finans ilkelerine uyum testi.',
                format: 'XLSX',
                templatePath: '/templates/tf_fund_pool_segregation.xlsx'
            },
            {
                name: 'Organizasyon Ücreti, Fesih ve İade Hesaplamaları Çalışma Kağıdı',
                code: 'WP-TF-05',
                category: 'Finansal Kontroller',
                description: 'Organizasyon ücreti oranları, sözleşme fesihlerinde birikim iade vadeleri ve muhasebe tahakkuk doğruluğu incelemesi.',
                format: 'XLSX',
                templatePath: '/templates/tf_org_fee_termination_audit.xlsx'
            },
            {
                name: 'Şube Nakit, Kıymetli Evrak ve Fiziki Güvenlik Denetim Tutanağı',
                code: 'WP-TF-06',
                category: 'Şube Operasyonları',
                description: 'Şube kasa mevcudu, teminat senetleri muhafazası, arşiv güvenliği ve şube yetki limitleri kontrol tutanağı.',
                format: 'DOCX',
                templatePath: '/templates/tf_branch_operations_audit.docx'
            },
        ];

        for (const t of templates) {
            await this.create(t);
        }
    }
}
