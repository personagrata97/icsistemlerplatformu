/** Metni panoya kopyalar. Adres https değilse tarayıcı pano erişimini vermez; o durumda metin seçilip kopyalanır. */
export async function panoyaKopyala(metin: string): Promise<boolean> {
    if (navigator.clipboard && window.isSecureContext) {
        try { await navigator.clipboard.writeText(metin); return true; } catch { /* aşağıdaki yol denenir */ }
    }
    const alan = document.createElement('textarea');
    alan.value = metin;
    alan.style.position = 'fixed';
    alan.style.opacity = '0';
    document.body.appendChild(alan);
    alan.select();
    try { return document.execCommand('copy'); } catch { return false; } finally { alan.remove(); }
}
