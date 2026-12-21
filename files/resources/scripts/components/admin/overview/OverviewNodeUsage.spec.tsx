/** @vitest-environment jsdom */

import type { ReactNode } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdminHostStats, AdminOverview, AdminOverviewNode } from '@/api/admin/overview/queries';
import { formatUptime } from '@/components/admin/nodes/hostStats';
import OverviewNodeUsage from './OverviewNodeUsage';

/** What the mocked version query returns. */
interface MockVersion {
    data: { daemon: string } | undefined;
}

const mocks = vi.hoisted(() => {
    const version: MockVersion = { data: { daemon: '1.11.13' } };

    return { version };
});

vi.mock('@/api/admin/version/queries', () => ({ useAdminVersion: () => mocks.version }));
vi.mock('@tanstack/react-router', () => ({
    Link: ({ children, className }: { children: ReactNode; className?: string }) => (
        <a className={className}>{children}</a>
    ),
}));

const host = (cpu: Partial<AdminHostStats['cpu']> = {}): AdminHostStats => ({
    cpu: { model: 'AMD Ryzen 9 7950X 16-Core Processor', average: 23.4, cores: [12.5, 40.1], ...cpu },
    memory: { used_bytes: 3 * 1024 ** 3, total_bytes: 8 * 1024 ** 3 },
    disk: { used_bytes: 50 * 1024 ** 3, total_bytes: 200 * 1024 ** 3 },
    temperature: 54,
    load: [0.42, 0.51, 0.6],
    uptime: 522_000,
    received_at: new Date().toISOString(),
});

const node = (overrides: Partial<AdminOverviewNode> = {}): AdminOverviewNode => ({
    id: 1,
    name: 'Node 1',
    maintenance: false,
    online: true,
    servers: 2,
    running: 1,
    limits: { memory: 8192, memory_overallocate: 0, disk: 204_800, disk_overallocate: 0 },
    allocated: { memory: 2048, disk: 10_240, cpu: 200, unlimited_cpu: 0 },
    usage: { cpu: 12, memory_bytes: 1024 ** 3, disk_bytes: 5 * 1024 ** 3 },
    daemon_version: '1.11.13',
    host: host(),
    ...overrides,
});

const overview = (nodes: AdminOverviewNode[]): AdminOverview => ({
    counts: { servers: 2, suspended_servers: 0, nodes: nodes.length, locations: 1, users: 1, admins: 1, eggs: 1 },
    nodes,
    generated_at: '',
});

afterEach(cleanup);

const identity = () => document.querySelector('[data-part="node-identity"]');
const uptime = `Up ${formatUptime(522_000)}`;

describe('OverviewNodeUsage', () => {
    it('puts the CPU model, host uptime and Wings version on one truncating line', () => {
        render(<OverviewNodeUsage overview={overview([node()])} />);

        const line = identity();
        const text = `AMD Ryzen 9 7950X 16-Core Processor · ${uptime} · Wings 1.11.13`;

        expect(line?.textContent).toBe(text);
        expect(line?.getAttribute('title')).toBe(text);
        expect(line?.querySelector('[data-part="cpu-model"]')?.className).toContain('truncate');
        expect(line?.querySelector('[data-part="daemon-version"]')?.hasAttribute('data-outdated')).toBe(false);
    });

    it('flags a Wings version older than the latest release', () => {
        mocks.version = { data: { daemon: '1.12.0' } };
        render(<OverviewNodeUsage overview={overview([node()])} />);
        mocks.version = { data: { daemon: '1.11.13' } };

        const version = identity()?.querySelector('[data-part="daemon-version"]');

        expect(version?.className).toContain('text-warning');
        expect(version?.getAttribute('title')).toBe('Update available: 1.12.0');
    });

    it('leaves out what is unknown', () => {
        render(
            <OverviewNodeUsage overview={overview([node({ host: host({ model: null }), daemon_version: null })])} />
        );

        expect(identity()?.textContent).toBe(uptime);
        expect(document.querySelector('[data-part="cpu-model"]')).toBeNull();

        cleanup();
        render(<OverviewNodeUsage overview={overview([node({ host: null })])} />);

        expect(identity()?.textContent).toBe('Wings 1.11.13');

        cleanup();
        render(<OverviewNodeUsage overview={overview([node({ host: null, daemon_version: null })])} />);

        expect(identity()).toBeNull();
    });
});
