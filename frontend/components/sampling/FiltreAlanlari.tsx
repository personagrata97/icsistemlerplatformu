import { ArrowDownAZ, Filter, Trash2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import FormInput from '@/components/ui/FormInput';
import Tooltip from '@/components/ui/Tooltip';
import type { EvrenSutunu, SecimKurali } from '@/lib/orneklem-api';

export type FormKurali = SecimKurali & { id: number };
const listeden = (k: SecimKurali, sutun?: EvrenSutunu) => ['=', '!='].includes(k.operator ?? '') && Boolean(sutun?.degerler?.length);

export const eksikFiltre = (kurallar: FormKurali[], sutunlar: EvrenSutunu[]) => kurallar.find(k => k.type === 'filter' && (
    k.operator === 'between' ? !k.enAz?.trim() && !k.enCok?.trim() : listeden(k, sutunlar.find(s => s.ad === k.column)) ? !k.degerler?.length : !k.value?.trim()));

/** Örneklemin seçileceği kayıtları daraltan filtreler ve sıralama */
export default function FiltreAlanlari({ kurallar, sutunlar, onChange }: { kurallar: FormKurali[]; sutunlar: EvrenSutunu[]; onChange: (k: FormKurali[]) => void }) {
    const secenekler = sutunlar.map(s => ({ value: s.ad, label: s.ad }));
    const ekle = (type: 'filter' | 'sort') => onChange([...kurallar, { id: Math.max(0, ...kurallar.map(k => k.id)) + 1, type, column: sutunlar[0]?.ad ?? '', ...(type === 'filter' ? { operator: '=' } : { direction: 'desc' as const }) }]);
    const degistir = (id: number, yeni: Partial<SecimKurali>) => onChange(kurallar.map(k => (k.id === id ? { ...k, ...yeni } : k)));

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600">Yalnız belirli kayıtlar arasından seçmek istiyorsanız filtre ekleyin.</p>
                <div className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => ekle('filter')}>Filtre Ekle</Button>
                    <Button variant="secondary" size="sm" onClick={() => ekle('sort')} disabled={kurallar.some(k => k.type === 'sort') && 'Sıralama eklediniz. Yukarıdaki satırdan değiştirebilirsiniz.'}>Sıralama Ekle</Button>
                </div>
            </div>
            {!kurallar.length && <EmptyState icon={Filter} title="Filtre yok" description="Örneklem bütün kayıtlar arasından seçilir." />}
            {kurallar.map(k => {
                const sutun = sutunlar.find(s => s.ad === k.column), tarih = sutun?.tur === 'tarih';
                const Simge = k.type === 'filter' ? Filter : ArrowDownAZ;
                return (
                    <div key={k.id} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 md:flex-row md:items-center">
                        <Simge size={18} className="hidden shrink-0 text-slate-400 md:block" />
                        <div className="md:w-1/3">
                            <CustomSelect ariaLabel="Sütun" value={k.column} options={secenekler} isSearchable onChange={v => degistir(k.id, { column: v as string, value: '', degerler: [], enAz: '', enCok: '', ...(k.type === 'filter' && { operator: '=' }) })} />
                        </div>
                        {k.type === 'sort' ? (
                            <div className="flex-1">
                                <CustomSelect ariaLabel="Sıralama yönü" value={k.direction ?? 'desc'} onChange={v => degistir(k.id, { direction: v as 'asc' | 'desc' })} options={[{ value: 'desc', label: tarih ? 'Yeniden eskiye' : 'Büyükten küçüğe' }, { value: 'asc', label: tarih ? 'Eskiden yeniye' : 'Küçükten büyüğe' }]} />
                            </div>
                        ) : (
                            <>
                                <div className="md:w-1/4">
                                    <CustomSelect
                                        ariaLabel="Koşul" value={k.operator ?? '='} onChange={v => degistir(k.id, { operator: v as string })}
                                        options={[
                                            { value: '=', label: 'Eşittir' }, { value: '!=', label: 'Eşit değildir' },
                                            ...(sutun?.tur === 'metin' ? [{ value: 'contains', label: 'İçerir' }] : [
                                                { value: '>', label: tarih ? 'Sonra' : 'Büyüktür' }, { value: '<', label: tarih ? 'Önce' : 'Küçüktür' }, { value: 'between', label: 'Arasında' },
                                            ]),
                                        ]}
                                    />
                                </div>
                                <div className="min-w-0 flex-1">
                                    {k.operator === 'between' ? (
                                        <div className="flex items-center gap-2">
                                            <FormInput aria-label="En az" placeholder={tarih ? 'GG.AA.YYYY' : 'En az'} value={k.enAz ?? ''} onChange={e => degistir(k.id, { enAz: e.target.value })} />
                                            <FormInput aria-label="En çok" placeholder={tarih ? 'GG.AA.YYYY' : 'En çok'} value={k.enCok ?? ''} onChange={e => degistir(k.id, { enCok: e.target.value })} />
                                        </div>
                                    ) : listeden(k, sutun) ? (
                                        <CustomSelect isMulti isSearchable ariaLabel="Değerler" placeholder="Değer seçin" value={k.degerler ?? []} onChange={v => degistir(k.id, { degerler: v as unknown as string[] })} options={(sutun?.degerler ?? []).map(d => ({ value: d, label: d }))} />
                                    ) : (
                                        <FormInput aria-label="Değer" placeholder={tarih ? 'GG.AA.YYYY' : 'Değer'} value={k.value ?? ''} onChange={e => degistir(k.id, { value: e.target.value })} />
                                    )}
                                </div>
                            </>
                        )}
                        <Tooltip content="Kaldır">
                            <Button type="button" variant="ghost" size="sm" aria-label="Kaldır" onClick={() => onChange(kurallar.filter(x => x.id !== k.id))}><Trash2 size={16} /></Button>
                        </Tooltip>
                    </div>
                );
            })}
        </div>
    );
}
