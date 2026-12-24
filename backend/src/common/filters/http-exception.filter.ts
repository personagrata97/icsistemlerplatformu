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
            if (!message || message === 'Bad Request' || message === 'Sunucu hatası' || / in JSON|JSON input|Unexpected (token|end)|Multipart|boundary/i.test(message)) {
                message = 'Bilgiler eksik ya da geçersiz.';
            }
        } else if (status === 401) {
            if (!message || message === 'Unauthorized' || message === 'Sunucu hatası') {
                message = 'Oturumunuz sona erdi. Yeniden giriş yapın.';
            }
        } else if (status === 403) {
            if (!message || message === 'Forbidden' || message === 'Forbidden resource' || message === 'Sunucu hatası') {
                message = 'Bu işlem için yetkiniz yok. Yetki için sistem yöneticinize başvurun.';
            }
        } else if (status === 404) {
            if (!message || message === 'Not Found' || message.startsWith('Cannot ') || message === 'Sunucu hatası') {
                message = 'Kayıt bulunamadı.';
            }
        } else if (status === 409) {
            if (!message || message === 'Conflict' || message === 'Sunucu hatası') {
                message = 'Kayıt bu arada değişmiş. Sayfayı yenileyin.';
            }
        } else if (status === 413) {
            if (!message || message === 'Payload Too Large' || message === 'Sunucu hatası') {
                message = 'Dosya, izin verilen boyuttan büyük.';
            }
        } else if (status === 429) {
            if (!message || message.includes('ThrottlerException') || message === 'Too Many Requests' || message === 'Sunucu hatası') {
                const reqUrl = String(request.url || '');
                if (reqUrl.includes('/ethics/query/') && reqUrl.includes('/message')) {
                    message = 'Kısa sürede çok mesaj gönderdiniz. Bir dakika sonra yeniden deneyin.';
                } else if (reqUrl.includes('/ethics/query/') && reqUrl.includes('/evidence')) {
                    message = 'Kısa sürede çok dosya yüklediniz. Bir dakika sonra yeniden deneyin.';
                } else if (reqUrl.includes('/ethics')) {
                    message = 'Kısa sürede çok işlem yaptınız. Bir dakika sonra yeniden deneyin.';
                } else if (reqUrl.includes('/auth/login')) {
                    message = 'Çok fazla giriş denemesi yapıldı. Bir dakika sonra yeniden deneyin.';
                } else {
                    message = 'Kısa sürede çok işlem yaptınız. Bir dakika sonra yeniden deneyin.';
                }
            }
        } else if (status === 500) {
            message = 'İşlem tamamlanamadı. Biraz sonra yeniden deneyin; sürerse sistem yöneticinize bildirin.';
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
