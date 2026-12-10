import { useState } from 'react';
import { httpErrorToHuman } from '@/api/http';
import { useAdminSubjectUsage, type UsageRangeInput } from '@/api/admin/usage/queries';
import UsageRangePicker from '@/components/admin/usage/UsageRangePicker';
import { UsageChartGrid, UsageRangeNote, UsageSummary } from '@/components/admin/usage/UsageCharts';
import Spinner from '@/components/elements/Spinner';
import { ServerError } from '@/components/elements/ScreenBlock';
import { __ } from '@/i18n';

interface Props {
    subject: 'nodes' | 'servers';
    id: number;
}

/** The usage tab of a node or server: the same summary and charts as the usage page, for one subject. */
export default function SubjectUsage({ subject, id }: Props) {
    const [range, setRange] = useState<UsageRangeInput>({ range: 'today' });
    const { data, error, refetch } = useAdminSubjectUsage(subject, id, range);

    const content = () => {
        if (error && !data) {
            return <ServerError message={httpErrorToHuman(error)} onRetry={() => refetch()} />;
        }

        if (!data) {
            return <Spinner size='large' centered />;
        }

        return (
            <>
                <UsageSummary
                    totals={data.totals}
                    onlineLabel={subject === 'servers' ? __('Running time') : __('Reachable time')}
                />
                <UsageChartGrid series={data.series} range={data.range} />
                <UsageRangeNote range={data.range} />
            </>
        );
    };

    return (
        <div>
            <UsageRangePicker value={range} onChange={setRange} className='mb-4' />
            {content()}
        </div>
    );
}
