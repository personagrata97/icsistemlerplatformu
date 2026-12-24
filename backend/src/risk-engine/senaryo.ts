/** Gerçekleşen değerlerin hesaplandığı senaryo: hiçbir varsayım uygulanmaz; limit aşımı uyarıları yalnızca bundan doğar. */
export const GERCEKLESEN = 'BAZ';

/** Portföye uygulanan varsayımlar; 0,20 = %20 artış, eksi değer azalış */
export interface Varsayimlar {
    /** İptallerdeki artış */
    iptalArtisi: number;
    /** Gecikmedeki artış: her gecikme grubundan bir sonrakine kayan pay */
    gecikmeArtisi: number;
    /** Teslimat tutarındaki artış */
    teslimatArtisi: number;
    /** Nakit ve likit varlıklardaki azalış */
    likiditeDususu: number;
}
export const VARSAYIMSIZ: Varsayimlar = { iptalArtisi: 0, gecikmeArtisi: 0, teslimatArtisi: 0, likiditeDususu: 0 };
