import BirimSayfasi from '@/components/portal/BirimSayfasi';

export default function BirimimizSayfasi({ params }: { params: { yol?: string[] } }) {
    return <BirimSayfasi yol={params.yol} />;
}
