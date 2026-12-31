import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { AsyncLocalStorage } from 'async_hooks';
import { istekBaglami } from './request-context';
import { degisenAlanlar, degisiklikMetni, kayitAdi, kayitIcerigi, verilenDegisiklik } from './logs/change-diff';
import { kaydinModulleri } from './logs/kayit-modulleri';
import { islemTuru, KAYDI_TUTULMAYANLAR, kayitTuruAdi, ortakTur } from './logs/log-catalog';
import { kayitOzeti, ZINCIR_BASI } from './logs/log-chain';
import type { KayitVerisi } from './logs/bekleyen-kayitlar';
import { dosyayaYaz } from './logs/log-file';


const SISTEM_ADLARI = new Set(['', 'system', 'sistem', 'system_cron']);
const BILDIRIM_SAHIBI = new Set(['ANONYMOUS', 'SYSTEM_ANONYMOUS']);
const YAZMA_ISLEMLERI: Record<string, { islem: string; fiil: string }> = {
    create: { islem: 'YENİ KAYIT', fiil: 'eklendi' },
    update: { islem: 'GÜNCELLEME', fiil: 'güncellendi' },
    delete: { islem: 'SİLME', fiil: 'silindi' },
    upsert: { islem: 'KAYIT/GÜNCELLEME', fiil: 'kaydedildi' },
    createMany: { islem: 'TOPLU KAYIT', fiil: 'toplu eklendi' },
    updateMany: { islem: 'TOPLU GÜNCELLEME', fiil: 'toplu güncellendi' },
    deleteMany: { islem: 'TOPLU SİLME', fiil: 'toplu silindi' },
};
const GENEL_ADLAR = new Set(Object.values(YAZMA_ISLEMLERI).map(y => y.islem));
const TOPLU_ORNEK = 20;
/** Kimlik alanının adı `id` olmayan kayıtlar (uyarı, sözleşme, gösterge) */
const KIMLIK_ALANI = new Map(Prisma.dmmf.datamodel.models.map(m => [m.name, m.fields.find(f => f.isId)?.name ?? 'id']));

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PrismaService.name);
    private kayitSirasi: Promise<any> = Promise.resolve();
    private readonly acikIslem = new AsyncLocalStorage<{ tx: any; bekleyenler: KayitVerisi[] }>();

    /**
     * Çok adımlı işlem sürerken işlem kayıtları bekletilir ve işlem onaylandıktan sonra yazılır.
     * Ayrı bağlantıdan yazmak veritabanını kilitler; geri alınan işlemin kaydı da kalmamalıdır.
     */
    override async $transaction(islem: any, secenekler?: any): Promise<any> {
        if (typeof islem !== 'function') return super.$transaction(islem, secenekler);
        const bekleyenler: KayitVerisi[] = [];
        // Prisma sorguları beklenene kadar başlamaz; bağlamın içinde beklenmezse işlem kaydı ayrı bağlantıdan yazılmaya kalkar.
        const sonuc = await super.$transaction((tx: any) => this.acikIslem.run({ tx, bekleyenler }, async () => await islem(tx)), secenekler);
        await this.kayitlariYaz(bekleyenler);
        return sonuc;
    }

    async kayitlariYaz(kayitlar: KayitVerisi[]): Promise<void> {
        for (const data of kayitlar) await this.auditLog.create({ data }).catch(e => this.logger.error('İşlem kaydı yazılamadı:', e));
    }

    /** Kayıt kuralları kurulumda bağlanır; sunucu açılırken başka servislerin yazdıkları da işlem kayıtlarına girer. */
    constructor() {
        super();
        this.islemKayitlariniBagla();
    }

    async onModuleInit() {
        await this.$connect();
        this.logger.log('Veritabanı bağlantısı kuruldu, işlem kayıtları açık.');
    }

    private islemKayitlariniBagla() {
        // İşlem kayıtları yalnızca eklenebilir; değiştirilemez ve silinemez.
        this.$use(async (params, next) => {
            if (params.model !== 'AuditLog') return next(params);
            if (['update', 'updateMany', 'upsert', 'delete', 'deleteMany', 'createMany'].includes(params.action)) {
                this.logger.error(`İşlem kaydı üzerinde yasak işlem engellendi: ${params.action}`);
                throw new Error('İşlem kayıtları değiştirilemez ve silinemez.');
            }
            if (params.action !== 'create') return next(params);

            const ham = params.args.data as KayitVerisi, data = this.kaydiHazirla(ham);
            const acik = this.acikIslem.getStore();
            if (ortakTur(data.targetType)) data.moduller = ham.moduller ?? await kaydinModulleri(acik?.tx ?? this, data.targetType, data.targetId).catch(() => null);
            if (acik) {
                acik.bekleyenler.push({ ...data, bagli: ham.bagli });
                return data;
            }
            if (istekBaglami()?.kayitlar?.ekle(data, GENEL_ADLAR.has(data.action), ham.bagli)) return data;
            const yaz = () => this.zincireEkle(params, next, data);
            const is = this.kayitSirasi.then(yaz, yaz);
            this.kayitSirasi = is.catch(() => undefined);
            return is;
        });

        // Her ekleme, güncelleme ve silme, yapan kişi ve değişen alanlarla birlikte kaydedilir.
        this.$use(async (params, next) => {
            const yazma = YAZMA_ISLEMLERI[params.action];
            if (!yazma || !params.model || KAYDI_TUTULMAYANLAR.has(params.model)) return next(params);
            const once = await this.oncekiHal(params);
            const sonuc = await next(params);
            try {
                const kayit = this.degisiklikKaydi(params, once, sonuc);
                if (kayit) kayit.auditId ??= await this.bulgununDenetimi(once?.findingId ?? sonuc?.findingId);
                if (kayit?.targetId) kayit.moduller = await kaydinModulleri(this.acikIslem.getStore()?.tx ?? this, params.model, kayit.targetId, Array.isArray(once) ? once[0] : once ?? sonuc);
                if (kayit) await this.auditLog.create({ data: kayit });
            } catch (e) {
                this.logger.error('Değişiklik kaydı yazılamadı:', e);
            }
            return sonuc;
        });
    }

    async onModuleDestroy() {
        await this.$disconnect();
    }

    /** Kullanıcı ve IP, çağıran koddan değil doğrulanmış oturumdan alınır. */
    private kaydiHazirla(ham: any): KayitVerisi {
        const baglam = istekBaglami();
        const verilen = String(ham.user ?? '').trim();
        const user = baglam?.userId ? baglam.userName
            : BILDIRIM_SAHIBI.has(verilen) ? 'Bildirim sahibi'
            : SISTEM_ADLARI.has(verilen.toLowerCase()) ? baglam?.userName
            : verilen;
        const targetType = ham.targetType || 'System', kimlikli = !!baglam?.userId || targetType === 'Auth';
        return {
            date: ham.date ? new Date(ham.date) : new Date(),
            user: user || 'Sistem',
            userId: baglam?.userId ?? ham.userId ?? null,
            action: ham.action,
            kind: ham.kind || islemTuru(ham.action, targetType),
            details: ham.details || '',
            targetType,
            targetId: ham.targetId ? String(ham.targetId) : null,
            auditId: ham.auditId ?? null,
            changeData: ham.changeData ? degisiklikMetni(verilenDegisiklik(targetType, ham.changeData) ?? {}) : null,
            // Etik bildirimi yapan kişinin adresi yazılmasın diye IP yalnızca oturumu olan kullanıcı ve oturum denemeleri için tutulur.
            ipAddress: kimlikli ? baglam?.ip ?? null : null,
            requestId: baglam?.istekId ?? null,
            device: kimlikli ? baglam?.cihaz ?? null : null,
        };
    }

    /** Birden çok sunucu aynı anda yazarsa sıra numarası çakışır; çakışan kayıt yeni sırayla yeniden denenir. */
    private async zincireEkle(params: Prisma.MiddlewareParams, next: (p: Prisma.MiddlewareParams) => Promise<any>, data: KayitVerisi) {
        for (let deneme = 1; ; deneme++) {
            const son = await this.auditLog.findFirst({ orderBy: { sequence: 'desc' }, select: { sequence: true, hash: true } });
            const previousHash = son?.hash || ZINCIR_BASI;
            const sirali = { ...data, sequence: (son?.sequence ?? 0) + 1 };
            const hash = kayitOzeti(previousHash, sirali as any);
            try {
                const sonuc = await next({ ...params, args: { ...params.args, data: { ...sirali, previousHash, hash } } });
                void dosyayaYaz({ ...sirali, previousHash, hash });
                return sonuc;
            } catch (e: any) {
                if (e?.code === 'P2002' && deneme < 10) continue;
                // Veritabanına yazılamayan kayıt da kaybolmaz; dosya kopyası açıksa oraya düşer.
                void dosyayaYaz({ ...data, veritabaninaYazilamadi: true });
                throw e;
            }
        }
    }

    private async oncekiHal(params: Prisma.MiddlewareParams): Promise<any> {
        const model = params.model as string;
        const tablo = (this.acikIslem.getStore()?.tx ?? this)[model.charAt(0).toLowerCase() + model.slice(1)];
        try {
            if (['update', 'delete', 'upsert'].includes(params.action)) return await tablo.findUnique({ where: params.args.where });
            if (['updateMany', 'deleteMany'].includes(params.action)) return await tablo.findMany({ where: params.args?.where, take: TOPLU_ORNEK });
        } catch (e) {
            this.logger.warn(`Değişiklik öncesi kayıt okunamadı (${model}): ${(e as Error).message}`);
        }
        return null;
    }

    /** Bulguya bağlı kayıtlar (aksiyon, mutabakat, süre uzatma) denetimin geçmişinde de görünür. */
    private async bulgununDenetimi(findingId?: string): Promise<string | null> {
        if (!findingId) return null;
        return (await (this.acikIslem.getStore()?.tx ?? this).finding.findUnique({ where: { id: findingId }, select: { auditId: true } }))?.auditId ?? null;
    }

    private degisiklikKaydi(params: Prisma.MiddlewareParams, once: any, sonuc: any): KayitVerisi | null {
        const model = params.model as string;
        const kimlik = KIMLIK_ALANI.get(model) ?? 'id';
        const gonderilen = params.action === 'upsert' ? params.args.update : params.args?.data;
        let { islem, fiil } = YAZMA_ISLEMLERI[params.action];
        let ad = '';
        let kaynak = sonuc;
        let degisiklik: Record<string, any> = {};

        // Durumu denetleyerek yazmak için tek kayda updateMany ya da deleteMany uygulanır; kaydı da tek kayıt olarak yazılır.
        const tek = ['updateMany', 'deleteMany'].includes(params.action) && typeof params.args?.where?.[kimlik] === 'string' && once?.length === 1 ? once[0] : null;
        if (tek) {
            if (!sonuc?.count) return null;
            ({ islem, fiil } = YAZMA_ISLEMLERI[params.action === 'updateMany' ? 'update' : 'delete']);
            kaynak = tek;
            degisiklik = params.action === 'updateMany' ? degisenAlanlar(model, tek, null, gonderilen) : kayitIcerigi(model, tek);
            if (!Object.keys(degisiklik).length) return null;
        } else if (params.action.endsWith('Many')) {
            const adet = sonuc?.count ?? 0;
            if (!adet) return null;
            const ornekler = (once || []).map((k: any) => kayitAdi(model, k)).filter(Boolean).slice(0, 5).join(', ');
            ad = `${adet} kayıt${ornekler ? `: ${ornekler}` : ''}`;
            kaynak = null;
            if (params.action === 'updateMany') degisiklik = kayitIcerigi(model, gonderilen);
        } else if (params.action === 'delete') {
            kaynak = { ...sonuc, ...once };
            degisiklik = kayitIcerigi(model, kaynak);
        } else if (params.action === 'create' || (params.action === 'upsert' && !once)) {
            ({ islem, fiil } = YAZMA_ISLEMLERI.create);
            degisiklik = kayitIcerigi(model, { ...(params.action === 'create' ? params.args.data : params.args.create), ...sonuc });
        } else {
            ({ islem, fiil } = YAZMA_ISLEMLERI.update);
            kaynak = { ...once, ...sonuc };
            degisiklik = degisenAlanlar(model, once, sonuc, gonderilen);
            if (once && !Object.keys(degisiklik).length) return null;
        }
        ad ||= kayitAdi(model, kaynak);
        // Toplu işlemde kimlik yerine { in: [...] } gibi bir koşul gelebilir, o tek bir kaydı göstermez.
        const kosul = params.args?.where?.[kimlik];
        const targetId = kaynak?.[kimlik] ?? (typeof kosul === 'object' ? null : kosul) ?? null;
        return {
            user: '',
            action: islem,
            details: `${kayitTuruAdi(model)} ${fiil}${ad ? ` (${ad})` : ''}.`,
            targetType: model,
            targetId: targetId ? String(targetId) : null,
            auditId: model === 'Audit' ? targetId : kaynak?.auditId ?? null,
            changeData: degisiklikMetni(degisiklik),
            bagli: Object.entries(kaynak ?? {}).filter(([alan, v]) => alan.endsWith('Id') && typeof v === 'string').map(([, v]) => v as string),
        };
    }
}
