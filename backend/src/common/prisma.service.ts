import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { AsyncLocalStorage } from 'async_hooks';
import { computeAuditLogHash } from './audit-log-chain.util';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PrismaService.name);
    private logChainQueue: Promise<any> = Promise.resolve();
    private readonly islemKayitlari = new AsyncLocalStorage<Prisma.AuditLogCreateArgs[]>();

    /**
     * Çok adımlı işlem sürerken işlem kayıtları bekletilir ve işlem onaylandıktan sonra yazılır.
     * Ayrı bağlantıdan yazmak veritabanını kilitler; geri alınan işlemin kaydı da kalmamalıdır.
     */
    override async $transaction(islem: any, secenekler?: any): Promise<any> {
        if (typeof islem !== 'function') return super.$transaction(islem, secenekler);
        const bekleyenler: Prisma.AuditLogCreateArgs[] = [];
        const sonuc = await this.islemKayitlari.run(bekleyenler, () => super.$transaction(islem, secenekler));
        for (const kayit of bekleyenler) {
            await this.auditLog.create(kayit).catch(e => this.logger.error('İşlem kaydı yazılamadı:', e));
        }
        return sonuc;
    }

    async onModuleInit() {
        await this.$connect();

        // WORM (Write Once Read Many) - Zincirleme AuditLog Middleware
        // Paralel yazımlarda zincirin çatallanmaması için sıralı kuyruk (mutex) kullanır.
        // AuditLog silme ve içerik değiştirme girişimleri mevzuat uyumu gereği kesinlikle engellenir.
        this.$use(async (params, next) => {
            if (params.model === 'AuditLog') {
                if (['delete', 'deleteMany', 'updateMany', 'upsert', 'createMany'].includes(params.action)) {
                    this.logger.error(`[WORM_VIOLATION] Denetim izi (AuditLog) yasaklı işlem engellendi: ${params.action}`);
                    throw new Error(`WORM Politikası: Denetim izi (AuditLog) kayıtları üzerinde '${params.action}' işlemi yasaktır.`);
                }
                if (params.action === 'update') {
                    const dataKeys = Object.keys(params.args?.data || {});
                    const isHashRepairOnly = dataKeys.length > 0 && dataKeys.every((k) => k === 'hash' || k === 'previousHash');
                    if (!isHashRepairOnly) {
                        this.logger.error(`[WORM_VIOLATION] Denetim izi (AuditLog) içerik değiştirme girişimi engellendi.`);
                        throw new Error('WORM Politikası: Denetim izi (AuditLog) kayıtları değiştirilemez.');
                    }
                }
                if (params.action === 'create') {
                    const runChainedWrite = async () => {
                        try {
                            const previousLog = await this.auditLog.findFirst({
                                orderBy: { id: 'desc' },
                                select: { hash: true }
                            });

                            const previousHash = previousLog?.hash || '0';
                            const hash = computeAuditLogHash(previousHash, params.args.data || {});

                            params.args.data = {
                                ...params.args.data,
                                previousHash,
                                hash
                            };
                        } catch (e) {
                            this.logger.error('WORM Hash hesaplama hatası:', e);
                            throw e;
                        }
                        return next(params);
                    };

                    const task = this.logChainQueue.then(runChainedWrite, runChainedWrite);
                    this.logChainQueue = task.catch(() => undefined);
                    return task;
                }
            }
            return next(params);
        });
        // Global CRUD Audit Trail Middleware (Merkezi İz Yönetimi)
        this.$use(async (params, next) => {
            const result = await next(params);
            
            // Eğer işlem kayıt edilecek bir CRUD işlemi ise Orijinal İşlemi bozmadan asenkron logla
            const isCrudAction = ['create', 'update', 'delete', 'createMany', 'updateMany', 'deleteMany', 'upsert'].includes(params.action);
            const isNotAuditLog = !['AuditLog', 'Notification', 'SanctionLog', 'RefreshToken', 'VerificationToken'].includes(params.model || ''); // Ignore noise tables
            
            if (isCrudAction && isNotAuditLog && params.model) {
                try {
                    const actionMap: Record<string, string> = {
                        create: 'YENİ KAYIT',
                        update: 'GÜNCELLEME',
                        delete: 'SİLME',
                        createMany: 'TOPLU KAYIT',
                        updateMany: 'TOPLU GÜNCELLEME',
                        deleteMany: 'TOPLU SİLME',
                        upsert: 'KAYIT/GÜNCELLEME'
                    };

                    const actionVerbMap: Record<string, string> = {
                        create: 'oluşturuldu',
                        update: 'güncellendi',
                        delete: 'silindi',
                        createMany: 'toplu olarak oluşturuldu',
                        updateMany: 'toplu olarak güncellendi',
                        deleteMany: 'toplu olarak silindi',
                        upsert: 'kaydedildi'
                    };

                    const modelTranslator: Record<string, string> = {
                        Audit: 'Denetim planı',
                        Finding: 'Bulgu',
                        Action: 'Aksiyon planı',
                        AuditableUnit: 'Denetim birimi',
                        Process: 'Süreç',
                        Risk: 'Risk',
                        Control: 'Kontrol',
                        ControlItem: 'Kontrol envanteri',
                        ControlTest: 'Kontrol testi',
                        ControlDeficiency: 'Kontrol eksikliği',
                        ControlEvidence: 'Kontrol kanıtı',
                        ControlSelfAssessment: 'Birim öz değerlendirmesi',
                        RiskLimit: 'Risk limiti',
                        RiskAlert: 'Risk uyarısı',
                        RiskAction: 'Risk aksiyonu',
                        RiskActionEvidence: 'Risk aksiyon kanıtı',
                        SanctionList: 'Yaptırım listesi',
                        SanctionEntity: 'Yaptırım kaydı',
                        SanctionMatch: 'Yaptırım eşleşmesi',
                        SanctionParameter: 'Yaptırım parametresi',
                        SanctionScanHistory: 'Yaptırım tarama geçmişi',
                        ReputationSignal: 'İtibar sinyali',
                        EddRecord: 'EDD kaydı',
                        User: 'Kullanıcı hesabı',
                        Role: 'Kullanıcı rolü',
                        RolePermission: 'Rol yetkisi',
                        UserRole: 'Kullanıcı rol ataması',
                        Document: 'Doküman',
                        AiDocument: 'Bilgi bankası dokümanı',
                        CompanyDocument: 'Kurumsal mevzuat/prosedür',
                        GovernanceConfigVersion: 'Yönetişim yapılandırması',
                        AuditWorkpaper: 'Çalışma kağıdı',
                        AuditSample: 'Örneklem kaydı',
                        AuditTimesheet: 'Zaman çizelgesi',
                        AuditTest: 'Denetim testi',
                        AuditFollowUp: 'Bulgu takip kaydı',
                        AuditConciliation: 'Mutabakat kaydı',
                        EthicsReport: 'Etik bildirim',
                        OrganizationNode: 'Organizasyon birimi',
                        JobTitle: 'Ünvan tanımı',
                        MultiYearAuditPlan: 'Çok yıllı denetim planı',
                        IndependenceDeclaration: 'Bağımsızlık beyanı',
                        QualityAssessment: 'Kalite değerlendirmesi',
                        Questionnaire: 'Soru formu',
                        Sample: 'Örneklem'
                    };

                    const trModel = modelTranslator[params.model as string] || params.model || 'Sistem';
                    const verb = actionVerbMap[params.action] || 'işlem gördü';

                    let targetId = params.args?.where?.id || result?.id || null;
                    if (!targetId && params.args?.data?.id) targetId = params.args.data.id;
                    
                    // Veriden güncelleyen/yaratan kişiyi bulmaya çalış
                    let actionUser = 'Sistem';
                    if (params.args?.data?.updatedBy) actionUser = params.args.data.updatedBy;
                    else if (params.args?.data?.createdBy) actionUser = params.args.data.createdBy;
                    else if (params.args?.data?.userId) actionUser = params.args.data.userId;
                    else if (params.args?.data?.deletedById) actionUser = params.args.data.deletedById;

                    // KVKK / Gizlilik: Şifre, PII, token ve büyük ikili/JSON alanları loga yazmadan sansürle
                    const redactedKeys = new Set([
                        'password', 'passwordhash', 'token', 'refreshtoken', 'accesstoken', 'fasttracktoken',
                        'secret', 'secretkey', 'apikey', 'pin',
                        'tcno', 'tckn', 'tcknvkn', 'vkn', 'tc_kimlik', 'kimlikno', 'pasaportno', 'vergino',
                        'devralantckn', 'alacaklivkntckn', 'alacakliiban',
                        'iban', 'phone', 'phonenumber', 'telefon', 'telefonno', 'salary',
                    ]);
                    const omittedBlobKeys = new Set(['selectedItems', 'content', 'buffer', 'fileBuffer', 'embedding', 'rawPayload']);
                    const sanitizeForLog = (input: any, depth = 0): any => {
                        if (depth > 3 || input === null || input === undefined) return input;
                        if (Array.isArray(input)) return input.length > 20 ? `[${input.length} kayıt]` : input.map(v => sanitizeForLog(v, depth + 1));
                        if (input instanceof Date) return input.toISOString();
                        if (typeof input !== 'object') return input;
                        const out: Record<string, any> = {};
                        for (const [k, v] of Object.entries(input)) {
                            const kl = k.toLowerCase();
                            if (omittedBlobKeys.has(k)) {
                                out[k] = '[İÇERİK GİZLENDİ]';
                            } else if (redactedKeys.has(kl) || kl.includes('password') || kl.includes('secret') || kl.includes('tckn') || kl.includes('iban')) {
                                out[k] = '***';
                            } else {
                                out[k] = sanitizeForLog(v, depth + 1);
                            }
                        }
                        return out;
                    };

                    const sanitizedData = sanitizeForLog(params.args?.data || {});
                    let changeDataStr = params.action.includes('delete') ? null : JSON.stringify(sanitizedData);
                    if (changeDataStr && changeDataStr.length > 4000) {
                        changeDataStr = changeDataStr.slice(0, 3980) + '...(kısaltıldı)';
                    }

                    // AuditLog oluştur (Geçerli hashleme bu tabloda tetiklenecek WORM middleware ile kendi çalışacak)
                    const kayit: Prisma.AuditLogCreateArgs = {
                        data: {
                            user: actionUser,
                            action: actionMap[params.action] || params.action.toUpperCase(),
                            details: `${trModel} ${verb}.`,
                            targetType: params.model,

                            targetId: targetId ? String(targetId) : null,
                            changeData: changeDataStr !== '{}' && changeDataStr !== 'null' ? changeDataStr : null
                        }
                    };
                    const bekleyenler = this.islemKayitlari.getStore();
                    if (bekleyenler) bekleyenler.push(kayit);
                    else await this.auditLog.create(kayit);
                } catch (e) {
                    this.logger.error('Global Audit Trail (CRUD Loglama) hatası:', e);
                }
            }
            
            return result;
        });

        this.logger.log('Veritabanı bağlantısı kuruldu. Mevzuat Uyumu ve Global İz (CRUD) Middleware aktif.');
    }

    async onModuleDestroy() {
        await this.$disconnect();
    }
}
