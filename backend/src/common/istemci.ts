const TARAYICILAR: [RegExp, string][] = [[/Edg\/(\d+)/, 'Edge'], [/OPR\/(\d+)/, 'Opera'], [/Firefox\/(\d+)/, 'Firefox'], [/Chrome\/(\d+)/, 'Chrome'], [/Version\/(\d+).*Safari/, 'Safari']];
const SISTEMLER: [RegExp, string][] = [[/iPhone|iPad/, 'iOS'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, 'macOS'], [/Linux/, 'Linux']];

/** Tarayıcının gönderdiği uzun tanıtım metninden okunur ad: "Edge 131, Windows" */
export function cihazAdi(tanitim?: string | null): string | null {
    if (!tanitim) return null;
    const tarayici = TARAYICILAR.map(([desen, ad]) => { const m = tanitim.match(desen); return m && `${ad} ${m[1]}`; }).find(Boolean);
    const ad = [tarayici, SISTEMLER.find(([desen]) => desen.test(tanitim))?.[1]].filter(Boolean).join(', ');
    return ad || 'Tarayıcı dışı istemci';
}
