'use client';

import React, { useState } from 'react';
import { AlertCircle, Check, Copy, Info, ListPlus, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import { MoneyInput } from '@/components/ui/MoneyInput';
import SectionCard from '@/components/ui/SectionCard';
import Switch from '@/components/ui/Switch';
import Tooltip from '@/components/ui/Tooltip';
import { panoyaKopyala } from '@/lib/pano';
import { formatDate, formatMoney } from '@/lib/format-utils';
import type { BildirimDosyasi as Dosya, FormAlani, FormBolumu, FormSorunu, FormTanimi, Satir, SatirliBolum } from '@/lib/vaka-api';

const gorunen = (a: FormAlani, s: Satir) => !a.kosul || a.kosul.degerler.includes(String(s[a.kosul.alan] ?? ''));
const satirAdi = (b: FormBolumu, s: Satir, i: number) => (b.kod === 'kisiler' ? [s.ad, s.soyad].filter(Boolean).join(' ') : b.kod === 'kuruluslar' ? String(s.unvan ?? '') : '') || `${i + 1}. ${b.kod === 'islemler' ? 'işlem' : b.kod === 'kisiler' ? 'kişi' : 'kuruluş'}`;
const degerYaz = (a: FormAlani, v: Satir[string]) => (a.tur === 'evetHayir' ? (v ? 'Evet' : 'Hayır') : v === null || v === undefined || v === '' ? '' : a.tur === 'tarih' ? formatDate(String(v)) : a.tur === 'para' ? formatMoney(Number(v)).replace(/[^\d.,]/g, '') : String(v));

/** Şüpheli işlem bildirim formu. Bölümler ve alanlar sunucudan, MASAK.Online’daki sırayla gelir. Düzenlenemiyorsa değerler kopyalanabilir gösterilir. */
export default function BildirimDosyasi({ tanim, dosya, sorunlar, olgular, degistir }: {
    tanim: FormTanimi; dosya: Dosya; sorunlar: FormSorunu[]; olgular: string | null;
    /** Verilmezse yalnızca gösterilir */
    degistir?: (d: Dosya) => void;
}) {
    const satirlariYaz = (bolum: SatirliBolum, satirlar: Satir[]) => degistir?.({ ...dosya, [bolum]: satirlar });
    return (
        <div className="space-y-5">
            {tanim.bolumler.map(b => {
                const { kod } = b;
                if (kod === 'genel') return <Bolum key={kod} harf={b.harf} ad={b.ad} sorunlar={sorunlar.filter(s => s.bolum === kod)}><Alanlar alanlar={b.alanlar} satir={dosya.genel} yaz={degistir && (genel => degistir({ ...dosya, genel }))} /></Bolum>;
                const satirlar = dosya[kod];
                return (
                    <Bolum
                        key={kod} harf={b.harf} ad={b.ad} sorunlar={sorunlar.filter(s => s.bolum === kod)}
                        dugme={degistir && <Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => satirlariYaz(kod, [...satirlar, {}])}>{b.cogul?.ekle}</Button>}
                    >
                        {satirlar.length === 0 ? !sorunlar.some(s => s.bolum === kod) && <p className="text-sm text-slate-500">{b.cogul?.bos}</p> : (
                            <div className="space-y-4">
                                {satirlar.map((s, i) => (
                                    <SectionCard
                                        key={i} compact collapsible title={satirAdi(b, s, i)}
                                        actions={degistir && <Button size="sm" variant="ghost" leftIcon={<Trash2 size={14} />} onClick={() => satirlariYaz(kod, satirlar.filter((_, j) => j !== i))}>Çıkar</Button>}
                                    >
                                        <Alanlar alanlar={b.alanlar} satir={s} yaz={degistir && (y => satirlariYaz(kod, satirlar.map((x, j) => (j === i ? y : x))))} />
                                    </SectionCard>
                                ))}
                            </div>
                        )}
                    </Bolum>
                );
            })}
            <Bolum harf="F" ad="Şüphe Kategorileri" sorunlar={sorunlar.filter(s => s.bolum === 'kategoriler')}>
                {degistir
                    ? <CustomSelect
                        label={`Kategoriler (en çok ${tanim.enCokKategori})`} isMulti showSearch value={dosya.kategoriler} onChange={x => degistir({ ...dosya, kategoriler: (x as string[]).slice(0, tanim.enCokKategori) })}
                        options={tanim.kategoriler.map(k => ({ value: k.kod, label: `${k.kod} ${k.ad}`, disabled: dosya.kategoriler.length >= tanim.enCokKategori && !dosya.kategoriler.includes(k.kod) }))}
                    />
                    : dosya.kategoriler.map(k => <Deger key={k} ad={k} deger={tanim.kategoriler.find(x => x.kod === k)?.ad ?? k} />)}
            </Bolum>
            <Bolum
                harf="G" ad="Şüphenin Açıklaması" sorunlar={sorunlar.filter(s => s.bolum === 'aciklama')}
                dugme={degistir && olgular && (
                    <Tooltip content="Sözleşmeleri ve uyarıları açıklamanın sonuna ekler. Değerlendirmeyi siz yazarsınız."><span>
                        <Button size="sm" variant="secondary" leftIcon={<ListPlus size={14} />} disabled={dosya.aciklama.includes(olgular)} onClick={() => degistir({ ...dosya, aciklama: [dosya.aciklama.trim(), olgular].filter(Boolean).join('\n\n') })}>Kayıtlardaki Bilgileri Ekle</Button>
                    </span></Tooltip>
                )}
            >
                {degistir
                    ? <FormTextarea
                        label="Açıklama" required rows={14} maxLength={tanim.aciklama.enCok} value={dosya.aciklama} onChange={e => degistir({ ...dosya, aciklama: e.target.value })}
                        helperText={`${dosya.aciklama.trim().length.toLocaleString('tr-TR')} karakter; en az ${tanim.aciklama.enAz}. Kim, neyi, ne zaman, nerede ve nasıl yaptı; neden şüphelendiniz?`}
                    />
                    : <Deger ad="Açıklama" deger={dosya.aciklama} />}
            </Bolum>
        </div>
    );
}

function Bolum({ harf, ad, dugme, sorunlar, children }: { harf: string; ad: string; dugme?: React.ReactNode; sorunlar: FormSorunu[]; children: React.ReactNode }) {
    return (
        <SectionCard title={`${harf}. ${ad}`} actions={dugme} bodyClassName="space-y-4">
            {sorunlar.length > 0 && (
                <ul className="space-y-1">
                    {sorunlar.map(s => (
                        <li key={s.ileti} className={`flex items-start gap-2 text-sm ${s.engel ? 'text-amber-700' : 'text-slate-500'}`}>
                            {s.engel ? <AlertCircle size={16} className="mt-0.5 shrink-0" /> : <Info size={16} className="mt-0.5 shrink-0" />}{s.ileti}
                        </li>
                    ))}
                </ul>
            )}
            {children}
        </SectionCard>
    );
}

function Alanlar({ alanlar, satir, yaz }: { alanlar: FormAlani[]; satir: Satir; yaz?: (s: Satir) => void }) {
    const gorunenler = alanlar.filter(a => gorunen(a, satir));
    if (!yaz) return <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">{gorunenler.filter(a => degerYaz(a, satir[a.kod])).map(a => <Deger key={a.kod} ad={a.ad} deger={degerYaz(a, satir[a.kod])} genis={a.tur === 'uzun'} />)}</div>;
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {gorunenler.map(a => <div key={a.kod} className={a.tur === 'uzun' ? 'sm:col-span-2 lg:col-span-3' : ''}><Girdi alan={a} satir={satir} yaz={v => yaz({ ...satir, [a.kod]: v })} /></div>)}
        </div>
    );
}

function Girdi({ alan: a, satir, yaz }: { alan: FormAlani; satir: Satir; yaz: (v: Satir[string]) => void }) {
    const deger = satir[a.kod], metin = typeof deger === 'string' ? deger : '';
    const ipucu = a.ipucu && <p className="mt-1 text-xs text-slate-500">{a.ipucu}</p>;
    switch (a.tur) {
        case 'secim': return <><CustomSelect label={a.ad} required={a.zorunlu} value={metin} onChange={x => yaz((x as string) || null)} options={a.secenekler!.map(s => ({ value: s, label: s }))} />{ipucu}</>;
        case 'tarih': return <><DatePicker label={a.ad} required={a.zorunlu} value={metin} onChange={x => yaz(x || null)} />{ipucu}</>;
        case 'evetHayir': return <div className="sm:pt-7"><Switch label={a.ad} checked={deger === true} onChange={yaz} /></div>;
        case 'uzun': return <FormTextarea label={a.ad} required={a.zorunlu} rows={2} maxLength={a.enFazla} helperText={a.ipucu} value={metin} onChange={e => yaz(e.target.value)} />;
        case 'para': return <MoneyInput label={a.ad} required={a.zorunlu} currency={a.kod === 'tutarTl' || satir.paraBirimi === 'TRY' ? '₺' : ''} helperText={a.ipucu} value={typeof deger === 'number' ? deger : ''} onChange={e => yaz(e.target.value === '' ? null : Number(e.target.value))} />;
        default: return <FormInput label={a.ad} required={a.zorunlu} maxLength={a.enFazla} inputMode={a.tur === 'tckn' || a.tur === 'vkn' ? 'numeric' : undefined} helperText={a.ipucu} value={metin} onChange={e => yaz(e.target.value)} />;
    }
}

/** Değer ve kopyalama düğmesi; MASAK.Online’a elle girişte kullanılır. */
function Deger({ ad, deger, genis = false }: { ad: string; deger: string; genis?: boolean }) {
    const { showToast } = useToast();
    const [kopyalandi, setKopyalandi] = useState(false);
    const kopyala = async () => {
        if (!(await panoyaKopyala(deger))) return showToast('Kopyalanamadı. Metni seçip kopyalayın.', 'error');
        setKopyalandi(true);
        setTimeout(() => setKopyalandi(false), 1500);
    };
    return (
        <div className={`group flex items-start gap-2 ${genis ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
            <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-500">{ad}</p>
                <p className="whitespace-pre-line break-words text-sm font-medium text-slate-800">{deger || '-'}</p>
            </div>
            {deger && (
                <Button size="sm" variant="ghost" onClick={kopyala} aria-label={`${ad} kopyala`} className="shrink-0">{kopyalandi ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} />}</Button>
            )}
        </div>
    );
}
