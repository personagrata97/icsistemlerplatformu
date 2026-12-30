'use client';

import { useState } from 'react';
import { Download, Eye, FileCheck2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import BelgeGoruntule, { goruntulenebilir } from '@/components/shared/BelgeGoruntule';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import { FileUpload } from '@/components/ui/FileUpload';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';
import { dosyaBoyutu, kimNeZaman } from '@/lib/format-utils';
import { KAGIT_DOSYALARI, ekTuruAdi, kagitApi, type Kagit, type KagitIslemi } from '@/lib/kagit-api';
import { eksikler, yazin } from '@/lib/kapali';

const BASARILI: Record<KagitIslemi, string> = {
    YENI_SURUM: 'Yeni sürüm yüklendi.', DUZENLEMEYE_AL: 'Çalışma kâğıdı düzenlemenize ayrıldı.', DUZENLEMEYI_BIRAK: 'Düzenleme bırakıldı.', GOZDEN_GECIR: 'Çalışma kâğıdı gözden geçirildi.',
    ONAYLA: 'Çalışma kâğıdı onaylandı.', REVIZYON_ISTE: 'Revizyon istendi.', YENIDEN_AC: 'Çalışma kâğıdı yeniden açıldı.', SIL: 'Dosya silindi.',
};

function SurumPenceresi({ kagit, bekliyor, onClose, onYukle }: { kagit: Kagit; bekliyor: boolean; onClose: () => void; onYukle: (dosya: File, not: string) => void }) {
    const [dosya, setDosya] = useState<File | null>(null);
    const [not, setNot] = useState('');
    return (
        <Modal isOpen onClose={onClose} title="Yeni Sürüm Yükle" altBaslik={kagit.baslik} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Yükle" loading={bekliyor} disabled={eksikler(!dosya && 'Dosya seçin.', yazin(not, 'Neyin değiştiğini'))} onSubmit={() => dosya && onYukle(dosya, not.trim())} />}>
            <div className="space-y-5">
                <FileUpload label="Dosya" required multiple={false} maxSizeMB={50} accept={KAGIT_DOSYALARI} onFileSelect={d => setDosya(d?.[0] ?? null)} />
                <FormTextarea label="Ne Değişti?" required rows={3} maxLength={1000} value={not} onChange={e => setNot(e.target.value)} />
            </div>
        </Modal>
    );
}

/** Çalışma kâğıdının ya da rapor ekinin bilgileri, notları, sürümleri ve onay adımları */
export default function KagitPenceresi({ kagit: k, onClose, onDegisti }: { kagit: Kagit; onClose: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [acik, setAcik] = useState(false);
    const dosya = async (is: () => Promise<unknown>) => { try { await is(); } catch (e) { showToast(getUserErrorMessage(e, 'Dosya açılamadı.'), 'error'); } };
    return (
        <Modal isOpen onClose={onClose} title={k.ekTuru ? 'Rapor Eki' : 'Çalışma Kâğıdı'} altBaslik={k.baslik} size="xl"
            footer={
                <AkisIslemleri<KagitIslemi, { islemler: Kagit['islemler'] }>
                    kayit={k.baslik} surum={JSON.stringify([k.id, k.surum, k.duzenleyen, k.islemler])} oku={async () => ({ islemler: k.islemler })}
                    uygula={(islem, not) => kagitApi.islem(k.id, islem, not)} basarili={BASARILI} onDegisti={onDegisti} silmeAciklamasi=""
                    onceki={() => <Button variant="secondary" onClick={onClose}>Kapat</Button>}
                    aciklama={islem => (islem === 'REVIZYON_ISTE' ? `Çalışma kâğıdı ${k.hazirlayan ?? 'hazırlayan kişi'} tarafından düzeltilmek üzere geri gönderilir.` : islem === 'YENIDEN_AC' ? 'Onay kalkar ve çalışma kâğıdı revizyona döner. Yeni sürüm yeniden gözden geçirilip onaylanır.' : null)}
                    pencere={({ bekliyor, kapat, calistir }) => <SurumPenceresi kagit={k} bekliyor={bekliyor} onClose={kapat} onYukle={(d, not) => calistir('YENI_SURUM', () => kagitApi.yeniSurum(k.id, d, not))} />}
                />
            }>
            {acik && <BelgeGoruntule ad={k.baslik} dosyaAdi={k.uzanti} oku={() => kagitApi.icerik(k.id)} indir={() => kagitApi.indir(k.id, k.baslik)} onKapat={() => setAcik(false)} />}
            <div className="space-y-6">
                {k.duzenleyen && <Alert variant="info" title={`${k.duzenleyen} bu çalışma kâğıdını düzenliyor.`} />}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-slate-600">{[k.tur, k.boyut !== null && dosyaBoyutu(k.boyut), `${k.surum}. sürüm`].filter(Boolean).join(' · ')}</p>
                    <div className="flex gap-2">
                        {goruntulenebilir(k.uzanti) && <Button variant="secondary" size="sm" leftIcon={<Eye size={14} />} onClick={() => setAcik(true)}>Görüntüle</Button>}
                        <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={() => dosya(() => kagitApi.indir(k.id, k.baslik))}>İndir</Button>
                        {!k.ekTuru && <Button variant="secondary" size="sm" yetki="AUDIT:EXPORT" leftIcon={<FileCheck2 size={14} />} onClick={() => dosya(() => belgeIndir.onaySayfasi(k.id))}>Onay Sayfası</Button>}
                    </div>
                </div>
                <DetailMetaGrid items={[
                    ...(k.ekTuru ? [{ label: 'Türü', value: ekTuruAdi(k.ekTuru) }] : [{ label: 'Durum', value: <StatusBadge value={k.durum ?? ''} /> }]),
                    { label: k.ekTuru ? 'Yükleyen' : 'Hazırlayan', value: kimNeZaman(k.hazirlayan, k.hazirlanma) },
                    ...(k.ekTuru ? [] : [{ label: 'Gözden Geçiren', value: kimNeZaman(k.gozdenGeciren, k.gozdenGecirme) }, { label: 'Onaylayan', value: kimNeZaman(k.onaylayan, k.onay) }]),
                    ...(k.orneklem ? [{ label: 'Seçilen Örneklem', value: k.orneklem }] : []),
                    ...(k.aciklama ? [{ label: 'Açıklama', value: k.aciklama, colSpan: 2 as const }] : []),
                ]} />
                {k.notlar.length > 0 && (
                    <section>
                        <p className="text-sm font-semibold text-slate-800 mb-2">Revizyon Notları</p>
                        <ul className="divide-y divide-slate-100">
                            {k.notlar.map(n => (
                                <li key={n.id} className="py-3 first:pt-0">
                                    <p className="text-sm text-slate-800 whitespace-pre-line">{n.metin}</p>
                                    <p className="text-xs text-slate-500 mt-1">{kimNeZaman(n.yazan, n.tarih)}</p>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                {k.surumler.length > 1 && (
                    <section>
                        <p className="text-sm font-semibold text-slate-800 mb-2">Sürümler</p>
                        <ul className="divide-y divide-slate-100">
                            {k.surumler.map(s => (
                                <li key={s.surum} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                                    <div className="min-w-0">
                                        <p className="text-sm text-slate-800">{s.surum}. sürüm{s.not && `: ${s.not}`}</p>
                                        <p className="text-xs text-slate-500 mt-1">{kimNeZaman(s.yukleyen, s.tarih)}</p>
                                    </div>
                                    <Button variant="ghost" size="sm" leftIcon={<Download size={14} />} onClick={() => dosya(() => kagitApi.indir(k.id, k.baslik, s.surum))}>İndir</Button>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>
        </Modal>
    );
}
