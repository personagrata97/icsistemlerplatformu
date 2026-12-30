'use client';

import React, { useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import Logo from '@/components/ui/Logo';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useAuth } from '@/context/AuthContext';
import { sifreDegistir } from '@/lib/erisim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler } from '@/lib/kapali';

/** Kural sunucuda da aranır: backend/src/auth/hesap.service.ts */
const EN_AZ = 12;

function useSifre(bitti: () => Promise<void> | void) {
    const { showToast } = useToast();
    const [s, setS] = useState({ eski: '', yeni: '', tekrar: '' });
    const [bekliyor, setBekliyor] = useState(false);
    const farkli = s.tekrar !== '' && s.tekrar !== s.yeni;
    const kaydet = async () => {
        setBekliyor(true);
        try {
            await sifreDegistir(s.eski, s.yeni);
            showToast('Şifreniz değiştirildi.', 'success');
            await bitti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Şifre değiştirilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const yaz = (alan: keyof typeof s) => (e: React.ChangeEvent<HTMLInputElement>) => setS(x => ({ ...x, [alan]: e.target.value }));
    return {
        bekliyor, kaydet, eksik: eksikler(!s.eski && 'Şu anki şifrenizi yazın.', s.yeni.length < EN_AZ ? `En az ${EN_AZ} karakterli yeni bir şifre yazın.` : s.tekrar !== s.yeni && 'Yeni şifreyi tekrar alanına aynı şekilde yazın.'),
        alanlar: (eskiAdi: string) => (
            <div className="space-y-4">
                <FormInput label={eskiAdi} type="password" name="eski" autoComplete="current-password" required autoFocus value={s.eski} onChange={yaz('eski')} />
                <FormInput label="Yeni Şifre" type="password" name="yeni" autoComplete="new-password" required maxLength={72} helperText={`En az ${EN_AZ} karakter, harf ve rakam`} value={s.yeni} onChange={yaz('yeni')} />
                <FormInput label="Yeni Şifre (Tekrar)" type="password" name="tekrar" autoComplete="new-password" required maxLength={72} error={farkli ? 'Yeni şifreyle aynı değil' : undefined} value={s.tekrar} onChange={yaz('tekrar')} />
            </div>
        ),
    };
}

/** Şifresi platformda duran hesabın kullanıcı menüsünden açılır. */
export function SifrePenceresi({ onClose }: { onClose: () => void }) {
    const f = useSifre(onClose);
    return (
        <Modal isOpen onClose={onClose} size="sm" title="Şifre Değiştir" isBusy={f.bekliyor} footer={<ModalFooter onCancel={onClose} submitText="Değiştir" loading={f.bekliyor} disabled={f.eksik} onSubmit={f.kaydet} />}>
            <div className="space-y-4">
                {f.alanlar('Şu Anki Şifre')}
                <p className="text-xs text-slate-500">Başka bilgisayarda açık oturumunuz varsa kapanır.</p>
            </div>
        </Modal>
    );
}

/** Geçici şifreyle giren kişi, kendi şifresini belirlemeden platformu kullanamaz. */
export default function SifreBelirleme() {
    const { user, tazele, logout } = useAuth();
    const f = useSifre(tazele);
    return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
            <form className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl" onSubmit={e => { e.preventDefault(); if (!f.eksik) f.kaydet(); }}>
                <Logo yukseklik={56} className="mx-auto mb-6" />
                <p className="text-center text-xl font-bold text-slate-900">Şifrenizi belirleyin</p>
                <p className="mb-6 mt-1 text-center text-sm text-slate-500">{user?.displayName}, geçici şifrenizin yerine yalnızca sizin bileceğiniz bir şifre yazın.</p>
                {f.alanlar('Geçici Şifre')}
                <Button type="submit" className="mt-6 w-full" isLoading={f.bekliyor} disabled={f.eksik}>Kaydet ve Devam Et</Button>
                <Button type="button" variant="ghost" className="mt-2 w-full" onClick={logout}>Çıkış Yap</Button>
            </form>
        </div>
    );
}
