import { useState } from 'react';
import { httpErrorToHuman } from '@/api/http';
import { useAdminSubjectUsage, type UsageRangeInput, type UsageSubject } from '@/api/admin/usage/queries';
import type { UsageChartSubject } from '@/components/admin/usage/export/usageChartSpec';
import UsageRangePicker from '@/components/admin/usage/UsageRangePicker';
import { UsageChartGrid, UsageRangeNote, UsageSummary, hasTemperature } from '@/components/admin/usage/UsageCharts';
import Spinner from '@/components/elements/Spinner';
import { ServerError } from '@/components/elements/ScreenBlock';
import { __ } from '@/i18n';

/** Whose usage a tab's chart download shows; the name falls back to the id until the report names it. */
const chartSubject = (subject: Props['subject'], id: number, named: UsageSubject | undefined): UsageChartSubject => ({
    kind: subject === 'nodes' ? 'node' : 'server',
    id,
    name: named?.name ?? `#${id}`,
    deleted: named?.deleted,
});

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

        // Containers have no temperature; a node shows it once its host agent reported one.
        const temperature = subject === 'nodes' && hasTemperature(data.totals, data.series);

        return (
            <>
                <UsageSummary
                    totals={data.totals}
                    onlineLabel={subject === 'servers' ? __('Running time') : __('Reachable time')}
                    temperature={temperature}
                />
                <UsageChartGrid
                    series={data.series}
                    range={data.range}
                    temperature={temperature}
                    totals={data.totals}
                    subject={chartSubject(subject, id, data.node ?? data.server)}
                />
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
