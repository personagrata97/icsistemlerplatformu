import { METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { getMetadataStorage } from 'class-validator';
import * as fs from 'fs';
import * as path from 'path';

const dosyalar = (dizin: string): string[] => fs.readdirSync(dizin, { withFileTypes: true }).flatMap(d =>
    d.isDirectory() ? dosyalar(path.join(dizin, d.name)) : d.name.endsWith('.controller.ts') ? [path.join(dizin, d.name)] : []);

/** Gövdesini doğrulamadan alan uçlar */
const denetimsiz = dosyalar(path.join(__dirname, '..')).flatMap(f => Object.values(require(f)) as any[])
    .filter(c => typeof c === 'function' && Reflect.hasMetadata(PATH_METADATA, c))
    .flatMap(c => Object.getOwnPropertyNames(c.prototype).filter(ad => ad !== 'constructor' && Reflect.hasMetadata(METHOD_METADATA, c.prototype[ad])).filter(ad => {
        const turler: any[] = Reflect.getMetadata('design:paramtypes', c.prototype, ad) ?? [];
        return Object.entries((Reflect.getMetadata(ROUTE_ARGS_METADATA, c, ad) ?? {}) as Record<string, { index: number }>)
            .filter(([k]) => Number(k.split(':')[0]) === RouteParamtypes.BODY)
            .some(([, { index }]) => !turler[index] || !getMetadataStorage().getTargetValidationMetadatas(turler[index], '', false, false).length);
    }).map(ad => `${c.name}.${ad}`));

/** Henüz sınıfla tanımlanmamış denetleyiciler; liste boşalana kadar yalnızca kısalır. */
const KALAN: string[] = [
    'AdminController', 'AlertController', 'AuditController', 'BilgiNotuController', 'CommunicationController', 'CompanyDocumentController',
    'ConciliationNewController', 'ControlController', 'DocumentsController', 'EthicsController', 'GovernanceController', 'KvkkController',
    'OrganizationController', 'PharosController', 'ProfileController', 'QualityController', 'RiskController', 'SamplingController',
    'SanctionController', 'TimesheetController', 'WorkpaperController', 'WorkpaperTemplateController',
];

describe('İstek gövdeleri', () => {
    it('her uç gövdesini kuralları yazılmış bir sınıfla alır', () => {
        expect(denetimsiz.filter(u => !KALAN.includes(u.split('.')[0]))).toEqual([]);
        expect(KALAN.filter(k => !denetimsiz.some(u => u.startsWith(`${k}.`)))).toEqual([]);
    });
});
