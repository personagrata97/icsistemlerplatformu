'use client';

import React, { useEffect, useState } from 'react';
import { Component } from 'lucide-react';
import { useToast } from '@/components/Toast';
import DataTable from '@/components/ui/DataTable';
import ProgressBar from '@/components/ui/ProgressBar';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { Bilesen } from '@/lib/kontrol';

/** Yürürlükteki kontrollerin iç kontrol bileşenlerine göre dağılımı ve son test sonuçları */
export default function Bilesenler() {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<Bilesen[] | null>(null);
    useEffect(() => { kontrolApi.bilesenler().then(setVeri).catch(e => { setVeri([]); showToast(getUserErrorMessage(e, 'Bileşenler okunamadı.'), 'error'); }); }, [showToast]);
    return (
        <DataTable<Bilesen>
            data={veri ?? []} loading={!veri} rowKey="ad"
            columns={[
                { key: 'ad', header: 'İç Kontrol Bileşeni', grow: true, align: 'left' },
                { key: 'kontrol', header: 'Kontrol', width: '110px' },
                { key: 'etkin', header: 'Etkin', width: '200px', render: b => (b.kontrol - b.testEdilmeyen ? <ProgressBar value={Math.round((b.etkin / (b.kontrol - b.testEdilmeyen)) * 100)} anlam="success" /> : '-') },
                { key: 'kismen', header: 'Kısmen Etkin', width: '130px' },
                { key: 'etkinDegil', header: 'Etkin Değil', width: '120px' },
                { key: 'testEdilmeyen', header: 'Test Edilmeyen', width: '140px' },
                { key: 'geciken', header: 'Testi Geciken', width: '130px' },
            ]}
            emptyIcon={Component} emptyTitle="Bileşenler okunamadı"
        />
    );
}
