import React from 'react';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import MoneyText from '@/components/ui/MoneyText';
import StatusBadge from '@/components/ui/StatusBadge';
import { formatDate } from '@/lib/format-utils';
import { HAREKET_TURU, SOZLESME_DURUMU } from '@/lib/risk-gosterge';
import type { VakaMusterisi as Musteri } from '@/lib/vaka-api';
import { ESLESME_DURUMU } from '@/lib/yaptirim';

/** Vakadaki müşterinin künyesi, sözleşmeleri ve son ödemeleri; kaynak sistemden gelir */
export default function VakaMusterisi({ musteri: m }: { musteri: Musteri }) {
    const gercek = m.musteriTuru !== 'TUZEL';
    return (
        <div className="space-y-6">
            <DetailMetaGrid columns={4} items={[
                { label: 'Müşteri No', value: m.musteri_id },
                { label: 'Müşteri Türü', value: gercek ? 'Gerçek kişi' : 'Tüzel kişi' },
                ...(gercek ? [{ label: 'T.C. Kimlik No', value: m.tckn ?? '-' }, { label: 'Doğum Tarihi', value: m.dogumTarihi ? formatDate(m.dogumTarihi) : '-' }] : []),
                { label: 'Vergi Kimlik No', value: m.vergiNo ?? '-' },
                ...(m.pasaportNo ? [{ label: 'Pasaport No', value: m.pasaportNo }] : []),
                { label: 'Uyruk', value: m.uyruk ?? '-' }, { label: 'Şube', value: m.sube ?? '-' }, { label: 'Segment', value: m.segment ?? '-' },
            ]} />
            <Bolum baslik="Sözleşmeler">
                <DataTable
                    data={m.sozlesmeler} rowKey="sozlesme_id" emptyTitle="Sözleşme yok" emptyDescription="Müşterinin kayıtlı sözleşmesi yok."
                    columns={[
                        { key: 'sozlesme_id', header: 'Sözleşme No', grow: true, align: 'left' },
                        { key: 'baslangic_tarihi', header: 'Başlangıç', width: '130px', type: 'date' },
                        { key: 'toplam_tutar', header: 'Tutar', width: '160px', align: 'right', render: s => <MoneyText value={s.toplam_tutar} /> },
                        { key: 'fesihTalepTarihi', header: 'Fesih Talebi', width: '130px', type: 'date' },
                        { key: 'devirTarihi', header: 'Devir', width: '180px', render: s => (s.devirTarihi ? <span className="text-sm text-slate-600">{formatDate(s.devirTarihi)}{s.devralanAdSoyad && <span className="block text-xs">{s.devralanAdSoyad}</span>}</span> : '-') },
                        { key: 'durum', header: 'Durum', width: '150px', render: s => <StatusBadge value={SOZLESME_DURUMU[s.durum] ?? s.durum} /> },
                    ]}
                />
            </Bolum>
            <Bolum baslik={m.hareketler.length === 200 ? 'Son 200 Ödeme' : 'Ödemeler'}>
                <DataTable
                    data={m.hareketler} rowKey="hareket_id" emptyTitle="Ödeme yok" emptyDescription="Müşterinin kayıtlı ödemesi yok."
                    columns={[
                        { key: 'tarih', header: 'Tarih', width: '130px', type: 'date' },
                        { key: 'tip', header: 'Tür', width: '190px', align: 'left', render: h => HAREKET_TURU[h.tip] ?? h.tip },
                        { key: 'tutar', header: 'Tutar', width: '160px', align: 'right', render: h => <MoneyText value={h.tutar} /> },
                        { key: 'sozlesme_id', header: 'Sözleşme No', width: '180px', align: 'left' },
                        { key: 'alacakliAdSoyad', header: 'Alacaklı', grow: true, align: 'left', render: h => (h.alacakliAdSoyad || h.alacakliIban ? <span className="text-sm text-slate-700">{h.alacakliAdSoyad ?? '-'}{h.alacakliIban && <span className="block text-xs text-slate-500 tabular-nums">{h.alacakliIban}</span>}</span> : '-') },
                    ]}
                />
            </Bolum>
            {m.eslesmeler.length > 0 && (
                <Bolum baslik="Yaptırım Eşleşmeleri">
                    <DataTable
                        data={m.eslesmeler} rowKey="id"
                        columns={[
                            { key: 'ad', header: 'Listedeki Ad', grow: true, align: 'left', render: e => e.eslesenAd ?? e.entity.adSoyad },
                            { key: 'liste', header: 'Liste', width: '240px', align: 'left', render: e => e.entity.list.ad },
                            { key: 'skor', header: 'Benzerlik', width: '110px', render: e => Math.round(e.skor) },
                            { key: 'durum', header: 'Durum', width: '180px', render: e => <StatusBadge value={ESLESME_DURUMU[e.durum] ?? e.durum} /> },
                        ]}
                    />
                </Bolum>
            )}
        </div>
    );
}

const Bolum = ({ baslik, children }: { baslik: string; children: React.ReactNode }) => <section className="space-y-3"><p className="text-sm font-bold text-slate-800">{baslik}</p>{children}</section>;
