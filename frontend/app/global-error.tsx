'use client';

/** Uygulamanın iskeleti de çizilemezse açılır; ortak bileşenlere dayanmaz. */
export default function UygulamaHatasi() {
    return (
        <html lang="tr">
            <body style={{ margin: 0, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'system-ui, sans-serif', textAlign: 'center', color: '#334155' }}>
                <div style={{ padding: 24 }}>
                    <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Sayfa açılamadı</h1>
                    <p style={{ margin: '0 0 20px' }}>Beklenmeyen bir hata oluştu. Sorun sürerse sistem yöneticinize bildirin.</p>
                    <button type="button" onClick={() => window.location.reload()} style={{ padding: '10px 20px', border: 0, borderRadius: 8, background: '#1e293b', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>Tekrar Dene</button>
                </div>
            </body>
        </html>
    );
}
