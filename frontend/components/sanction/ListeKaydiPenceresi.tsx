'use client';

import React from 'react';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { formatDate } from '@/lib/format-utils';
import { dogumYaz, KAYIT_TURU, type ListeKaydi } from '@/lib/yaptirim';

/** Listedeki kaydın kaynağında yayımlanan bütün bilgileri */
export default function ListeKaydiPenceresi({ kayit, numaraAdi, onClose }: { kayit: ListeKaydi; numaraAdi: string; onClose: () => void }) {
    return (
        <Modal isOpen onClose={onClose} title="Liste Kaydı" altBaslik={kayit.adSoyad} size="lg" footer={<ModalFooter onCancel={onClose} cancelText="Kapat" />}>
            <DetailMetaGrid
                items={[
                    { label: 'Tür', value: KAYIT_TURU[kayit.tur] ?? kayit.tur },
                    { label: numaraAdi, value: kayit.kararNo },
                    { label: 'Doğum tarihi', value: dogumYaz(kayit.dogumTarihleri) },
                    { label: 'Uyruk', value: kayit.uyruk },
                    { label: 'Kimlik ve pasaport no', value: kayit.kimlikler.join(', ') },
                    { label: 'Listeye giriş', value: kayit.listeyeGirisTarihi && formatDate(kayit.listeyeGirisTarihi) },
                    { label: 'Diğer adlar', value: kayit.digerAdlar.join(', '), colSpan: 2 },
                    { label: 'Açıklama', value: kayit.aciklama, colSpan: 2 },
                ]}
            />
        </Modal>
    );
}
