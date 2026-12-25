/**
 * İndirilen dosyalar için Türkçe karakterleri koruyan RFC 5987 Content-Disposition başlığı üretir.
 */
export function buildContentDisposition(
    fileName: string,
    dispositionType: 'attachment' | 'inline' = 'attachment',
): string {
    const safeTurkishName = String(fileName || 'Rapor')
        .replace(/[\\/:*?"<>|\r\n]/g, '-')
        .replace(/\s+/g, ' ')
        .trim() || 'Rapor';

    // Eski istemciler için yalın harfli ad: aksanlar atılır, karşılığı olmayan karakter kısa çizgi olur
    const asciiFallback = safeTurkishName
        .replace(/ı/g, 'i')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\x20-\x7E]/g, '-');

    return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeTurkishName)}`;
}
