/** Microsoft 365 posta kutularına uygulama kaydıyla erişim. Oturum bir kez açılır, gönderim ve Etik Hat kutusu aynı oturumu kullanır. */
let jeton: { deger: string; bitis: number; kayit: string } | null = null;

export const microsoftKullanilir = () => [process.env.M365_TENANT_ID, process.env.M365_CLIENT_ID, process.env.M365_CLIENT_SECRET].some(Boolean);
export const microsoftOturumuKapat = () => { jeton = null; };

const sinir = () => ({ signal: AbortSignal.timeout(30000) });

async function oturum(): Promise<string> {
    const { M365_TENANT_ID: kiraci, M365_CLIENT_ID, M365_CLIENT_SECRET } = process.env, kayit = `${kiraci}/${M365_CLIENT_ID}`;
    if (jeton && jeton.kayit === kayit && jeton.bitis > Date.now()) return jeton.deger;
    const y = await fetch(`https://login.microsoftonline.com/${kiraci}/oauth2/v2.0/token`, {
        method: 'POST', ...sinir(), body: new URLSearchParams({ grant_type: 'client_credentials', client_id: M365_CLIENT_ID!, client_secret: M365_CLIENT_SECRET!, scope: 'https://graph.microsoft.com/.default' }),
    });
    const veri: any = await y.json();
    if (!y.ok) throw new Error(`Microsoft 365 oturumu açılamadı: ${veri.error_description ?? y.status}`);
    jeton = { deger: veri.access_token, bitis: Date.now() + (veri.expires_in - 120) * 1000, kayit };
    return jeton.deger;
}

/** Posta kutusuna istek gönderir. Yol, kutunun altındaki adrestir: "sendMail", "messages/…". */
export async function kutuIstegi(kutu: string, yol: string, istek: { method?: string; tur?: string; govde?: string } = {}): Promise<Response> {
    const y = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(kutu)}/${yol}`, {
        method: istek.method ?? 'GET', ...sinir(), headers: { Authorization: `Bearer ${await oturum()}`, ...(istek.tur && { 'Content-Type': istek.tur }) }, ...(istek.govde !== undefined && { body: istek.govde }),
    });
    if (y.ok) return y;
    if (y.status === 401) microsoftOturumuKapat();
    const veri: any = await y.json().catch(() => ({}));
    throw new Error(`Microsoft 365 isteği kabul etmedi: ${veri.error?.message ?? y.status}`);
}
