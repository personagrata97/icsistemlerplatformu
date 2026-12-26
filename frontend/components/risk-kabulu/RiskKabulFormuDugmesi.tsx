'use client';

import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';

export default function RiskKabulFormuDugmesi({ id, portal, size }: { id: string; portal: boolean; size?: 'sm' | 'md' }) {
    const { showToast } = useToast();
    const [iniyor, setIniyor] = useState(false);
    const indir = async () => {
        setIniyor(true);
        await belgeIndir.riskKabulu(id, portal).catch(e => showToast(getUserErrorMessage(e, 'Form indirilemedi.'), 'error'));
        setIniyor(false);
    };
    return <Button variant="secondary" size={size} leftIcon={<Download size={size === 'sm' ? 14 : 16} />} isLoading={iniyor} onClick={indir}>Risk Kabul Formu</Button>;
}
