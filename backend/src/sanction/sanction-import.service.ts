import { Injectable } from '@nestjs/common';

@Injectable()
export class SanctionImportService {
    public normalizeName(name: string): string {
        if (!name) return '';
        let str = name.toLocaleUpperCase('tr-TR');
        const trMap: Record<string, string> = {
            'Ş': 'S', 'Ç': 'C', 'İ': 'I', 'I': 'I', 'Ğ': 'G', 'Ö': 'O', 'Ü': 'U'
        };
        str = str.replace(/[ŞÇİIĞÖÜ]/g, (char) => trMap[char] || char);
        // Noktalama işaretlerini boşluğa dönüştürmeden önce A.S. / S.A. gibi kısaltmaları yakala
        str = str.replace(/\bA\.\s*S\.?/g, ' ').replace(/\bS\.\s*A\.?/g, ' ');
        str = str.replace(/[^A-Z0-9\s]/g, ' ');
        const titles = [
            /\bDR\b/g, /\bAV\b/g, /\bPROF\b/g, /\bDOC\b/g, /\bLTD\b/g, /\bSTI\b/g,
            /\bAS\b/g, /\bINC\b/g, /\bLLC\b/g, /\bCORP\b/g
        ];
        titles.forEach(t => { str = str.replace(t, ' '); });
        return str.replace(/\s+/g, ' ').trim();
    }
}
