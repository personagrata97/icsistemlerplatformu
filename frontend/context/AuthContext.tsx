'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import ConfirmModal from '@/components/ConfirmModal';
import { API_BASE_URL } from '@/lib/config';
import { istek, oturumBitinceAyarla } from '@/lib/http';
import { parametreleriOku } from '@/lib/parametre-api';
import type { YetkiKodu } from '@/lib/permission-codes';

export interface UserPermission {
    module: string;
    action: string;
}

export interface User {
    id: string;
    username: string;
    displayName: string;
    email: string | null;
    department: string | null;
    /** Adına yanıt verebileceği birimler */
    birimler: string[];
    photoUrl?: string | null;
    roles: string[];
    roleNames: string[];
    permissions: UserPermission[];
    /** İşlem yapılmadan geçebilecek süre (dakika) */
    bostaKalmaDakika: number;
    /** Şifresi şirketin dizininde; buradan değişmez */
    sirketHesabi: boolean;
    /** Geçici şifreyle girdi; şifresini değiştirmeden ilerleyemez */
    sifreDegismeli: boolean;
}

interface AuthContextType {
    user: User | null;
    /** Sunucu oturumu açtıktan sonra çağrılır. */
    login: (user: User) => void;
    logout: () => Promise<void>;
    /** Kullanıcının bilgilerini ve yetkilerini sunucudan yeniden okur. */
    tazele: () => Promise<void>;
    isAuthenticated: boolean;
    isLoading: boolean;
    /** Kullanıcı sayılan yetkilerden en az birine sahip mi? */
    yetkili: (...kodlar: YetkiKodu[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const HERKESE_ACIK = ['/login', '/ethics', '/audit/ethics/submit', '/audit/fast-track'];
/** Sekmeler arasında paylaşılan bilgiler: hangi kullanıcının oturumu açık, en son ne zaman işlem yapıldı. */
const ACIK_OTURUM = 'pharos-oturum';
const SON_ISLEM = 'pharos-son-islem';
const DAKIKA = 60_000;
const UYARI_SURESI = 2 * DAKIKA;
/** Yalnızca okuyan ya da yazan kullanıcının oturumu sunucuda da açık kalsın diye bu aralıkla bildirilir. */
const BILDIRIM_ARALIGI = 4 * DAKIKA;
const ETKINLIKLER = ['mousedown', 'mousemove', 'keydown', 'wheel', 'touchstart'];

/** Yalnızca platform içindeki bir sayfaya dönülür. */
function donusYolu(): string {
    const yol = new URLSearchParams(window.location.search).get('redirect') ?? '';
    return yol.startsWith('/') && !yol.startsWith('//') && !yol.includes('\\') && !yol.startsWith('/login') ? yol : '/';
}

/** Oturum süresinin dolmak üzere olduğunu bildirir ve dolunca oturumu kapatır. Başka sekmede yapılan işlem de sayılır. */
function BostaKalma({ dakika, tazele, kapat }: { dakika: number; tazele: () => void; kapat: (sureDoldu?: boolean) => void }) {
    const [kalan, setKalan] = useState<number | null>(null);
    const uyarida = useRef(false);
    const sonBildirim = useRef(Date.now());
    const surdur = useCallback(() => {
        localStorage.setItem(SON_ISLEM, String(Date.now()));
        sonBildirim.current = Date.now();
        tazele();
    }, [tazele]);

    useEffect(() => {
        const sonIslem = () => Number(localStorage.getItem(SON_ISLEM)) || 0;
        localStorage.setItem(SON_ISLEM, String(Date.now()));

        const islemYapildi = () => {
            const simdi = Date.now();
            if (uyarida.current || simdi - sonIslem() < 5_000) return;
            if (simdi - sonIslem() > dakika * DAKIKA) return;
            localStorage.setItem(SON_ISLEM, String(simdi));
            if (simdi - sonBildirim.current > BILDIRIM_ARALIGI) {
                sonBildirim.current = simdi;
                tazele();
            }
        };
        const denetle = setInterval(() => {
            const sure = sonIslem() + dakika * DAKIKA - Date.now();
            uyarida.current = sure <= UYARI_SURESI;
            setKalan(uyarida.current ? Math.max(0, Math.ceil(sure / 1000)) : null);
            if (sure <= 0) {
                clearInterval(denetle);
                kapat(true);
            }
        }, 1000);
        ETKINLIKLER.forEach(e => document.addEventListener(e, islemYapildi, { passive: true }));
        return () => {
            clearInterval(denetle);
            ETKINLIKLER.forEach(e => document.removeEventListener(e, islemYapildi));
        };
    }, [dakika, tazele, kapat]);

    if (kalan === null) return null;
    return (
        <ConfirmModal
            isOpen type="warning" title="Oturumunuz sona ermek üzere"
            message="Bir süredir işlem yapmadınız. İşlem yapmazsanız oturumunuz kapatılacak."
            confirmText="Oturumu Sürdür" cancelText="Çıkış Yap" onConfirm={surdur} onClose={surdur} onCancel={() => kapat()}
        >
            <p className={`my-4 text-center text-3xl font-bold tabular-nums ${kalan <= 30 ? 'text-red-600' : 'text-amber-600'}`}>
                {Math.floor(kalan / 60)}:{String(kalan % 60).padStart(2, '0')}
            </p>
        </ConfirmModal>
    );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();
    const pathname = usePathname() || '/';
    const acikSayfa = HERKESE_ACIK.some(yol => pathname.startsWith(yol));
    const kullanici = useRef<User | null>(null);
    kullanici.current = user;
    const sureDoldu = useRef(false);

    /** Kullanıcı ve yetkileri sunucudan okunur; rol değişikliği yeniden giriş gerektirmez. */
    const tazele = useCallback(async () => {
        try {
            const res = await istek(`${API_BASE_URL}/auth/me`);
            if (!res.ok) return;
            const yeni: User = await res.json();
            setUser(eski => (JSON.stringify(eski) === JSON.stringify(yeni) ? eski : yeni));
            localStorage.setItem(ACIK_OTURUM, yeni.id);
        } catch {
            // Bağlantı kesintisinde açık ekran korunur, sonraki istekte yeniden denenir.
        }
    }, []);

    useEffect(() => {
        oturumBitinceAyarla(() => {
            if (kullanici.current) sureDoldu.current = true;
            setUser(null);
        });
    }, []);

    useEffect(() => {
        if (acikSayfa || kullanici.current) setIsLoading(false);
        else tazele().finally(() => setIsLoading(false));
        // Yalnızca ilk açılışta okunur.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Başka sekmede çıkış yapılırsa bu sekme de kapanır; başka kullanıcı girerse onun bilgileriyle yeniden açılır.
    useEffect(() => {
        const degisti = (e: StorageEvent) => {
            if (e.key !== ACIK_OTURUM || !kullanici.current || e.newValue === kullanici.current.id) return;
            if (e.newValue) window.location.assign('/');
            else setUser(null);
        };
        window.addEventListener('storage', degisti);
        return () => window.removeEventListener('storage', degisti);
    }, []);

    // Bulgu süreleri ve kurum bilgileri her kullanıcının ekranında yürürlükteki hâliyle geçerlidir.
    useEffect(() => { if (user?.id && !user.sifreDegismeli) parametreleriOku().catch(() => null); }, [user?.id, user?.sifreDegismeli]);

    useEffect(() => {
        if (isLoading || user || acikSayfa) return;
        const sorgu = new URLSearchParams({ redirect: window.location.pathname + window.location.search });
        if (sureDoldu.current) sorgu.set('sure', '1');
        sureDoldu.current = false;
        router.replace(`/login?${sorgu}`);
    }, [user, isLoading, acikSayfa, router]);

    const login = useCallback((yeni: User) => {
        localStorage.setItem(ACIK_OTURUM, yeni.id);
        localStorage.setItem(SON_ISLEM, String(Date.now()));
        setUser(yeni);
        router.push(donusYolu());
    }, [router]);

    const cikis = useCallback(async (sureBitti = false) => {
        const { current } = kullanici;
        await istek(`${API_BASE_URL}/auth/logout`, { method: 'POST' }).catch(() => null);
        localStorage.removeItem(ACIK_OTURUM);
        if (sureBitti) {
            sureDoldu.current = Boolean(current);
            setUser(null);
        } else {
            // Bellekte önceki kullanıcının verisi kalmasın diye sayfa yeniden yüklenir.
            window.location.assign('/login');
        }
    }, []);
    const logout = useCallback(() => cikis(), [cikis]);

    const yetkili = useCallback((...kodlar: YetkiKodu[]): boolean =>
        Boolean(user?.permissions?.some(p => kodlar.includes(`${p.module}:${p.action}` as YetkiKodu))), [user]);

    return (
        <AuthContext.Provider value={{ user, login, logout, tazele, isAuthenticated: !!user, isLoading, yetkili }}>
            {children}
            {user && <BostaKalma dakika={user.bostaKalmaDakika} tazele={tazele} kapat={cikis} />}
        </AuthContext.Provider>
    );
}

const yetkisiz = () => false;

/** Ortak bileşenler için: oturum bilgisi yoksa hiçbir yetki verilmemiş sayılır. */
export function useYetki(): AuthContextType['yetkili'] {
    return useContext(AuthContext)?.yetkili ?? yetkisiz;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
