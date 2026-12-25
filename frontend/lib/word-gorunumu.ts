import { renderAsync } from 'docx-preview';

/** Word'ün simge yazı tipindeki madde imleri; o yazı tipi olmayan bilgisayarda da görünsün diye karşılıklarıyla yazılır. */
const MADDE_IMI: Record<string, string> = { '\uF0B7': '•', '\uF0A7': '▪', '\uF06F': '○', '\uF0D8': '➢', '\uF0FC': '✓', '\uF0E0': '→', '\uF0A8': '□', '\uF02D': '–', '\uF076': '❖' };

/**
 * Word belgesini sayfaları, başlıkları, tabloları ve yazı tipleriyle çerçevenin içine çizer.
 * Çerçevede betik çalışmaz; belgedeki dış bağlantılar kaldırılır, belge içi bağlantılar kalır.
 */
export async function wordCiz(cerceve: HTMLIFrameElement, dosya: Blob) {
    const belge = cerceve.contentDocument;
    if (!belge) throw new Error('Çerçeve açılamadı.');
    belge.documentElement.lang = 'tr';
    const stil = belge.createElement('style');
    stil.textContent = 'body{margin:0;background:#e2e8f0}.docx-wrapper{background:none!important;padding:16px!important}.docx-wrapper>section.docx{box-shadow:0 1px 4px rgb(15 23 42/.18)!important;margin-bottom:16px!important}';
    await renderAsync(dosya, belge.body, belge.head, { inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false, useBase64URL: true, renderAltChunks: false, renderChanges: false, renderComments: false });
    belge.head.querySelectorAll('style').forEach(s => {
        s.textContent = s.textContent!.replace(/content:\s*"[\uF000-\uF0FF][^}]*/g, kural => kural.replace(/[\uF000-\uF0FF]/g, im => MADDE_IMI[im] ?? '•').replace(/font-family:[^;]*;?/g, ''));
    });
    belge.head.appendChild(stil);
    belge.querySelectorAll('a[href]').forEach(a => { if (!a.getAttribute('href')!.startsWith('#')) a.removeAttribute('href'); });

    const sayfa = belge.querySelector<HTMLElement>('section.docx');
    const sigdir = () => { if (sayfa) belge.body.style.setProperty('zoom', String(Math.min(1, cerceve.clientWidth / (sayfa.offsetWidth + 48)))); };
    sigdir();
    const gozcu = new ResizeObserver(sigdir);
    gozcu.observe(cerceve);
    return () => gozcu.disconnect();
}

/** Metin dosyası: eski Windows kodlamasıyla kaydedilmişse Türkçe harfleri bozulmadan okunur. */
export async function metniOku(dosya: Blob): Promise<string> {
    const veri = await dosya.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(veri); } catch { return new TextDecoder('windows-1254').decode(veri); }
}
