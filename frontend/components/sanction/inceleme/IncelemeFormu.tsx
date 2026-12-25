import React from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import { secenekler } from '@/lib/alanlar';
import { KAYNAK, KAYNAK_SONUCU, NEDEN, type IncelemeDetayi, type IncelemeIcerigi } from '@/lib/inceleme-api';

/** İncelemenin elle doldurulan bölümü. `degistir` verilmezse yalnızca okunur. */
export default function IncelemeFormu({ inceleme: i, form, degistir }: { inceleme: IncelemeDetayi; form: IncelemeIcerigi; degistir?: (f: IncelemeIcerigi) => void }) {
    if (!degistir) {
        return (
            <div className="space-y-6">
                <DetailMetaGrid columns={3} items={[{ label: 'İş İlişkisinin Amacı', value: form.bilgiler.amac || '-' }, { label: 'Meslek ya da Faaliyet', value: form.bilgiler.faaliyet || '-' }, { label: 'Fonun Kaynağı', value: form.bilgiler.fonKaynagi || '-' }]} />
                <Bolum baslik="Bakılan Kaynaklar">
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {form.kaynaklar.map(k => (
                            <li key={k.kod} className="grid grid-cols-1 gap-1 p-4 text-sm sm:grid-cols-[14rem_1fr] sm:gap-4">
                                <span className="font-semibold text-slate-800">{KAYNAK[k.kod]}</span>
                                <span className={k.sonuc === 'KAYIT' ? 'text-red-700' : 'text-slate-600'}>{k.sonuc ? KAYNAK_SONUCU[k.sonuc] : 'Bakılmadı'}{k.not && <span className="block whitespace-pre-line text-slate-600">{k.not}</span>}</span>
                            </li>
                        ))}
                    </ul>
                </Bolum>
            </div>
        );
    }
    const bilgi = (b: Partial<IncelemeIcerigi['bilgiler']>) => degistir({ ...form, bilgiler: { ...form.bilgiler, ...b } });
    const kaynak = (kod: string, b: Partial<IncelemeIcerigi['kaynaklar'][number]>) => degistir({ ...form, kaynaklar: form.kaynaklar.map(k => (k.kod === kod ? { ...k, ...b } : k)) });
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <CustomSelect label="Neden" required value={form.neden} onChange={v => degistir({ ...form, neden: v as IncelemeIcerigi['neden'] })} options={secenekler(NEDEN).filter(n => n.value !== 'DONEMLIK' || i.neden === 'DONEMLIK')} />
                <CustomSelect label="Sorumlu" placeholder="Atanmadı" value={form.sorumluId ?? ''} onChange={v => degistir({ ...form, sorumluId: (v as string) || null })} options={i.sorumlular.map(k => ({ value: k.id, label: k.displayName, subtitle: k.title ?? undefined }))} />
                <FormInput label="İş İlişkisinin Amacı" required maxLength={1000} value={form.bilgiler.amac} onChange={e => bilgi({ amac: e.target.value })} />
                <FormInput label="Meslek ya da Faaliyet" required maxLength={1000} value={form.bilgiler.faaliyet} onChange={e => bilgi({ faaliyet: e.target.value })} />
            </div>
            <FormTextarea label="Fonun Kaynağı" required rows={3} maxLength={2000} helperText="Peşinat ve taksitlerin hangi gelirle ödendiği ve buna dayanak alınan belge" value={form.bilgiler.fonKaynagi} onChange={e => bilgi({ fonKaynagi: e.target.value })} />
            <Bolum baslik="Bakılan Kaynaklar">
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {form.kaynaklar.map(k => (
                        <div key={k.kod} className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-[13rem_13rem_1fr] sm:items-center">
                            <span className="text-sm font-semibold text-slate-800">{KAYNAK[k.kod]}</span>
                            <CustomSelect ariaLabel={`${KAYNAK[k.kod]} sonucu`} placeholder="Bakılmadı" value={k.sonuc ?? ''} onChange={v => kaynak(k.kod, { sonuc: (v || null) as typeof k.sonuc })} options={secenekler(KAYNAK_SONUCU)} />
                            <FormInput aria-label={`${KAYNAK[k.kod]} açıklaması`} maxLength={2000} placeholder={k.sonuc === 'KAYIT' ? 'Kaydın tarihi, konusu ve bağlantısı' : 'Açıklama'} value={k.not} onChange={e => kaynak(k.kod, { not: e.target.value })} />
                        </div>
                    ))}
                </div>
            </Bolum>
        </div>
    );
}

const Bolum = ({ baslik, children }: { baslik: string; children: React.ReactNode }) => <section className="space-y-3"><p className="text-sm font-bold text-slate-800">{baslik}</p>{children}</section>;
