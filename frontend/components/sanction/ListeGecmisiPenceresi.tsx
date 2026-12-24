'use client';

import React, { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { sanctionApi } from '@/lib/sanction-api';
import type { ListeGuncellemesi, YaptirimListesi } from '@/lib/yaptirim';

const sayi = (n: number) => <span className="text-sm tabular-nums text-slate-700">{n.toLocaleString('tr-TR')}</span>;

export default function ListeGecmisiPenceresi({ liste, onClose }: { liste: YaptirimListesi; onClose: () => void }) {
    const { showToast } = useToast();
    const [satirlar, setSatirlar] = useState<ListeGuncellemesi[] | null>(null);
    useEffect(() => { sanctionApi.getListUpdates(liste.kod).then(setSatirlar).catch(e => { setSatirlar([]); showToast(getUserErrorMessage(e, 'Listenin geçmişi okunamadı.'), 'error'); }); }, [liste.kod, showToast]);

    return (
        <Modal isOpen onClose={onClose} title="Liste Geçmişi" altBaslik={liste.ad} size="2xl" footer={<ModalFooter onCancel={onClose} cancelText="Kapat" />}>
            <DataTable<ListeGuncellemesi>
                data={satirlar ?? []} rowKey="id" loading={!satirlar} emptyIcon={History} emptyTitle="Liste henüz yüklenmedi"
                columns={[
                    { key: 'created_at', header: 'Yüklenme', width: '150px', align: 'left', render: g => <DateDisplay date={g.created_at} format="datetime" className="whitespace-nowrap text-sm text-slate-700" /> },
                    { key: 'dosyaAdi', header: 'Dosya', grow: true, align: 'left', render: g => <span className="break-all text-sm text-slate-700">{g.dosyaAdi}</span> },
                    { key: 'yayinTarihi', header: 'Yayın Tarihi', width: '120px', render: g => <DateDisplay date={g.yayinTarihi} className="text-sm text-slate-600" /> },
                    { key: 'kayitSayisi', header: 'Kayıt', width: '90px', align: 'right', render: g => sayi(g.kayitSayisi) },
                    { key: 'eklenen', header: 'Eklenen', width: '90px', align: 'right', render: g => sayi(g.eklenen) },
                    { key: 'cikan', header: 'Çıkan', width: '80px', align: 'right', render: g => sayi(g.cikan) },
                    { key: 'degisen', header: 'Değişen', width: '90px', align: 'right', render: g => sayi(g.degisen) },
                    { key: 'yukleyen', header: 'Yükleyen', width: '160px', align: 'left', render: g => <span className="whitespace-nowrap text-sm text-slate-600">{g.yukleyen}</span> },
                ]}
            />
        </Modal>
    );
}
