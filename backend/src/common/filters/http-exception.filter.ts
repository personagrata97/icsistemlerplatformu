import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
    private readonly logger = new Logger(HttpExceptionFilter.name);

    catch(exception: unknown, host: ArgumentsHost) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse<Response>();
        const request = ctx.getRequest<Request>();

        const status =
            exception instanceof HttpException
                ? exception.getStatus()
                : HttpStatus.INTERNAL_SERVER_ERROR;

        let message = 'Sunucu hatası';
        const exceptionResponse = exception instanceof HttpException ? exception.getResponse() : null;

        if (exceptionResponse) {
            if (typeof exceptionResponse === 'string') {
                message = exceptionResponse;
            } else if (typeof exceptionResponse === 'object' && (exceptionResponse as any).message) {
                const msg = (exceptionResponse as any).message;
                message = Array.isArray(msg) ? msg.join(', ') : String(msg);
            }
        }

        // Sadece genel/İngilizce varsayılan mesajlar varsa Türkçe standart mesaja çevir; özel iş kuralı mesajlarını koru
        if (status === 400) {
            if (!message || message === 'Bad Request' || message === 'Sunucu hatası') {
                message = 'Girilen bilgiler eksik veya geçersiz. Lütfen formu kontrol edip tekrar deneyiniz.';
            }
        } else if (status === 401) {
            if (!message || message === 'Unauthorized' || message === 'Sunucu hatası') {
                message = 'Oturum süreniz doldu veya giriş yapmanız gerekiyor. Lütfen yeniden giriş yapınız.';
            }
        } else if (status === 403) {
            if (!message || message === 'Forbidden' || message === 'Forbidden resource' || message === 'Sunucu hatası') {
                message = 'Bu işlem için yetkiniz bulunmamaktadır. Gerekli yetki için sistem yöneticinizle iletişime geçiniz.';
            }
        } else if (status === 404) {
            if (!message || message === 'Not Found' || message.startsWith('Cannot ') || message === 'Sunucu hatası') {
                message = 'İstenen kayıt veya kaynak bulunamadı. Sayfayı yenileyip tekrar kontrol ediniz.';
            }
        } else if (status === 409) {
            if (!message || message === 'Conflict' || message === 'Sunucu hatası') {
                message = 'İşlem mevcut bir kayıt veya durumla çakışıyor. Lütfen güncel bilgileri kontrol ediniz.';
            }
        } else if (status === 413) {
            if (!message || message === 'Payload Too Large' || message === 'Sunucu hatası') {
                message = 'Yüklemeye çalıştığınız dosya izin verilen boyut sınırını aşıyor. Lütfen daha küçük bir dosya seçiniz.';
            }
        } else if (status === 429) {
            if (!message || message.includes('ThrottlerException') || message === 'Too Many Requests' || message === 'Sunucu hatası') {
                const reqUrl = String(request.url || '');
                if (reqUrl.includes('/ethics/query/') && reqUrl.includes('/message')) {
                    message = 'Üst üste çok fazla mesaj gönderdiniz. Güvenlik koruması nedeniyle lütfen 1 dakika bekleyip tekrar deneyiniz.';
                } else if (reqUrl.includes('/ethics/query/') && reqUrl.includes('/evidence')) {
                    message = 'Kısa sürede çok fazla dosya yüklediniz. Güvenlik koruması nedeniyle lütfen 1 dakika bekleyip tekrar deneyiniz.';
                } else if (reqUrl.includes('/ethics')) {
                    message = 'Üst üste çok fazla etik bildirim veya sorgulama işlemi yaptınız. Güvenlik koruması nedeniyle lütfen 1 dakika bekleyip tekrar deneyiniz.';
                } else if (reqUrl.includes('/auth/login')) {
                    message = 'Üst üste çok fazla giriş denemesi yaptınız. Güvenlik koruması nedeniyle lütfen 1 dakika bekleyip tekrar deneyiniz.';
                } else {
                    message = 'Üst üste çok fazla istek gönderdiniz. Güvenlik sınırına ulaşıldı; lütfen 1 dakika bekleyip tekrar deneyiniz.';
                }
            }
        } else if (status === 500) {
            message = 'Sunucu tarafında beklenmeyen bir hata oluştu. Lütfen biraz sonra tekrar deneyiniz; sorun sürerse teknik ekibe bildiriniz.';
            if (exception instanceof Error) {
                this.logger.error(`[500] ${request.method} ${request.url} — ${exception.message}`, exception.stack);
            }
        }

        response
            .status(status)
            .json({
                statusCode: status,
                timestamp: new Date().toISOString(),
                path: request.url,
                message: message,
                // Ekranın ayırt etmesi gereken durumlar (örneğin onayla geçilebilen çakışmalar)
                ...(typeof (exceptionResponse as any)?.code === 'string' ? { code: (exceptionResponse as any).code } : {}),
            });
    }
}
