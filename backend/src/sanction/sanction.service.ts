import { Prisma } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { parsePaginationParams, buildPaginatedResponse, PaginationParams } from '../common/pagination.util';
import { aramaKosulu } from '../common/arama';
import { ESLESME } from './eslesme/eslesme-akisi';

const ALLOWED_HISTORY_SORT_FIELDS = ['baslangic', 'bitis', 'tarananKayitSayisi', 'eslesmeSayisi', 'tetikleyici'];

@Injectable()
export class SanctionService {
    constructor(
        private prisma: PrismaService,
    ) {}

    async getDashboardStats() {
        const sayi = (durum: string) => this.prisma.sanctionMatch.count({ where: { durum } });
        const [yuksek, bekleyen, onayda, dogrulanan] = await Promise.all([sayi(ESLESME.ACIK), sayi(ESLESME.INCELEMEDE), sayi(ESLESME.ONAYDA), sayi(ESLESME.DOGRULANDI)]);
        return { yuksek, bekleyen, onayda, dogrulanan };
    }

    async getHistory(sorgu: PaginationParams & { ara?: string; neden?: string }) {
        const { page, pageSize, skip, take } = parsePaginationParams(sorgu);
        const where: Prisma.SanctionScreeningWhereInput = {
            ...(sorgu.neden ? { tetikleyici: { in: String(sorgu.neden).split(',') } } : {}),
            ...aramaKosulu(sorgu.ara, ['calistiran']),
        };
        const alan = ALLOWED_HISTORY_SORT_FIELDS.includes(sorgu.sortBy ?? '') ? sorgu.sortBy! : 'baslangic';
        const [toplam, satirlar] = await Promise.all([
            this.prisma.sanctionScreening.count({ where }),
            this.prisma.sanctionScreening.findMany({ where, orderBy: [{ [alan]: sorgu.sortDir === 'asc' ? 'asc' : 'desc' }, { id: 'asc' }], skip, take }),
        ]);
        return buildPaginatedResponse(satirlar, toplam, page, pageSize);
    }

}
