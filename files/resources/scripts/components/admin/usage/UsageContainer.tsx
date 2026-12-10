import { useState } from 'react';
import { Download, Server, Network as NodeIcon } from 'lucide-react';
import { httpErrorToHuman } from '@/api/http';
import {
    downloadUsageCsv,
    useAdminUsageOverview,
    useAdminUsageRanking,
    type UsageRangeInput,
    type UsageRankingType,
    type UsageSortKey,
} from '@/api/admin/usage/queries';
import AdminContentBlock from '@/components/admin/AdminContentBlock';
import UsageRangePicker from '@/components/admin/usage/UsageRangePicker';
import UsageRankingTable from '@/components/admin/usage/UsageRankingTable';
import {
    USAGE_TILE_GRID,
    UsageChartGrid,
    UsageRangeNote,
    UsageSummary,
    formatHours,
} from '@/components/admin/usage/UsageCharts';
import Button from '@/components/elements/Button';
import Card from '@/components/elements/Card';
import Icon from '@/components/elements/Icon';
import Stat from '@/components/elements/Stat';
import Spinner from '@/components/elements/Spinner';
import { ServerError } from '@/components/elements/ScreenBlock';
import { notifyHttpError } from '@/plugins/notifications';
import { __ } from '@/i18n';

const RANKING_LIMIT = 100;

export default function UsageContainer() {
    const [range, setRange] = useState<UsageRangeInput>({ range: 'today' });
    const [type, setType] = useState<UsageRankingType>('servers');
    const [sort, setSort] = useState<{ key: UsageSortKey; desc: boolean }>({ key: 'cpu_avg', desc: true });
    const [exporting, setExporting] = useState(false);

    const overview = useAdminUsageOverview(range);
    const rankingInput = { ...range, type, sort: sort.key, desc: sort.desc, limit: RANKING_LIMIT };
    const ranking = useAdminUsageRanking(rankingInput);

    const exportCsv = async () => {
        setExporting(true);

        try {
            await downloadUsageCsv(rankingInput);
        } catch (error) {
            notifyHttpError(error, __('Unable to export usage statistics'));
        } finally {
            setExporting(false);
        }
    };

    const content = () => {
        if (overview.error && !overview.data) {
            return <ServerError message={httpErrorToHuman(overview.error)} onRetry={() => overview.refetch()} />;
        }

        if (!overview.data) {
            return <Spinner size='large' centered />;
        }

        const { counts, totals, series, range: info } = overview.data;

        return (
            <>
                <div data-motion='stagger' className={USAGE_TILE_GRID}>
                    <Stat icon={Server} label={__('Servers with usage')} value={counts.servers.toLocaleString()} />
                    <Stat icon={NodeIcon} label={__('Nodes reporting')} value={counts.nodes.toLocaleString()} />
                    <Stat icon={Server} label={__('Server running time')} value={formatHours(counts.server_hours)} />
                </div>
                <UsageSummary totals={totals} onlineLabel={__('Node reachable time')} />
                <UsageChartGrid series={series} range={info} />
                <UsageRangeNote range={info} />
            </>
        );
    };

    const rankingBody = () => {
        if (ranking.error && !ranking.data) {
            return <ServerError message={httpErrorToHuman(ranking.error)} onRetry={() => ranking.refetch()} />;
        }

        if (!ranking.data) {
            return <Spinner size='large' centered />;
        }

        return (
            <div>
                <UsageRankingTable
                    type={ranking.data.type}
                    rows={ranking.data.data}
                    sort={sort.key}
                    desc={sort.desc}
                    onSortChange={(key, desc) => setSort({ key, desc })}
                    isFetching={ranking.isFetching}
                />
                {ranking.data.data.length >= RANKING_LIMIT && (
                    <p className='mt-3 text-xs text-muted-foreground'>
                        {__('Showing the top {{count}}. Export CSV for the full list.', {
                            count: RANKING_LIMIT,
                        })}
                    </p>
                )}
            </div>
        );
    };

    return (
        <AdminContentBlock
            title={__('Admin · Usage Statistics')}
            heading={__('Usage Statistics')}
            description={__('Resource usage of every server and node, sampled once a minute.')}
        >
            <UsageRangePicker value={range} onChange={setRange} className='mb-4' />
            {content()}
            <Card
                className='mt-6'
                title={__('Ranking')}
                actions={
                    <div className='flex flex-wrap items-center gap-2'>
                        <div role='group' aria-label={__('Rank by')} className='flex gap-1'>
                            {(['servers', 'nodes'] as const).map((value) => (
                                <Button
                                    key={value}
                                    size='xsmall'
                                    color={type === value ? 'primary' : 'grey'}
                                    isSecondary={type !== value}
                                    aria-pressed={type === value}
                                    onClick={() => setType(value)}
                                >
                                    {value === 'servers' ? __('Servers') : __('Nodes')}
                                </Button>
                            ))}
                        </div>
                        <Button size='xsmall' isSecondary isLoading={exporting} onClick={exportCsv}>
                            <Icon icon={Download} className='mr-1 h-3.5 w-3.5' />
                            {__('Export CSV')}
                        </Button>
                    </div>
                }
            >
                {rankingBody()}
            </Card>
        </AdminContentBlock>
    );
}
