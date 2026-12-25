'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';
import EksiklikFormPenceresi from '@/components/kontrol/EksiklikFormPenceresi';
import TestFormPenceresi from '@/components/kontrol/TestFormPenceresi';
import KanitEkleModal from '@/components/shared/kanit/KanitEkleModal';
import KanitListesi from '@/components/shared/kanit/KanitListesi';
import { useToast } from '@/components/Toast';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import StatusBadge from '@/components/ui/StatusBadge';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { EKSIKLIK_ADI, SONUC_ADI, TEST_ADI, TEST_TURU_ADI, type TestDetayi, type TestIslemi } from '@/lib/kontrol';

const BASARILI: Record<TestIslemi, string> = {
    DUZENLE: 'Test güncellendi.', SIL: 'Test silindi.', ONAYA_GONDER: 'Test onaya gönderildi.', GERI_AL: 'Test onaydan geri alındı.', IADE_ET: 'Test, yapan kişiye iade edildi.', ONAYLA: 'Test onaylandı.',
    EKSIKLIK_AC: 'Eksiklik açıldı.', YENIDEN_AC: 'Test yeniden açıldı.',
};

/** Kontrol testinin bilgileri, kanıtları ve onay adımları */
export default function TestPenceresi({ id, onClose, onDegisti }: { id: string; onClose: () => void; onDegisti: () => void }) {
    const router = useRouter();
    const { showToast } = useToast();
    const [t, setT] = useState<TestDetayi | null>(null);
    const silindi = useRef(false);
    const [kanitEkleniyor, setKanitEkleniyor] = useState(false);
    const yukle = useCallback(async () => {
        try {
            setT(await kontrolApi.test(id));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kontrol testi okunamadı.'), 'error');
            onClose();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const ad = t ? `${t.control.code} ${t.control.title}` : '';
    const sapma = t?.sampleSize ? `${t.sampleSize} örnekten ${t.deviationCount} tanesinde sapma görüldü.` : '';
    return (
        <>
            <Modal
                isOpen onClose={onClose} title="Kontrol Testi" altBaslik={ad} size="xl"
                footer={t && (
                    <AkisIslemleri<TestIslemi, TestDetayi>
                        kayit={ad} surum={JSON.stringify([t.id, t.status, t.islemler])} oku={async () => t}
                        uygula={(islem, not) => kontrolApi.testIslemi(id, islem, not).then(() => { silindi.current = islem === 'SIL'; })}
                        basarili={BASARILI} silmeAciklamasi="" onDegisti={() => { onDegisti(); if (silindi.current) onClose(); else yukle(); }}
                        onceki={() => <Button variant="secondary" onClick={onClose}>Kapat</Button>}
                        aciklama={islem => (islem === 'IADE_ET' ? `Test ${t.tester.displayName} tarafından düzeltilmek üzere geri gönderilir.` : islem === 'YENIDEN_AC' ? 'Testin onayı kalkar, kontrolün son sonucu ve sonraki test tarihi önceki onaylı teste göre yenilenir.' : null)}
                        pencere={({ secilen, bekliyor, kapat, calistir }) => (secilen.pencere === 'EKSIKLIK' ? (
                            <EksiklikFormPenceresi
                                altBaslik={ad} controlId={t.controlId} bekliyor={bekliyor} onClose={kapat}
                                ilk={{ description: [t.description, sapma].filter(Boolean).join('\n\n') }}
                                onKaydet={e => calistir('EKSIKLIK_AC', async () => { const { id: yeni } = await kontrolApi.eksiklikAc({ controlId: t.controlId, testId: t.id }, e); router.push(`/control/deficiencies/${yeni}`); })}
                            />
                        ) : (
                            <TestFormPenceresi altBaslik={ad} ilk={t} bekliyor={bekliyor} onClose={kapat} onKaydet={y => calistir('DUZENLE', () => kontrolApi.testGuncelle(id, y))} />
                        ))}
                    />
                )}
            >
                {!t ? <LoadingState message="Test yükleniyor..." /> : (
                    <div className="space-y-6">
                        {t.status === 'IADE' && t.returnReason && <Alert variant="warning" title={`${t.reviewer?.displayName ?? 'Onaylayan'} testi iade etti.`} description={t.returnReason} />}
                        <DetailMetaGrid columns={3} items={[
                            { label: 'Durum', value: <StatusBadge value={TEST_ADI[t.status]} /> },
                            { label: 'Sonuç', value: t.result ? <StatusBadge value={SONUC_ADI[t.result]} /> : 'Henüz belirlenmedi' },
                            { label: 'Birim', value: t.control.department },
                            { label: 'Test Türü', value: TEST_TURU_ADI[t.testType] },
                            { label: 'Yöntem', value: t.testMethod },
                            { label: 'Test Tarihi', value: formatDate(t.testDate) },
                            { label: 'Test Edilen Dönem', value: `${formatDate(t.donemBas)} - ${formatDate(t.donemSon)}` },
                            ...(t.testType === 'ISLEYIS' ? [
                                { label: 'İncelenen Örnek', value: t.sampleSize === null ? '-' : t.populationSize ? `${t.sampleSize.toLocaleString('tr-TR')} (dönemde ${t.populationSize.toLocaleString('tr-TR')} işlem)` : t.sampleSize.toLocaleString('tr-TR') },
                                { label: 'Sapma', value: t.sampleSize === null ? '-' : t.deviationCount.toLocaleString('tr-TR') },
                            ] : []),
                            { label: 'Testi Yapan', value: kimNeZaman(t.tester.displayName, t.submittedAt) },
                            ...(t.status === 'ONAYLANDI' ? [{ label: 'Onaylayan', value: kimNeZaman(t.reviewer?.displayName, t.reviewedAt) }] : []),
                        ]} />
                        <MetinBolumu baslik="Yapılan Çalışma">{t.description}</MetinBolumu>
                        <section className="space-y-2">
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-sm font-bold text-slate-800">Kanıtlar</p>
                                {t.kanitEklenebilir && <Button size="sm" variant="secondary" leftIcon={<Upload size={14} />} onClick={() => setKanitEkleniyor(true)}>Kanıt Ekle</Button>}
                            </div>
                            <KanitListesi kanitlar={t.evidences} bosMetin="Henüz kanıt eklenmedi. Test, en az bir kanıtla onaya gönderilir." onDegisti={yukle} kararYetkisi="CONTROL:TEST_APPROVE" kararVerilebilir={t.status === 'ONAYDA'} silinebilir={t.kanitEklenebilir} />
                        </section>
                        {t.deficiencies.length > 0 && (
                            <section className="space-y-2">
                                <p className="text-sm font-bold text-slate-800">Açılan Eksiklikler</p>
                                {t.deficiencies.map(d => <div key={d.id} className="flex flex-wrap items-center gap-3"><KayitBaglantisi href={`/control/deficiencies/${d.id}`} kod={d.code} ad={d.title} className="text-sm" /><StatusBadge size="sm" value={EKSIKLIK_ADI[d.status]} /></div>)}
                            </section>
                        )}
                    </div>
                )}
            </Modal>
            {kanitEkleniyor && t && <KanitEkleModal altBaslik={ad} onClose={() => setKanitEkleniyor(false)} onEklendi={yukle} yukle={(dosya, bilgi) => kontrolApi.testKaniti(id, dosya, bilgi)} />}
        </>
    );
}
