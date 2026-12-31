'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, FileText, Paperclip, Upload } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DosyaYuklePenceresi from '@/components/audit/kagit/DosyaYuklePenceresi';
import KagitPenceresi from '@/components/audit/kagit/KagitPenceresi';
import SablonSecimi from '@/components/audit/kagit/SablonSecimi';
import BelgeGoruntule, { goruntulenebilir } from '@/components/shared/BelgeGoruntule';
import Button from '@/components/ui/Button';
import DataTable, { type Column } from '@/components/ui/DataTable';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ekTuruAdi, kagitApi, type Kagit, type KagitListesiYaniti } from '@/lib/kagit-api';

/** Denetimin çalışma kâğıtları; `ek` verilirse rapor ekleri. */
export default function KagitListesi({ denetimId, ek = false, surum = 0, onDegisti }: { denetimId: string; ek?: boolean; surum?: number; onDegisti?: () => void }) {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<KagitListesiYaniti | null>(null);
    const [secilen, setSecilen] = useState<string | null>(null);
    const [acik, setAcik] = useState<Kagit | null>(null);
    const [pencere, setPencere] = useState<'yukle' | 'sablon' | null>(null);

    const oku = useCallback(async () => {
        try { setVeri(await kagitApi.liste(denetimId, ek)); } catch (e) {
            setVeri({ eklenebilir: false, imzaliRaporEklenebilir: false, kagitlar: [] });
            showToast(getUserErrorMessage(e, 'Çalışma kâğıtları yüklenemedi.'), 'error');
        }
    }, [denetimId, ek, showToast]);
    useEffect(() => { oku(); }, [oku, surum]);
    const yenile = () => { oku(); onDegisti?.(); };
    const dosya = async (is: () => Promise<unknown>) => { try { await is(); } catch (e) { showToast(getUserErrorMessage(e, 'Dosya açılamadı.'), 'error'); } };

    const kolonlar: Column<Kagit>[] = [
        {
            key: 'baslik', header: ek ? 'Belge' : 'Çalışma Kâğıdı', align: 'left',
            render: k => (
                <div>
                    <p className="cell-title">{k.baslik}</p>
                    <p className="cell-subtitle">{[k.tur, k.surum > 1 && `${k.surum}. sürüm`, k.duzenleyen && `${k.duzenleyen} düzenliyor`, ek && k.aciklama].filter(Boolean).join(' · ')}</p>
                </div>
            ),
        },
        ...(ek ? [{ key: 'ekTuru', header: 'Türü', render: (k: Kagit) => ekTuruAdi(k.ekTuru) }] : []),
        { key: 'hazirlayan', header: ek ? 'Yükleyen' : 'Hazırlayan', align: 'left', type: 'user' },
        { key: 'hazirlanma', header: ek ? 'Yüklenme' : 'Hazırlanma', type: 'datetime' },
        ...(ek ? [] : [
            ...(veri?.kagitlar.some(k => k.gozdenGeciren) ? [{ key: 'gozdenGeciren', header: 'Gözden Geçiren', align: 'left' as const, type: 'user' as const }] : []),
            { key: 'onaylayan', header: 'Onaylayan', align: 'left' as const, type: 'user' as const },
            { key: 'durum', header: 'Durum', render: (k: Kagit) => <StatusBadge value={k.durum ?? ''} size="sm" /> },
        ]),
        {
            key: 'actions',
            render: k => (
                <TableActions items={[
                    { islem: 'incele', onClick: () => setSecilen(k.id) },
                    { islem: 'goruntule', hidden: !goruntulenebilir(k.uzanti), onClick: () => setAcik(k) },
                    { islem: 'indir', onClick: () => dosya(() => kagitApi.indir(k.id, k.baslik)) },
                ]} />
            ),
        },
    ];
    const kagit = veri?.kagitlar.find(k => k.id === secilen);
    const eklendi = (id: string) => { setPencere(null); setSecilen(ek ? null : id); yenile(); };

    return (
        <>
            <DataTable
                title={ek ? 'Rapor Ekleri' : 'Çalışma Kâğıtları'} icon={ek ? FileText : Paperclip} columns={kolonlar} data={veri?.kagitlar ?? []} loading={!veri} rowKey="id" hoverable
                onRowClick={k => setSecilen(k.id)} paginated itemsPerPage={10}
                emptyTitle={ek ? 'Rapor eki yok' : 'Çalışma kâğıdı yok'}
                emptyDescription={ek ? 'Açılış ve kapanış tutanakları ile rapora eklenecek belgeler burada durur.' : 'Bir şablondan başlayın ya da hazır dosyanızı yükleyin.'}
                rightElement={veri?.eklenebilir ? (
                    <div className="flex flex-wrap gap-2">
                        {!ek && <Button yetki="AUDIT:EDIT" variant="secondary" size="sm" leftIcon={<Copy size={14} />} onClick={() => setPencere('sablon')}>Şablondan Başla</Button>}
                        <Button yetki="AUDIT:EDIT" size="sm" leftIcon={<Upload size={14} />} onClick={() => setPencere('yukle')}>Dosya Yükle</Button>
                    </div>
                ) : undefined}
            />
            {pencere === 'yukle' && <DosyaYuklePenceresi denetimId={denetimId} tur={ek ? 'ek' : 'kagit'} onClose={() => setPencere(null)} onYuklendi={eklendi} />}
            {pencere === 'sablon' && <SablonSecimi denetimId={denetimId} onClose={() => setPencere(null)} onAcildi={eklendi} />}
            {kagit && <KagitPenceresi kagit={kagit} onClose={() => setSecilen(null)} onDegisti={yenile} />}
            {acik && <BelgeGoruntule ad={acik.baslik} dosyaAdi={acik.uzanti} oku={() => kagitApi.icerik(acik.id)} indir={() => kagitApi.indir(acik.id, acik.baslik)} onKapat={() => setAcik(null)} />}
        </>
    );
}
