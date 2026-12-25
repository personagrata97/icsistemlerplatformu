import React from 'react';
import { Check } from 'lucide-react';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import type { KatalogYetkisi, RolYetkisi } from '@/lib/erisim-api';

const KAPSAM = [{ value: 'ALL', label: 'Bütün kayıtlar' }, { value: 'DEPARTMENT', label: 'Kendi biriminin kayıtları' }, { value: 'OWN', label: 'Görevli olduğu kayıtlar' }];

/** Rolün yetkileri, modüllerine göre. `onChange` verilmezse yalnızca rolde olanlar listelenir. */
export default function YetkiSecimi({ katalog, secili, onChange }: { katalog: KatalogYetkisi[]; secili: RolYetkisi[]; onChange?: (yetkiler: RolYetkisi[]) => void }) {
    const kapsam = new Map(secili.map(y => [y.permissionId, y.scope]));
    const moduller = [...new Map(katalog.map(y => [y.modul, y.modulAdi]))].map(([modul, ad]) => ({ ad, yetkiler: katalog.filter(y => y.modul === modul && (onChange || kapsam.has(y.id))) })).filter(m => m.yetkiler.length);
    const degistir = (l: KatalogYetkisi[], ver: boolean) => {
        const ids = l.map(y => y.id);
        onChange?.([...secili.filter(y => !ids.includes(y.permissionId)), ...(ver ? l.map(y => ({ permissionId: y.id, scope: kapsam.get(y.id) ?? 'ALL' })) : [])]);
    };
    if (!moduller.length) return <p className="text-sm text-slate-500">Bu rolün yetkisi yok.</p>;
    return (
        <div className="space-y-4">
            {moduller.map(m => {
                const sayi = m.yetkiler.filter(y => kapsam.has(y.id)).length;
                return (
                    <section key={m.ad} className="overflow-hidden rounded-xl border border-slate-200">
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3">
                            {onChange ? <Checkbox checked={sayi === m.yetkiler.length} indeterminate={sayi > 0 && sayi < m.yetkiler.length} onChange={v => degistir(m.yetkiler, v)} label={<span className="font-bold text-slate-800">{m.ad}</span>} /> : <p className="text-sm font-bold text-slate-800">{m.ad}</p>}
                            <span className="text-xs tabular-nums text-slate-500">{onChange ? `${sayi} / ${m.yetkiler.length}` : `${sayi} yetki`}</span>
                        </div>
                        <div className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                            {m.yetkiler.map(y => (
                                <div key={y.id} className="space-y-2">
                                    {onChange
                                        ? <Checkbox checked={kapsam.has(y.id)} onChange={v => degistir([y], v)} label={y.ad} />
                                        : <p className="flex items-start gap-2 text-sm text-slate-700"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />{y.ad}{y.kapsamli && ` (${KAPSAM.find(k => k.value === kapsam.get(y.id))?.label.toLocaleLowerCase('tr-TR')})`}</p>}
                                    {onChange && y.kapsamli && kapsam.has(y.id) && (
                                        <div className="pl-7"><CustomSelect size="sm" ariaLabel={`${y.ad}: kapsam`} value={kapsam.get(y.id)!} options={KAPSAM} onChange={v => onChange(secili.map(s => (s.permissionId === y.id ? { ...s, scope: String(v) } : s)))} /></div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </section>
                );
            })}
        </div>
    );
}
