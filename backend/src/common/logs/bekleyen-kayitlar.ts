import type { Prisma } from '@prisma/client';

export type KayitVerisi = Prisma.AuditLogUncheckedCreateInput & { bagli?: string[] };

/**
 * Bir isteğin yazdığı işlem kayıtları yanıt dönmeden hemen önce toplu yazılır. Böylece veritabanı değişikliğinin
 * kendiliğinden tutulan kaydı ile işlemi adıyla anlatan kayıt tek satırda birleşir.
 */
export class BekleyenKayitlar {
    private liste: { data: KayitVerisi; bagli: string[]; genel: boolean }[] = [];
    private acik = true;

    /** Kayıt bekletiliyorsa true; istek uzadığı ya da bittiği için bekletilmiyorsa false */
    ekle(data: KayitVerisi, genel: boolean, bagli: string[] = []): boolean {
        if (!this.acik) return false;
        const es = genel || data.kind === 'view' ? null : this.degisikligi(data);
        if (es) Object.assign(es, { genel: false, data: { ...es.data, ...data, date: es.data.date, auditId: data.auditId ?? es.data.auditId, moduller: data.moduller ?? es.data.moduller, changeData: birlestir(es.data.changeData, data.changeData) } });
        else this.liste.push({ data, bagli, genel });
        return true;
    }

    /** Bekletmeyi bitirir, yazılacak kayıtları sırasıyla döndürür. */
    kapat(): KayitVerisi[] {
        this.acik = false;
        return this.liste.splice(0).map(k => k.data);
    }

    /** İşlemin anlattığı değişiklik: aynı kaydın kendisi, yoksa o kayda bağlı son değişiklik */
    private degisikligi({ targetId }: KayitVerisi) {
        if (!targetId) return null;
        const adaylar = this.liste.filter(k => k.genel).reverse();
        return adaylar.find(k => k.data.targetId === targetId) ?? adaylar.find(k => k.bagli.includes(targetId)) ?? null;
    }
}

function birlestir(genel?: string | null, verilen?: string | null): string | null {
    if (!genel || !verilen) return verilen ?? genel ?? null;
    try { return JSON.stringify({ ...JSON.parse(genel), ...JSON.parse(verilen) }); } catch { return verilen; }
}
