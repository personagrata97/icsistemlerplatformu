import BirimSayfasi from '@/components/portal/BirimSayfasi';

export default function BirimEkrani({ params }: { params: { yol?: string[] } }) {
    return <BirimSayfasi yol={params.yol} />;
}
