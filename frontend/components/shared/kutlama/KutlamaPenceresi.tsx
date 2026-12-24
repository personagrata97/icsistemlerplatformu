'use client';

import { useEffect, useState } from 'react';
import { Award, Cake, TrendingUp, type LucideIcon } from 'lucide-react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { getPhotoUrl } from '@/lib/format-utils';
import { kutlamaApi, type Kutlama, type KutlamaTuru } from '@/lib/kutlama-api';

const METIN: Record<KutlamaTuru, { simge: LucideIcon; baslik: (k: Kutlama) => string; ileti: (k: Kutlama) => string }> = {
    DOGUM_GUNU: { simge: Cake, baslik: () => 'Doğum gününüz kutlu olsun', ileti: () => 'Sağlıklı, mutlu ve başarılı bir yıl dileriz.' },
    KIDEM: { simge: Award, baslik: k => `Kurumdaki ${k.yil}. yılınız kutlu olsun`, ileti: () => 'Emeğiniz ve katkılarınız için teşekkür ederiz.' },
    TERFI: { simge: TrendingUp, baslik: () => 'Yeni göreviniz hayırlı olsun', ileti: k => `${k.unvan} olarak başarılarınızın devamını dileriz.` },
};
const RENKLER = ['bg-emerald-400', 'bg-amber-400', 'bg-blue-400', 'bg-red-400'];
/** Yerleri sabittir; her açılışta aynı düzen görünür. */
const PARCALAR = Array.from({ length: 28 }, (_, i) => ({ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.12}s`, animationDuration: `${2.2 + (i % 5) * 0.3}s` }));

/** Kişinin kendi kutlaması. Oturum açılınca bir kez gelir, kapatılınca o kutlama bir daha açılmaz. */
export default function KutlamaPenceresi() {
    const { user } = useAuth();
    const [sira, setSira] = useState<Kutlama[]>([]);
    const id = user?.id;
    // Kutlama işe engel olmaz: okunamazsa sessizce geçilir.
    useEffect(() => { if (id) kutlamaApi.oku().then(k => setSira(k.benim)).catch(() => undefined); }, [id]);

    const kutlama = sira[0];
    if (!user || !kutlama) return null;
    const { simge: Simge, baslik, ileti } = METIN[kutlama.tur];
    const foto = getPhotoUrl(user.photoUrl ?? undefined);
    const kapat = () => { kutlamaApi.goruldu(kutlama.anahtar).catch(() => undefined); setSira(s => s.slice(1)); };

    return (
        <Modal key={kutlama.anahtar} isOpen onClose={kapat} title="Tebrikler" size="sm">
            <div className="relative overflow-hidden px-2 py-4 text-center">
                <div aria-hidden className="pointer-events-none absolute inset-0">
                    {PARCALAR.map((stil, i) => <span key={i} style={stil} className={`konfeti ${RENKLER[i % RENKLER.length]} ${i % 3 ? 'h-2.5 w-1.5 rounded-sm' : 'h-2 w-2 rounded-full'}`} />)}
                </div>
                <div className="relative">
                    <div className="relative mx-auto h-20 w-20">
                        <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-primary/10 bg-primary/10 text-primary">
                            {foto ? <img src={foto} alt="" className="h-full w-full object-cover" /> : <Simge size={34} />}
                        </div>
                        {foto && <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-primary text-white"><Simge size={16} /></span>}
                    </div>
                    <p className="mt-5 text-sm font-medium text-slate-500">{user.displayName}</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{baslik(kutlama)}</p>
                    <p className="mx-auto mt-2 max-w-xs text-sm text-slate-600">{ileti(kutlama)}</p>
                    <Button className="mt-6" onClick={kapat}>Teşekkürler</Button>
                </div>
            </div>
        </Modal>
    );
}
