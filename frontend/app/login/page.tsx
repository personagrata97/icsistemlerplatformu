'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import FormInput from '@/components/ui/FormInput';
import Button from '@/components/ui/Button';
import { Lock, User, Eye, EyeOff } from 'lucide-react';
import { API_BASE_URL } from '@/lib/config';
import { istek } from '@/lib/http';
import { getUserErrorMessage, parseApiError } from '@/lib/error-utils';
import ThemeToggle from '@/components/ui/ThemeToggle';
import { useKurumOzeti } from '@/lib/kurum';
import Logo from '@/components/ui/Logo';

/** Etik Hat'ın ayrı adresi varsa oraya, yoksa bu adresteki sayfasına gidilir. */
const ETIK_ADRESI = process.env.NEXT_PUBLIC_ETHICS_URL?.trim() || '/ethics';

export default function LoginPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const { login } = useAuth();
    const { showToast } = useToast();
    const kurum = useKurumOzeti();

    // Oturumu kapanan kullanıcı neden giriş ekranında olduğunu görür.
    useEffect(() => {
        if (new URLSearchParams(window.location.search).has('sure')) showToast('Oturumunuzun süresi doldu. Yeniden giriş yapın.', 'info');
    }, [showToast]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const res = await istek(`${API_BASE_URL}/auth/login`, { method: 'POST', body: JSON.stringify({ username, password }) });
            if (!res.ok) throw await parseApiError(res, 'Giriş yapılamadı.');
            if (!(await istek(`${API_BASE_URL}/auth/me`)).ok) {
                throw new Error('Tarayıcınız oturumu saklamadı. Platformu https ile başlayan adresinden açın ve çerezlere izin verin.');
            }
            login(await res.json());
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'Giriş yapılamadı.'), 'error');
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 font-sans">
            <div className="fixed top-4 right-4 z-40">
                <ThemeToggle className="bg-white border border-slate-200 shadow-sm rounded-xl h-10 w-10" />
            </div>
            <div className="w-full max-w-md">
                <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-8">
                    <div className="text-center mb-8">
                        <Logo yukseklik={64} className="mx-auto mb-6" />
                        <h1 className="text-2xl font-bold text-slate-900 mb-1">Pharos</h1>
                        <p className="text-sm text-slate-500 font-medium">İç Sistemler Platformu</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <FormInput
                            label="Kullanıcı Adı"
                            name="username"
                            autoComplete="username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            leftIcon={<User size={18} />}
                            required
                            autoFocus
                        />
                        <div className="relative">
                            <FormInput
                                label="Şifre"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                leftIcon={<Lock size={18} />}
                                inputClassName="pr-11"
                                required
                            />
                            <button
                                type="button"
                                aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute bottom-0 right-0 h-[42px] w-11 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                        {kurum?.sirketHesabi && <p className="text-xs text-slate-500">Bilgisayarınızı açarken kullandığınız kullanıcı adı ve şifreyle giriş yapın.</p>}
                        <Button type="submit" variant="primary" isLoading={loading} className="w-full">
                            Giriş Yap
                        </Button>
                    </form>
                </div>

                <p className="mt-6 text-center text-sm text-slate-500">
                    Etik dışı bir durumu giriş yapmadan{' '}
                    <a
                        href={ETIK_ADRESI}
                        {...(ETIK_ADRESI.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
                        className="font-semibold text-primary hover:underline"
                    >
                        Etik Hat
                    </a>
                    {' '}üzerinden bildirebilirsiniz.
                </p>
                <p className="mt-2 text-center text-xs text-slate-400">{kurum ? `© ${new Date().getFullYear()} ${kurum.ad}` : '\u00a0'}</p>
            </div>
        </div>
    );
}
