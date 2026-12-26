import React from 'react';
import ImzaListesi from '@/components/shared/ImzaListesi';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import MetinBolumu from '@/components/ui/MetinBolumu';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import type { RiskKabuluDetayi } from '@/lib/risk-kabulu-api';

/** Talebin kendisi, verilen görüş ve onaylar. Risk Yönetimi, birim, Teftiş Kurulu ve İç Kontrol aynı bilgiyi görür. */
export default function RiskKabuluBilgisi({ k }: { k: RiskKabuluDetayi }) {
    const bitti = ['REDDEDILDI', 'DURDURULDU', 'GERI_CEKILDI', 'SONA_ERDI'].includes(k.durum);
    return (
        <div className="space-y-5">
            <DetailMetaGrid columns={3} items={[
                { label: 'İsteyen', value: kimNeZaman(k.isteyen.displayName, k.created_at) },
                { label: 'Kabulün Bitiş Tarihi', value: formatDate(k.bitisTarihi) },
                ...(k.durum === 'ONAYDA' ? [{ label: 'Onaylayacak', value: [k.onaylayacaklar.join(' ya da '), k.onayBirimi].filter(Boolean).join(', ') }] : []),
            ]} />
            <MetinBolumu baslik="Gerekçe">{k.gerekce}</MetinBolumu>
            <MetinBolumu baslik="Alınacak Önlem">{k.onlem}</MetinBolumu>
            {k.durum === 'IADEDE' && <MetinBolumu baslik="İade Gerekçesi">{k.sonucNotu}</MetinBolumu>}
            {k.gorus && (
                <MetinBolumu baslik="Risk Yönetiminin Görüşü" alt={[k.gorus === 'OLUMLU' ? 'Olumlu' : 'Olumsuz', kimNeZaman(k.gorusVeren?.displayName, k.gorusTarihi)].join(' · ')}>{k.gorusMetni}</MetinBolumu>
            )}
            {k.imza ? <section className="space-y-2"><p className="text-sm font-bold text-slate-800">İmzalar</p><ImzaListesi belge={k.imza} onDegisti={() => undefined} /></section> : k.onaylar.map(o => <MetinBolumu key={o.birim} baslik="Yönetici Onayı" alt={[o.birim, kimNeZaman(o.ad, o.tarih)].join(' · ')}>{o.not}</MetinBolumu>)}
            {bitti && k.sonucNotu !== k.gorusMetni && <MetinBolumu baslik={k.durum === 'REDDEDILDI' ? 'Ret Gerekçesi' : k.durum === 'DURDURULDU' ? 'Durdurma Gerekçesi' : k.durum === 'GERI_CEKILDI' ? 'Geri Çekme Gerekçesi' : 'Sona Erme Nedeni'} alt={k.sonucVeren ? kimNeZaman(k.sonucVeren, k.sonucTarihi) : formatDate(k.sonucTarihi)}>{k.sonucNotu}</MetinBolumu>}
        </div>
    );
}
