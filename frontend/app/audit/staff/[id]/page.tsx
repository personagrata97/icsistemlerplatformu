'use client';

import { useParams } from 'next/navigation';
import PersonelSayfasi from '@/components/shared/PersonelSayfasi';

export default function PersonelDetayi() {
    return <PersonelSayfasi modul="audit" id={String(useParams().id)} />;
}
