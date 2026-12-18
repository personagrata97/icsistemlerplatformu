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

    const asciiFallback = safeTurkishName
        .replace(/ç/g, 'c')
        .replace(/Ç/g, 'C')
        .replace(/ğ/g, 'g')
        .replace(/Ğ/g, 'G')
        .replace(/ı/g, 'i')
        .replace(/İ/g, 'I')
        .replace(/ö/g, 'o')
        .replace(/Ö/g, 'O')
        .replace(/ş/g, 's')
        .replace(/Ş/g, 'S')
        .replace(/ü/g, 'u')
        .replace(/Ü/g, 'U')
        .replace(/[^\x20-\x7E]/g, '_')
        .replace(/"/g, "'");

    return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeTurkishName)}`;
}
