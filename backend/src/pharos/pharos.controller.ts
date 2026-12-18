import { Controller, Post, Body, Get, UseInterceptors, UploadedFile, HttpException, HttpStatus, UseGuards, Req } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { PharosService } from './pharos.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('pharos')
export class PharosController {
    constructor(private readonly pharosService: PharosService) { }

    @Get('status')
    getStatus() {
        return this.pharosService.getStatus();
    }

    @Post('upload-document')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' }, { module: 'ADMIN', action: 'EDIT' })
    @UseInterceptors(FileInterceptor('file', {
        limits: { fileSize: 50 * 1024 * 1024 },
        fileFilter: (req: any, file: any, callback: any) => {
            const allowed = /\.(pdf|docx|doc|txt|md|csv|xlsx)$/i;
            if (!file.originalname.match(allowed)) {
                return callback(new HttpException('Pharos AI yalnızca PDF, Word, Excel, CSV ve Metin dosyalarını indeksleyebilir.', HttpStatus.BAD_REQUEST), false);
            }
            callback(null, true);
        }
    }))
    async uploadDocument(@UploadedFile() file: any, @Req() req: any) {
        if (!file || !file.buffer || file.buffer.length === 0) {
            throw new HttpException('Dosya bulunamadı veya boş.', HttpStatus.BAD_REQUEST);
        }

        // Magic-bytes doğrulaması (PDF, DOCX/XLSX ZIP, DOC OLE, veya UTF-8 metin)
        const hex = file.buffer.toString('hex', 0, 4).toUpperCase();
        const lowerName = String(file.originalname || '').toLowerCase();
        const isBinaryValid =
            (lowerName.endsWith('.pdf') && hex.startsWith('25504446')) ||
            ((lowerName.endsWith('.docx') || lowerName.endsWith('.xlsx')) && hex.startsWith('504B0304')) ||
            (lowerName.endsWith('.doc') && hex.startsWith('D0CF11E0')) ||
            lowerName.endsWith('.txt') || lowerName.endsWith('.md') || lowerName.endsWith('.csv');
        if (!isBinaryValid) {
            throw new HttpException('Dosya içeriği uzantısı ile uyuşmuyor (Magic-bytes doğrulaması başarısız).', HttpStatus.BAD_REQUEST);
        }

        try {
            const decodedName = /[ÃÄÅ]/.test(file.originalname || '')
                ? Buffer.from(file.originalname, 'latin1').toString('utf8')
                : file.originalname;
            const result = await this.pharosService.processDocument(file.buffer, decodedName, file.mimetype, req.user);
            return { success: true, message: result };
        } catch (error: any) {
            throw new HttpException({ success: false, error: error.message }, error.status || HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    @Post('enhance')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async enhanceFinding(@Body('findingData') findingData: any, @Req() req: any) {
        if (!findingData) {
            return { success: false, error: 'Bulgu verisi gerekli' };
        }

        try {
            const result = await this.pharosService.enhanceFinding(findingData, req.user);
            return { success: true, original: findingData, enhanced: result };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    @Post('analyze-finding')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async analyzeFinding(
        @Body() body: { findingTitle?: string; findingContent?: string; auditType?: string; department?: string },
        @Req() req: any,
    ) {
        const title = String(body?.findingTitle || '').trim();
        const content = String(body?.findingContent || '').trim();
        const queryText = [title, content].filter(Boolean).join(' ').slice(0, 1500);

        let ragMatches: Array<{ text: string; source: string; category: string; score: number }> = [];
        if (queryText) {
            try {
                ragMatches = await this.pharosService.getRagMatches(queryText);
            } catch {
                // RAG fallback
            }
        }

        const lower = `${title} ${content}`.toLocaleLowerCase('tr-TR');
        const riskLevel = /kritik|suistimal|dolandırıcılık|masak|yaptırım|yetkisiz erişim|veri sızıntısı/.test(lower)
            ? 'Kritik'
            : /yüksek|ihlal|eksik|kasa|mutabakat|parola|tahsisat|gecikme|limit/.test(lower)
            ? 'Yüksek'
            : /orta|yedekleme|dokümantasyon|prosedür|kayıt/.test(lower)
            ? 'Orta'
            : 'Düşük';

        let enhanced: any = null;
        try {
            enhanced = await this.pharosService.enhanceFinding(
                { title, description: content, auditType: body?.auditType, department: body?.department },
                req.user,
            );
        } catch {
            // Yerel kural bazlı mevzuat değerlendirmesiyle devam et
        }

        const suggestedCriteria = ragMatches
            .filter((m) => m.text && m.text.trim().length > 0)
            .slice(0, 4)
            .map((m) => ({
                text: m.text.trim().slice(0, 320),
                source: m.source || 'Kurum İç Mevzuatı',
                category: m.category || 'MEVZUAT',
            }));

        if (suggestedCriteria.length === 0) {
            if (/tahsisat|teslimat|havuz|çekiliş|sıra|fon/.test(lower)) {
                suggestedCriteria.push({
                    text: 'Tasarruf Finansman Şirketlerinin Kuruluş ve Faaliyet Esasları Hakkında Yönetmelik (Md. 20 - Fon Havuzu Yönetimi) uyarınca tasarruf fon havuzu tutarlarının şirket işletme hesaplarından ayrı takip edilmesi ve tahsisat kurallarına uyulması zorunludur.',
                    source: 'BDDK TFŞ Faaliyet Esasları Yönetmeliği Md. 20',
                    category: 'MEVZUAT',
                });
            }
            if (/masak|yaptırım|şüpheli|kimlik|tckn|ofac|pep|kara liste/.test(lower)) {
                suggestedCriteria.push({
                    text: '5549 Sayılı Suç Gelirlerinin Aklanmasının Önlenmesi Hakkında Kanun ve MASAK Genel Tebliği (Sıra No: 5, 19) uyarınca kimlik tespiti, yaptırım taraması ve şüpheli işlemlerin 10 iş günü içinde bildirimi zorunludur.',
                    source: '5549 SK / MASAK Tebliğleri',
                    category: 'MEVZUAT',
                });
            }
            if (/organizasyon ücreti|cayma|fesih|iade|taksit|sözleşme/.test(lower)) {
                suggestedCriteria.push({
                    text: '6361 Sayılı Kanun (Md. 39/A) uyarınca ilk 14 günde cayma halinde organizasyon ücreti dahil iade süreçleri, ayrılma halinde ise yasal iade süreleri ve sözleşme hükümleri eksiksiz uygulanmalıdır.',
                    source: '6361 Sayılı Kanun Md. 39/A',
                    category: 'MEVZUAT',
                });
            }
            if (/likidite|lyo|öz kaynak|finansman limiti|mali yükümlülük/.test(lower)) {
                suggestedCriteria.push({
                    text: '28.11.2025 RG 33091 Sayılı Likidite Yeterlilik Oranı Tebliği uyarınca haftalık LYO ortalamasının asgari %100, öz kaynak yeterlilik oranının asgari %3 ve toplam finansman sınırının en fazla %200 olması gerekmektedir.',
                    source: 'RG 33091 LYO Tebliği / TFŞ Yönetmeliği Md. 6, 22',
                    category: 'MEVZUAT',
                });
            }
            if (suggestedCriteria.length === 0) {
                suggestedCriteria.push({
                    text: '6361 Sayılı Finansal Kiralama, Faktoring, Finansman ve Tasarruf Finansman Şirketleri Kanunu ve BDDK İç Sistemler Yönetmeliği kapsamında iç kontrol ve risk izleme süreçlerinin etkin yürütülmesi zorunludur.',
                    source: '6361 Sayılı Kanun / BDDK İç Sistemler Yönetmeliği',
                    category: 'MEVZUAT',
                });
            }
            suggestedCriteria.push({
                text: 'IIA 2024 Küresel İç Denetim Standartları (GIAS) uyarınca bulgular kriter, mevcut durum, kök neden, etki ve ölçülebilir aksiyon önerisi içerecek şekilde dokümante edilmelidir.',
                source: 'IIA 2024 Küresel İç Denetim Standartları (GIAS)',
                category: 'DENETİM STANDARDI',
            });
        }

        const contentSuggestions: string[] = [];
        if (enhanced?.recommendation) contentSuggestions.push(String(enhanced.recommendation));
        if (enhanced?.rootCause) contentSuggestions.push(`Kök Neden Odak Noktası: ${String(enhanced.rootCause)}`);
        if (contentSuggestions.length === 0) {
            contentSuggestions.push(
                'Bulgu metninde kontrol boşluğunun kök nedenini ve etkilenen örneklem/işlem hacmini sayısal olarak belirtin.',
                'Sorumlu birim için ölçülebilir, termin tarihli ve doğrulama kanıtı tanımlı düzeltici aksiyon adımları ekleyin.',
            );
        }

        return {
            riskLevel: enhanced?.riskLevel || riskLevel,
            riskReason:
                enhanced?.riskReason ||
                `${body?.department ? `${body.department} kapsamındaki ` : ''}bulgu içeriği, mevzuat uyumu ve operasyonel kontrol etkisi açısından "${riskLevel}" risk düzeyinde değerlendirilmiştir.`,
            titleSuggestion: enhanced?.title || title,
            suggestedCriteria,
            contentSuggestions,
        };
    }

    @Post('rag-context')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' })
    async getRagContext(@Body('text') text: string) {
        if (!text) {
            return { success: false, error: 'Metin gerekli' };
        }

        try {
            const contextMatches = await this.pharosService.getRagContext(text);
            return { success: true, context: contextMatches };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    @Post('chat')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'CONTROL', action: 'VIEW' }, { module: 'COMPLIANCE', action: 'VIEW' }, { module: 'RISK', action: 'VIEW' }, { module: 'SANCTION', action: 'VIEW' })
    async chat(@Body() body: { message: string, history?: { role: string, content: string }[] }, @Req() req: any) {
        if (!body?.message || typeof body.message !== 'string' || !body.message.trim()) {
            return { success: false, error: 'Mesaj gerekli' };
        }
        if (body.message.length > 4000) {
            return { success: false, error: 'Mesaj uzunluğu 4000 karakteri aşamaz.' };
        }
        const safeHistory = Array.isArray(body.history)
            ? body.history.slice(-10).map((m) => ({
                role: m?.role === 'assistant' ? 'assistant' : 'user',
                content: String(m?.content || '').slice(0, 2000),
            }))
            : [];

        try {
            const response = await this.pharosService.chat(body.message.trim(), safeHistory, req.user);
            return { success: true, response };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    }

    @Get('knowledge-base/stats')
    @RequirePermissions({ module: 'AUDIT', action: 'VIEW' }, { module: 'ADMIN', action: 'VIEW' })
    async getKnowledgeBaseStats() {
        try {
            const stats = await this.pharosService.getKnowledgeBaseStats();
            return { success: true, ...stats };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    @Post('knowledge-base/refresh')
    @RequirePermissions({ module: 'AUDIT', action: 'EDIT' }, { module: 'ADMIN', action: 'EDIT' })
    async refreshKnowledgeBase() {
        try {
            const result = await this.pharosService.refreshVectorCache();
            return { success: true, message: `Bilgi bankası önbelleği yenilendi. ${result.count} parça yüklendi.` };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    @Post('knowledge-base/delete')
    @RequirePermissions({ module: 'AUDIT', action: 'DELETE' }, { module: 'ADMIN', action: 'DELETE' })
    async deleteDocument(@Body('source') source: string) {
        if (!source) {
            throw new HttpException('Kaynak dosya adı gerekli', HttpStatus.BAD_REQUEST);
        }
        try {
            const result = await this.pharosService.deleteDocumentChunks(source);
            return { success: true, message: `${result.source} dosyasından ${result.deleted} parça silindi.` };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }
}
