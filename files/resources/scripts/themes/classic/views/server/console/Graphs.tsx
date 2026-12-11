import { CloudDownload, CloudUpload, Cpu, MemoryStick, Wifi } from 'lucide-react';
import { __, AreaChart, bytesToString, ChartCard, cn, Tooltip, Watermark, type ChartSeries } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';

const CYAN = 'var(--chart-1)';
const YELLOW = 'var(--chart-2)';

// The same colours as the gauges above: CPU primary, memory accent.
const CPU_SERIES: ChartSeries[] = [{ dataKey: 'value', color: 'var(--primary)' }];
const MEMORY_SERIES: ChartSeries[] = [{ dataKey: 'value', color: 'var(--accent)' }];
const NETWORK_SERIES: ChartSeries[] = [
    { dataKey: 'tx', color: CYAN },
    { dataKey: 'rx', color: YELLOW },
];

export default function Graphs({ model, className }: ViewProps<'server.graphs'>) {
    const { live, windowMs } = model;

    return (
        <div data-motion='stagger' className={cn('grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-4', className)}>
            <ChartCard title={__('CPU Load')}>
                <Watermark icon={Cpu} tone='primary' faint />
                <AreaChart
                    data={model.cpu.points}
                    series={CPU_SERIES}
                    label={__('CPU Load')}
                    live={live}
                    windowMs={windowMs}
                    suggestedMax={model.cpu.limit}
                    tickFormatter={(value) => `${value.toFixed(2)}%`}
                />
            </ChartCard>
            <ChartCard title={__('Memory')}>
                <Watermark icon={MemoryStick} tone='accent' faint />
                <AreaChart
                    data={model.memory.points}
                    series={MEMORY_SERIES}
                    label={__('Memory')}
                    live={live}
                    windowMs={windowMs}
                    suggestedMax={model.memory.limit}
                    tickFormatter={(value) => `${value}MiB`}
                />
            </ChartCard>
            <ChartCard
                title={__('Network')}
                legend={
                    <>
                        <Tooltip arrow content={__('Inbound')}>
                            <CloudDownload className='mr-2 w-4 h-4 text-chart-2' />
                        </Tooltip>
                        <Tooltip arrow content={__('Outbound')}>
                            <CloudUpload className='w-4 h-4 text-chart-1' />
                        </Tooltip>
                    </>
                }
            >
                <Watermark icon={Wifi} tone='warning' faint />
                <AreaChart
                    data={model.network.points}
                    series={NETWORK_SERIES}
                    label={__('Network')}
                    live={live}
                    windowMs={windowMs}
                    tickFormatter={bytesToString}
                />
            </ChartCard>
        </div>
    );
}
