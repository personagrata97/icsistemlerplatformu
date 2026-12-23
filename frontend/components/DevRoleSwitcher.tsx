'use client';

import { useState } from 'react';
import { ChevronDown, UserCog } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { API_BASE_URL } from '@/lib/config';
import { getUserErrorMessage, parseApiError } from '@/lib/error-utils';

const DENEME_SIFRESI = 'Test1234!';
const DENEME_KULLANICILARI = [
    { username: 'admin', ad: 'Sistem Yöneticisi', hedef: '/' },
    { username: 'mudur', ad: 'Teftiş Kurulu Müdürü', hedef: '/audit' },
    { username: 'gozetmen', ad: 'Gözetim Sorumlusu', hedef: '/audit' },
    { username: 'mufettis', ad: 'Müfettiş', hedef: '/audit' },
    { username: 'risk_user', ad: 'Risk Yönetimi', hedef: '/risk' },
    { username: 'compliance_user', ad: 'İç Kontrol ve Uyum', hedef: '/control' },
    { username: 'birim', ad: 'Bulgu Tebliğ Edilen Birim', hedef: '/portal' },
];

/** Geliştirme ortamında deneme kullanıcıları arasında gerçek oturum açarak geçiş yapar. */
export default function DevRoleSwitcher() {
    const { user, login } = useAuth();
    const { showToast } = useToast();
    const [acik, setAcik] = useState(false);
    const [bekleyen, setBekleyen] = useState<string | null>(null);

    if (!user) return null;

    const gec = async ({ username, hedef }: (typeof DENEME_KULLANICILARI)[number]) => {
        setBekleyen(username);
        try {
            const res = await fetch(`${API_BASE_URL}/auth/login`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: DENEME_SIFRESI }),
            });
            if (res.status === 401) throw new Error(`"${username}" deneme kullanıcısı bulunamadı. Sunucu klasöründe "npm run demo:birim" komutunu çalıştırın.`);
            if (!res.ok) throw await parseApiError(res, 'Kullanıcı değiştirilemedi.');
            const { access_token, refresh_token, user: yeni } = await res.json();
            login(access_token, refresh_token, yeni);
            window.location.assign(hedef);
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'Kullanıcı değiştirilemedi.'), 'error');
            setBekleyen(null);
        }
    };

    return (
        <div className="fixed bottom-4 right-4 z-50">
            {acik && (
                <div className="absolute bottom-full right-0 mb-2 w-64 bg-white rounded-lg shadow-xl border border-gray-200 p-1">
                    {DENEME_KULLANICILARI.map(k => (
                        <button
                            key={k.username}
                            type="button"
                            disabled={bekleyen !== null}
                            onClick={() => gec(k)}
                            className={`w-full text-left px-3 py-2 text-sm rounded hover:bg-primary/5 disabled:opacity-50 ${k.username === user.username ? 'font-bold text-primary' : 'text-gray-700'}`}
                        >
                            {bekleyen === k.username ? 'Geçiliyor...' : k.ad}
                        </button>
                    ))}
                </div>
            )}
            <button
                type="button"
                onClick={() => setAcik(!acik)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 text-white text-xs shadow-lg hover:bg-slate-700"
            >
                <UserCog size={16} />
                <span>Geliştirme: <b>{DENEME_KULLANICILARI.find(k => k.username === user.username)?.ad ?? user.displayName}</b></span>
                <ChevronDown size={14} />
            </button>
        </div>
    );
}
