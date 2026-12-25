import { parametreler } from './parametre-api';

/** Kurum bilgileri; Ayarlar'daki yürürlükteki değerler */
export const ORG = {
    get departmentName(): string { return parametreler()?.identity.departmentName ?? 'Teftiş Kurulu Müdürlüğü'; },
};
