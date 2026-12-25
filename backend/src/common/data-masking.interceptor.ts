import {
    Injectable,
    NestInterceptor,
    ExecutionContext,
    CallHandler,
    StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../auth/decorators/permissions.decorator';
import { YetkiKodu } from '../auth/permission-catalog';
import { yetkiliMi } from '../auth/permission.util';

const ALWAYS_STRIP_FIELDS = new Set(['passwordHash', 'password']);

const SENSITIVE_PII_FIELDS = new Set([
    'tcNo',
    'tckn',
    'tcknVkn',
    'vkn',
    'tc_kimlik',
    'phone',
    'phoneNumber',
    'telefon',
    'telefonNo',
    'email',
    'eposta',
    'birthDate',
    'dogumTarihi',
    'address',
    'adres',
    'salary',
    'iban',
    'alacakliIban',
    'aylikGelir',
    'vergiNo',
    'pasaportNo',
    'secret',
]);

@Injectable()
export class DataMaskingInterceptor implements NestInterceptor {
    constructor(private reflector: Reflector) { }

    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const request = context.switchToHttp().getRequest();
        const user = request.user;
        const acik = this.maskesizGorebilir(context, user);

        return next.handle().pipe(
            map((data) => {
                if (!data || data instanceof StreamableFile || Buffer.isBuffer(data)) return data;

                if (acik) {
                    return this.stripForbiddenFieldsOnly(data);
                }

                // Kullanıcı kendi verisini görüyorsa PII maskeleme YAPMA
                if (user && !Array.isArray(data) && typeof data === 'object' && !(data instanceof Date)) {
                    const dataId = data.id || data.userId || data.staffId;
                    if (dataId && dataId === user.id) {
                        return this.stripForbiddenFieldsOnly(data);
                    }
                }

                // Diğer durumlarda hassas verileri maskele (Date / Decimal / Buffer bozulmadan)
                return this.maskSensitiveData(data);
            }),
        );
    }

    /** Ucun ait olduğu modülde "kişisel veriyi maskesiz görme" yetkisi aranır; yetki tanımlı olmayan ortak uçlarda maskeleme yapılmaz. */
    private maskesizGorebilir(context: ExecutionContext, user: any): boolean {
        const gereken = this.reflector.getAllAndOverride<YetkiKodu[]>(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);
        if (!gereken?.length) return Boolean(user);
        // Etik bildirimlerde kimlik bilgisini servis kendisi yönetir; rol atama ekranı e-postayı göstermek zorundadır.
        if (gereken.some(k => k.startsWith('ETHICS:') && yetkiliMi(user, k)) || gereken.some(k => k.startsWith('ADMIN:'))) return true;
        // Şüpheli işlemi inceleyen, bildirime yazacağı kimlik bilgisini görür; maskeli değer bildirim dosyasına kaydedilmesin.
        if (gereken.some(k => (k === 'SANCTION:CASE_WORK' || k === 'SANCTION:CASE_DECIDE') && yetkiliMi(user, k))) return true;
        const moduller = gereken.map(k => k.split(':')[0]);
        return (['AUDIT:PII_VIEW', 'CONTROL:PII_VIEW', 'RISK:PII_VIEW', 'SANCTION:PII_VIEW'] as YetkiKodu[])
            .some(k => moduller.includes(k.split(':')[0]) && yetkiliMi(user, k));
    }

    private isNonPlainObject(val: any): boolean {
        if (val === null || typeof val !== 'object') return true;
        if (val instanceof Date || val instanceof RegExp || Buffer.isBuffer(val) || val instanceof StreamableFile) return true;
        // Prisma.Decimal vb. sayısal nesneler
        if (typeof val.toFixed === 'function' && typeof val.toNumber === 'function') return true;
        return false;
    }

    private stripForbiddenFieldsOnly(data: any, depth = 0): any {
        if (depth > 10 || this.isNonPlainObject(data)) return data;
        if (Array.isArray(data)) return data.map((item) => this.stripForbiddenFieldsOnly(item, depth + 1));

        const cleaned: Record<string, any> = {};
        for (const key of Object.keys(data)) {
            if (ALWAYS_STRIP_FIELDS.has(key)) continue;
            const val = data[key];
            cleaned[key] = typeof val === 'object' && val !== null
                ? this.stripForbiddenFieldsOnly(val, depth + 1)
                : val;
        }
        return cleaned;
    }

    private maskSensitiveData(data: any, depth = 0): any {
        if (depth > 10 || this.isNonPlainObject(data)) {
            return data;
        }

        if (Array.isArray(data)) {
            return data.map((item) => this.maskSensitiveData(item, depth + 1));
        }

        const maskedData: Record<string, any> = {};

        for (const key of Object.keys(data)) {
            if (ALWAYS_STRIP_FIELDS.has(key)) {
                continue;
            }
            const val = data[key];
            if (SENSITIVE_PII_FIELDS.has(key) && typeof val === 'string') {
                maskedData[key] = this.maskString(val);
            } else if (typeof val === 'object' && val !== null) {
                maskedData[key] = this.maskSensitiveData(val, depth + 1);
            } else {
                maskedData[key] = val;
            }
        }

        return maskedData;
    }

    private maskString(str: string): string {
        if (!str || str.length < 4) return '***';
        return str.substring(0, 2) + '*'.repeat(Math.min(str.length - 4, 8)) + str.substring(str.length - 2);
    }
}
