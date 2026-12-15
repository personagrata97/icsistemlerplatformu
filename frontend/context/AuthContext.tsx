'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import ConfirmModal from '@/components/ConfirmModal';
import { authEvents } from '@/lib/auth-events';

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
    roles: string[];
    permissions: UserPermission[];
}

interface AuthContextType {
    user: User | null;
    login: (accessToken: string, refreshToken: string, userData: User) => void;
    logout: () => void;
    isAuthenticated: boolean;
    isLoading: boolean;
    hasPermission: (module: string, action: string) => boolean;
    hasRole: (role: string) => boolean;
    refreshAccessToken: () => Promise<boolean>;
    setRoles?: (roles: string[]) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

import { API_BASE_URL as API_URL } from '@/lib/config';

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();
    const pathname = usePathname();

    // Token'ları localStorage'dan yükle ve /auth/me ile sunucudan doğrula
    useEffect(() => {
        let cancelled = false;
        const storedUser = localStorage.getItem('user');
        const storedAccessToken = localStorage.getItem('access_token');

        if (storedUser && storedAccessToken) {
            try {
                const parsedUser = JSON.parse(storedUser);
                if (parsedUser && Array.isArray(parsedUser.roles) && parsedUser.username) {
                    setUser(parsedUser);
                    fetch(`${API_URL}/auth/me`, {
                        headers: { Authorization: `Bearer ${storedAccessToken}` },
                    })
                        .then(async (res) => {
                            if (cancelled) return;
                            if (res.ok) {
                                const fresh = await res.json();
                                const serverUser = fresh?.user || fresh;
                                if (serverUser && serverUser.username && Array.isArray(serverUser.roles)) {
                                    setUser(serverUser);
                                    localStorage.setItem('user', JSON.stringify(serverUser));
                                }
                            } else if (res.status === 401) {
                                clearSession();
                                setUser(null);
                            }
                        })
                        .catch(() => {
                            // Geçici ağ kesintisinde mevcut oturumu koru
                        })
                        .finally(() => {
                            if (!cancelled) setIsLoading(false);
                        });
                    return () => { cancelled = true; };
                } else {
                    clearSession();
                }
            } catch {
                clearSession();
            }
        } else {
            setUser(null);
        }
        setIsLoading(false);
        return () => { cancelled = true; };
    }, []);

    // Idle Timeout Mekanizması (30 dakika hareketsizlik → oturum sonlandırma)
    // Son 5 dakikada uyarı gösterilir, kullanıcı onaylarsa süre sıfırlanır.
    const idleTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const warningTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const [idleWarningVisible, setIdleWarningVisible] = useState(false);
    const idleWarningVisibleRef = useRef(false);
    const lastActivityResetRef = useRef(0);
    const [idleCountdown, setIdleCountdown] = useState(0);
    const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const logoutRef = useRef<() => void>(() => {});

    const IDLE_TIMEOUT_MS = 30 * 60 * 1000;       // 30 dakika toplam
    const IDLE_WARNING_MS = 25 * 60 * 1000;        // 25. dakikada uyarı göster (5 dk kala)
    const WARNING_DURATION_SEC = 5 * 60;           // 5 dakika geri sayım

    const clearAllIdleTimers = useCallback(() => {
        if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
        if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
        if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
        idleWarningVisibleRef.current = false;
        setIdleWarningVisible(false);
        setIdleCountdown(0);
    }, []);

    const resetIdleTimeout = useCallback(() => {
        clearAllIdleTimers();

        if (user) {
            // 25. dakikada uyarı modalı göster
            warningTimeoutRef.current = setTimeout(() => {
                idleWarningVisibleRef.current = true;
                setIdleWarningVisible(true);
                setIdleCountdown(WARNING_DURATION_SEC);

                // Geri sayım başlat
                countdownIntervalRef.current = setInterval(() => {
                    setIdleCountdown(prev => {
                        if (prev <= 1) {
                            if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
                            return 0;
                        }
                        return prev - 1;
                    });
                }, 1000);
            }, IDLE_WARNING_MS);

            // 30. dakikada oturumu sonlandır
            idleTimeoutRef.current = setTimeout(() => {
                clearAllIdleTimers();
                logoutRef.current();
            }, IDLE_TIMEOUT_MS);
        }
    }, [user, clearAllIdleTimers]);

    // Kullanıcı uyarıyı görüp "Devam Et" derse süre sıfırlanır
    const handleIdleWarningDismiss = useCallback(() => {
        lastActivityResetRef.current = Date.now();
        clearAllIdleTimers();
        resetIdleTimeout();
    }, [clearAllIdleTimers, resetIdleTimeout]);

    useEffect(() => {
        if (!user) return;

        const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'];

        const handleActivity = () => {
            if (idleWarningVisibleRef.current) return;
            const now = Date.now();
            if (now - lastActivityResetRef.current < 10_000) return;
            lastActivityResetRef.current = now;
            resetIdleTimeout();
        };

        events.forEach(event => {
            document.addEventListener(event, handleActivity, { passive: true });
        });

        // Zamanlayıcıyı başlat
        resetIdleTimeout();

        return () => {
            clearAllIdleTimers();
            events.forEach(event => {
                document.removeEventListener(event, handleActivity);
            });
        };
    }, [user, resetIdleTimeout, clearAllIdleTimers]);

    // Authenticated değilse login'e yönlendir
    useEffect(() => {
        // WHITELISTED PUBLIC ROUTES (No Login Required)
        const publicRoutes = ['/login', '/audit/ethics/submit', '/ethics'];
        const isPublic = publicRoutes.some(path => pathname?.startsWith(path));

        // Bekleme esnasında (isLoading=true) veya kullanıcı yüklendiğinde yönlendirme yapılmaz.
        // Yalnızca yükleme bittiğinde, kullanıcı yoksa ve public rota değilse yönlendir.
        if (!isLoading && user === null && !isPublic) {
            router.push(`/login?redirect=${encodeURIComponent(pathname || '/')}`);
        }
    }, [user, isLoading, pathname, router]);

    const clearSession = () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
        if (typeof document !== 'undefined') {
            document.cookie = 'access_token=; path=/; max-age=0; samesite=lax';
        }
    };

    const login = (accessToken: string, refreshToken: string, userData: User) => {
        localStorage.setItem('access_token', accessToken);
        localStorage.setItem('refresh_token', refreshToken);
        localStorage.setItem('user', JSON.stringify(userData));
        if (typeof document !== 'undefined') {
            const secureAttr = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; secure' : '';
            document.cookie = `access_token=${accessToken}; path=/; max-age=900; samesite=lax${secureAttr}`;
        }
        setUser(userData);

        // Read redirect parameter from URL if present (Open-Redirect korumalı)
        let targetPath = '/';
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const redirectParam = params.get('redirect');
            if (
                redirectParam &&
                redirectParam.startsWith('/') &&
                !redirectParam.startsWith('//') &&
                !redirectParam.includes('\\')
            ) {
                targetPath = redirectParam;
            }
        }
        router.push(targetPath);
    };

    const logout = useCallback(async () => {
        try {
            const accessToken = localStorage.getItem('access_token');
            const refreshToken = localStorage.getItem('refresh_token');

            if (accessToken) {
                await fetch(`${API_URL}/auth/logout`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${accessToken}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ refresh_token: refreshToken }),
                });
            }
        } catch (error) {
            console.error('Logout error:', error);
        } finally {
            clearSession();
            setUser(null);
            router.push('/login');
        }
    }, [router]);

    useEffect(() => {
        logoutRef.current = logout;
    }, [logout]);

    const refreshAccessToken = useCallback(async (): Promise<boolean> => {
        const refreshToken = localStorage.getItem('refresh_token');
        if (!refreshToken) return false;

        try {
            const response = await fetch(`${API_URL}/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token: refreshToken }),
            });

            if (!response.ok) {
                clearSession();
                setUser(null);
                return false;
            }

            const data = await response.json();
            localStorage.setItem('access_token', data.access_token);
            localStorage.setItem('refresh_token', data.refresh_token);
            localStorage.setItem('user', JSON.stringify(data.user));
            if (typeof document !== 'undefined') {
                document.cookie = `access_token=${data.access_token}; path=/; max-age=900; samesite=lax`;
            }
            setUser(data.user);
            return true;
        } catch (error) {
            console.error('Token refresh error:', error);
            clearSession();
            setUser(null);
            return false;
        }
    }, []);

    // ============================================
    // Merkezi Auth Event Entegrasyonu
    // ============================================
    // API istemcileri (audit-api, api-client, admin-api) 401 aldığında
    // authEvents.emitUnauthorized() çağırır. Bu handler önce token
    // yenilemeyi dener, başarısız olursa logout yapar.
    useEffect(() => {
        authEvents.setUnauthorizedHandler(async (): Promise<boolean> => {
            const refreshToken = localStorage.getItem('refresh_token');
            if (!refreshToken) {
                clearSession();
                setUser(null);
                router.push('/login');
                return false;
            }

            const success = await refreshAccessToken();
            if (!success) {
                clearSession();
                setUser(null);
                router.push('/login');
                return false;
            }
            return true;
        });
    }, [refreshAccessToken, router]);

    // Yetki kontrol fonksiyonları
    const hasPermission = useCallback((module: string, action: string): boolean => {
        if (!user) return false;

        // GOD MODE: Admins bypass permission checks
        const normalizedRoles = (user.roles || []).map(r => r.toUpperCase());
        if (normalizedRoles.includes('ADMIN') || normalizedRoles.includes('SYSTEM_ADMIN')) {
            return true;
        }

        if (!user.permissions) return false;

        return user.permissions.some(p =>
            (p.module === module || p.module === 'ALL') &&
            (p.action === action || p.action === 'ALL')
        );
    }, [user]);

    const hasRole = useCallback((role: string): boolean => {
        if (!user || !user.roles) return false;
        
        const normalizedRoles = user.roles.map(r => r.toUpperCase());
        const targetRole = role.toUpperCase();

        // Kısıtlayıcı birim/izleyici rollerinde ADMIN'in yanlışlıkla "sadece denetlenen birim" (isUnit=true) sayılmasını engelle
        const UNIT_RESTRICTED_ROLES = new Set([
            'AUDIT_UNIT',
            'AUDIT_VIEWER',
            'AUDITEE',
            'BIRIM_KULLANICISI',
            'DENETLENEN BIRIM',
            'DENETLENEN BİRİM',
            'UNIT_USER',
        ]);

        // GOD MODE: Admins have all privileged/module roles, but are NOT restricted unit-only users
        if (normalizedRoles.includes('ADMIN') || normalizedRoles.includes('SYSTEM_ADMIN') || normalizedRoles.includes('SUPER_ADMIN')) {
            if (!UNIT_RESTRICTED_ROLES.has(targetRole)) {
                return true;
            }
        }
        
        // DevMode Role Mapping (yalnızca Teftiş rolleri — genel MÜDÜR eşlemesi kaldırıldı)
        if (normalizedRoles.includes('GOZETMEN') || normalizedRoles.includes('GÖZETMEN')) {
            normalizedRoles.push('AUDIT_SUPERVISOR');
        }
        if (normalizedRoles.includes('MUFETTIS') || normalizedRoles.includes('MÜFETTİŞ')) {
            normalizedRoles.push('AUDITOR');
        }
        if (normalizedRoles.includes('TEFTIS_KURULU_MUDURU') || normalizedRoles.includes('KURUL_BASKANI')) {
            normalizedRoles.push('AUDIT_MANAGER');
        }
        if (normalizedRoles.includes('CAE')) {
            normalizedRoles.push('AUDIT_MANAGER');
        }

        return normalizedRoles.includes(targetRole);
    }, [user]);

    const setRoles = process.env.NODE_ENV === 'development'
        ? (newRoles: string[]) => {
            if (!user) return;
            const updatedUser = { ...user, roles: newRoles };
            setUser(updatedUser);
            localStorage.setItem('user', JSON.stringify(updatedUser));
        }
        : undefined;

    const formatCountdown = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    return (
        <AuthContext.Provider value={{
            user,
            login,
            logout,
            isAuthenticated: !!user,
            isLoading,
            hasPermission,
            hasRole,
            refreshAccessToken,
            setRoles
        }}>
            {children}

            {/* Oturum Zaman Aşımı Uyarı Modalı — Merkezi Tasarım Dili */}
            {idleWarningVisible && (
                <ConfirmModal
                    isOpen={idleWarningVisible}
                    onClose={() => { clearAllIdleTimers(); logout(); }}
                    onConfirm={handleIdleWarningDismiss}
                    title="Oturum Zaman Aşımı Uyarısı"
                    message="Uzun süredir işlem yapılmadı. Oturumunuz otomatik olarak sonlandırılacaktır."
                    confirmText="Oturumu Devam Ettir"
                    cancelText="Çıkış Yap"
                    type="warning"
                >
                    <div className={`text-4xl font-extrabold my-4 font-mono tracking-widest bg-gray-50 p-4 rounded-xl border border-gray-100 ${
                        idleCountdown <= 60 ? 'text-red-500 animate-pulse' : 'text-amber-500'
                    }`}>
                        {formatCountdown(idleCountdown)}
                    </div>
                </ConfirmModal>
            )}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}

// API çağrıları için yardımcı hook
export function useAuthenticatedFetch() {
    const { logout } = useAuth();

    const authFetch = useCallback(async (url: string, options: RequestInit = {}): Promise<Response> => {
        let accessToken = localStorage.getItem('access_token');

        const makeRequest = async (token: string | null) => {
            const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
            const existingHeaders = (options.headers as Record<string, string>) || {};
            const hasContentType = Object.keys(existingHeaders).some((k) => k.toLowerCase() === 'content-type');
            const headers: Record<string, string> = {
                ...existingHeaders,
                ...(!isFormData && !hasContentType ? { 'Content-Type': 'application/json' } : {}),
                ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
            };

            return fetch(url, { ...options, headers });
        };

        let response = await makeRequest(accessToken);

        // 401 ise tekil (deduplicated) merkezi refresh mekanizması üzerinden yenile
        if (response.status === 401) {
            const refreshed = await authEvents.emitUnauthorized();
            if (refreshed) {
                accessToken = localStorage.getItem('access_token');
                response = await makeRequest(accessToken);
            } else {
                logout();
            }
        }

        return response;
    }, [logout]);

    return authFetch;
}
