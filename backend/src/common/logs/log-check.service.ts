import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { NotificationService } from '../notification/notification.service';
import { PrismaService } from '../prisma.service';
import { istekBaglami, ZamanlanmisGorev } from '../request-context';
import { gizliAnahtar } from '../secret-keys';
import { eskiKayitOzeti, kayitOzeti, ZINCIR_BASI } from './log-chain';

const PAKET = 1000;
type Kontrol = { totalChecked: number; brokenCount: number; brokenSequence: number | null; brokenDate: Date | null; missingTail: boolean; lastSequence: number; lastHash: string };

const muhur = (k: Kontrol) => crypto.createHmac('sha256', gizliAnahtar('LOG_SIGNING_KEY'))
    .update(JSON.stringify([k.totalChecked, k.brokenCount, k.brokenSequence, k.brokenDate?.toISOString() ?? null, k.missingTail, k.lastSequence, k.lastHash])).digest('hex');

/**
 * İşlem kayıtlarının değiştirilip silinmediğini baştan sona denetler: sıra numarası atlamamalı, her kayıt öncekinin
 * özetini taşımalı, içerik özetle uyuşmalı. Zincir, en sondan silinen kayıtları tek başına göstermez; bunun için her
 * kontrolün ulaştığı son kayıt imzalanıp saklanır ve bir sonraki kontrolde yerinde olup olmadığına bakılır.
 */
@Injectable()
export class LogCheckService {
    private readonly logger = new Logger(LogCheckService.name);
    private suren: Promise<Awaited<ReturnType<LogCheckService['denetle']>>> | null = null;

    constructor(private readonly prisma: PrismaService, private readonly bildirimler: NotificationService) { }

    /** Aynı anda ikinci kez istenirse süren kontrolün sonucu verilir. */
    kontrolEt() {
        this.suren ??= this.denetle().finally(() => { this.suren = null; });
        return this.suren;
    }

    @ZamanlanmisGorev('15 3 * * *', 'İşlem kayıtlarının bütünlük kontrolü')
    async geceKontrolu(): Promise<void> {
        const sonuc = await this.kontrolEt();
        if (sonuc.valid) return;
        await this.bildirimler.notifyByPermission('ADMIN:LOG_VIEW', {
            title: 'İşlem Kayıtlarında Tutarsızlık', type: 'error', category: 'Güvenlik', module: 'settings', link: '/settings/logs',
            description: sonuc.missingTail ? 'Son kayıtlardan bir bölümü veritabanında bulunamadı.' : `${sonuc.brokenAt?.sequence}. kayıt sonradan değiştirilmiş ya da silinmiş olabilir.`,
        });
    }

    async sonKontrol() {
        const k = await this.prisma.logCheck.findFirst({ orderBy: { date: 'desc' } });
        return k && this.sun(k);
    }

    private async denetle() {
        let onceki = ZINCIR_BASI, sira = 0, imzaliBasladi = false;
        const k: Kontrol = { totalChecked: 0, brokenCount: 0, brokenSequence: null, brokenDate: null, missingTail: false, lastSequence: 0, lastHash: ZINCIR_BASI };
        const oncekiKontroller = await this.prisma.logCheck.findMany({ orderBy: { date: 'desc' }, take: 1 });
        for (;;) {
            const paket = await this.prisma.auditLog.findMany({ where: { sequence: { gt: sira } }, orderBy: { sequence: 'asc' }, take: PAKET });
            for (const s of paket) {
                const imzali = kayitOzeti(s.previousHash || ZINCIR_BASI, s) === s.hash;
                const eski = !imzaliBasladi && !imzali && eskiKayitOzeti(s.previousHash || ZINCIR_BASI, s) === s.hash;
                if (imzali) imzaliBasladi = true;
                if ((!imzali && !eski) || s.previousHash !== onceki || s.sequence !== sira + 1) {
                    k.brokenCount++;
                    if (k.brokenSequence === null) { k.brokenSequence = s.sequence; k.brokenDate = s.date; }
                }
                onceki = s.hash || ZINCIR_BASI;
                sira = s.sequence;
                k.totalChecked++;
            }
            if (paket.length < PAKET) break;
        }
        k.lastSequence = sira; k.lastHash = onceki;
        const son = oncekiKontroller[0];
        if (son) {
            const yerinde = son.lastSequence === 0 || await this.prisma.auditLog.findFirst({ where: { sequence: son.lastSequence, hash: son.lastHash }, select: { id: true } });
            // Kaybolan kayıt yeniden bulunana kadar durum her kontrolde sürer; aksi halde ikinci kontrol "sağlam" derdi.
            k.missingTail = !yerinde || son.seal !== muhur(son) || son.missingTail;
        }
        const kayit = await this.prisma.logCheck.create({ data: { ...k, startedBy: istekBaglami()?.userName ?? 'Sistem', seal: muhur(k) } });
        if (k.brokenCount || k.missingTail) this.logger.error(`İşlem kayıtlarında tutarsızlık: ilk bozuk kayıt ${k.brokenSequence ?? '-'}, kopukluk ${k.brokenCount}, eksik son kayıt ${k.missingTail ? 'var' : 'yok'}.`);
        return this.sun(kayit);
    }

    private sun = (k: Kontrol & { date: Date; startedBy: string }) => ({
        valid: !k.brokenCount && !k.missingTail, missingTail: k.missingTail, brokenCount: k.brokenCount, totalChecked: k.totalChecked, date: k.date, startedBy: k.startedBy,
        brokenAt: k.brokenSequence === null ? null : { sequence: k.brokenSequence, date: k.brokenDate! },
    });
}
