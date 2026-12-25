import React from 'react';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import MoneyText from '@/components/ui/MoneyText';
import StatusBadge from '@/components/ui/StatusBadge';
import { formatDate, formatPhone } from '@/lib/format-utils';
import { HAREKET_TURU, ODEME_KANALI, SOZLESME_DURUMU } from '@/lib/risk-gosterge';
import { ESLESME_DURUMU, type MusteriKaydi } from '@/lib/yaptirim';

/** Müşterinin künyesi, sözleşmeleri ve son ödemeleri; kaynak sistemden gelir */
export default function MusteriKunyesi({ musteri: m }: { musteri: MusteriKaydi }) {
    const gercek = m.musteriTuru !== 'TUZEL';
    return (
        <div className="space-y-6">
            <DetailMetaGrid columns={4} items={[
                { label: 'Müşteri No', value: m.musteri_id },
                { label: 'Müşteri Türü', value: gercek ? 'Gerçek kişi' : 'Tüzel kişi' },
                ...(gercek ? [{ label: 'T.C. Kimlik No', value: m.tckn ?? '-' }, { label: 'Doğum Tarihi', value: m.dogumTarihi ? formatDate(m.dogumTarihi) : '-' }] : []),
                { label: 'Vergi Kimlik No', value: m.vergiNo ?? '-' },
                ...(m.pasaportNo ? [{ label: 'Pasaport No', value: m.pasaportNo }] : []),
                { label: 'Uyruk', value: m.uyruk ?? '-' }, { label: 'Şube', value: m.sube || '-' }, { label: 'Segment', value: m.segment ?? '-' },
                { label: gercek ? 'Meslek' : 'Faaliyet Konusu', value: m.meslek ?? '-' }, { label: 'Beyan Edilen Aylık Gelir', value: m.aylikGelir === null ? '-' : <MoneyText value={m.aylikGelir} /> },
                { label: 'Telefon', value: m.telefon ? formatPhone(m.telefon) : '-' }, { label: 'Adres', value: m.adres ?? '-' },
            ]} />
            <Bolum baslik="Sözleşmeler">
                <DataTable
                    data={m.sozlesmeler} rowKey="sozlesme_id" emptyTitle="Sözleşme yok" emptyDescription="Müşterinin kayıtlı sözleşmesi yok."
                    columns={[
                        { key: 'sozlesme_id', header: 'Sözleşme No', grow: true, align: 'left' },
                        { key: 'baslangic_tarihi', header: 'Başlangıç', width: '130px', type: 'date' },
                        { key: 'toplam_tutar', header: 'Tutar', width: '160px', align: 'right', render: s => <MoneyText value={s.toplam_tutar} /> },
                        { key: 'fesihTalepTarihi', header: 'Fesih Talebi', width: '130px', type: 'date' },
                        { key: 'tahsisat', header: 'Tahsisat', width: '140px', align: 'left', render: s => <Tahsisat sozlesme={s} /> },
                        { key: 'devirler', header: 'Devir', width: '220px', align: 'left', render: s => (s.devirler.length ? (
                            <div className="space-y-1 text-sm text-slate-700">{s.devirler.map(d => <div key={d.id}><span className="whitespace-nowrap">{formatDate(d.tarih)}</span><span className="block text-xs text-slate-600">{d.devredenAd ?? '-'} → {d.devralanAd ?? '-'}{d.yakinlik && `, ${d.yakinlik}`}</span></div>)}</div>
                        ) : '-') },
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
                        { key: 'kanal', header: 'Kanal', width: '120px', align: 'left', render: h => (h.kanal ? ODEME_KANALI[h.kanal] ?? h.kanal : '-') },
                        { key: 'odeyenAdSoyad', header: 'Ödeyen', width: '180px', align: 'left', render: h => h.odeyenAdSoyad ?? '-' },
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

/** Ödenmişse gerçekleşen, ödenmemişse beklenen tahsisat tarihi */
function Tahsisat({ sozlesme: s }: { sozlesme: MusteriKaydi['sozlesmeler'][number] }) {
    const [tarih, ad] = s.teslim_tarihi_gerceklesen ? [s.teslim_tarihi_gerceklesen, 'Ödendi'] : s.tahsisat_hakedis_tarihi ? [s.tahsisat_hakedis_tarihi, 'Hakediş'] : [s.teslim_tarihi_planlanan, 'Planlanan'];
    return tarih ? <span className="whitespace-nowrap text-sm text-slate-700">{formatDate(tarih)}<span className="block text-xs text-slate-600">{ad}</span></span> : <>-</>;
}
