import {
    Injectable,
    NestInterceptor,
    ExecutionContext,
    CallHandler,
    StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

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
    'secret',
]);

@Injectable()
export class DataMaskingInterceptor implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const request = context.switchToHttp().getRequest();
        const user = request.user;

        return next.handle().pipe(
            map((data) => {
                if (!data || data instanceof StreamableFile || Buffer.isBuffer(data)) return data;

                // 1. Yetkili veya modül uzman/yönetici rollerinden birine sahipse KVKK maskelemesi yapma (ancak passwordHash her zaman temizlenir)
                const privilegedRoles = [
                    'ADMIN', 'SUPER_ADMIN', 'SYSTEM_ADMIN',
                    'AUDIT_ADMIN', 'AUDIT_MANAGER', 'AUDIT_SUPERVISOR', 'AUDIT_INSPECTOR',
                    'RISK_ADMIN', 'RISK_MANAGER', 'RISK_ANALYST',
                    'CONTROL_ADMIN', 'CONTROL_MANAGER', 'CONTROL_OFFICER',
                    'COMPLIANCE_ADMIN', 'SANCTION_ADMIN',
                    'MANAGER', 'YÖNETİCİ', 'SUPERVISOR', 'DENETİM_MÜDÜRÜ',
                    'KURUL_BASKANI', 'GOZETIM_SORUMLUSU', 'MUFETTIS',
                ];

                let hasPrivilege = false;
                if (user && user.roles && Array.isArray(user.roles)) {
                    hasPrivilege = user.roles.some((r: any) => {
                        const code = typeof r === 'string' ? r : r?.code || r?.role?.code || '';
                        return privilegedRoles.includes(code.toUpperCase()) || privilegedRoles.includes(code.toLocaleUpperCase('tr-TR'));
                    });
                } else if (user && user.role) {
                    hasPrivilege = privilegedRoles.includes(String(user.role).toUpperCase());
                }

                if (hasPrivilege) {
                    return this.stripForbiddenFieldsOnly(data);
                }

                // 2. Kullanıcı kendi verisini görüyorsa PII maskeleme YAPMA
                if (user && !Array.isArray(data) && typeof data === 'object' && !(data instanceof Date)) {
                    const dataId = data.id || data.userId || data.staffId;
                    if (dataId && dataId === user.id) {
                        return this.stripForbiddenFieldsOnly(data);
                    }
                }

                // 3. Diğer durumlarda hassas verileri maskele (Date / Decimal / Buffer bozulmadan)
                return this.maskSensitiveData(data);
            }),
        );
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
