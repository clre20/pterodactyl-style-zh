/** @vitest-environment jsdom */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdminHostStats } from '@/api/admin/nodes/queries';
import { CoreStrip, formatUptime, isHostStale, isOutdatedVersion, temperatureLevel } from './hostStats';
import NodeHostCard from './NodeHostCard';

interface HostStatsResult {
    data: AdminHostStats | null | undefined;
    error: unknown;
    isLoading: boolean;
}

/** What the mocked system information and version queries return. */
interface MockQuery<T> {
    data: T | undefined;
}

const mocks = vi.hoisted(() => {
    const result: HostStatsResult = { data: undefined, error: null, isLoading: false };
    const system: MockQuery<{ version: string }> = { data: { version: '1.11.13' } };
    const version: MockQuery<{ daemon: string }> = { data: { daemon: '1.11.13' } };

    return { result, system, version };
});

vi.mock('@/api/admin/nodes/queries', () => ({
    useAdminNodeHostStats: () => mocks.result,
    useAdminNodeSystemInformation: () => mocks.system,
}));
vi.mock('@/api/admin/version/queries', () => ({ useAdminVersion: () => mocks.version }));

const reading = (overrides: Partial<AdminHostStats> = {}): AdminHostStats => ({
    cpu: { model: 'AMD Ryzen 9 7950X 16-Core Processor', average: 23.4, cores: [12.5, 40.1, 3, 95] },
    memory: { used_bytes: 3 * 1024 ** 3, total_bytes: 8 * 1024 ** 3 },
    disk: { used_bytes: 50 * 1024 ** 3, total_bytes: 200 * 1024 ** 3 },
    temperature: 54,
    load: [0.42, 0.51, 0.6],
    uptime: 90_061,
    received_at: new Date().toISOString(),
    ...overrides,
});

afterEach(cleanup);

describe('host stats helpers', () => {
    it('grades temperatures', () => {
        expect(temperatureLevel(59.9)).toBe('normal');
        expect(temperatureLevel(60)).toBe('warning');
        expect(temperatureLevel(80)).toBe('warning');
        expect(temperatureLevel(80.1)).toBe('danger');
    });

    it('compares only x.y.z versions', () => {
        expect(isOutdatedVersion('1.11.13', '1.12.0')).toBe(true);
        expect(isOutdatedVersion('v1.11.13', '1.11.13')).toBe(false);
        expect(isOutdatedVersion('1.12.0', '1.11.13')).toBe(false);
        expect(isOutdatedVersion('develop', '1.12.0')).toBe(false);
        expect(isOutdatedVersion('1.11.13', null)).toBe(false);
    });

    it('formats uptime and spots stale readings', () => {
        expect(formatUptime(90_061)).toContain('1');
        expect(isHostStale({ received_at: new Date(Date.now() - 61_000).toISOString() })).toBe(true);
        expect(isHostStale({ received_at: new Date().toISOString() })).toBe(false);
    });

    it('wraps many cores into rows that keep the strip short', () => {
        const { container } = render(<CoreStrip cores={Array.from({ length: 256 }, (_, index) => index % 100)} />);
        const strip = screen.getByRole('img');

        expect(strip.children).toHaveLength(4);
        expect(strip.getAttribute('aria-label')).toContain('256');
        expect(container.querySelectorAll('[data-part="core-strip"] > div > span')).toHaveLength(256);
    });
});

describe('NodeHostCard', () => {
    it('explains how to install the agent without a reading', () => {
        mocks.result = { data: null, error: null, isLoading: false };
        render(<NodeHostCard nodeId={1} />);

        expect(screen.getByText('sudo bash pterodactyl-style-zh/node/install.sh')).toBeTruthy();
        expect(document.querySelector('[data-ui="admin-node-host"]')?.getAttribute('data-state')).toBe('missing');
        expect(screen.getByText('Not reporting')).toBeTruthy();
    });

    it('lists every core with its usage', () => {
        mocks.result = { data: reading(), error: null, isLoading: false };
        render(<NodeHostCard nodeId={1} />);

        const cores = screen.getByRole('list');

        expect(cores.querySelectorAll('li')).toHaveLength(4);
        expect(cores.textContent).toContain('95%');
        expect(document.querySelector('[data-part="temperature"]')?.getAttribute('data-level')).toBe('normal');
        expect(document.querySelector('[data-ui="admin-node-host"]')?.getAttribute('data-state')).toBe('live');
        expect(screen.getByText('Host Status')).toBeTruthy();
        expect(screen.queryByText('Live')).toBeNull();
        expect(screen.queryByText('Stale')).toBeNull();
    });

    it('shows the CPU model and the host uptime next to the average', () => {
        mocks.result = { data: reading(), error: null, isLoading: false };
        render(<NodeHostCard nodeId={1} />);

        const model = document.querySelector('[data-part="cpu-model"]');

        expect(model?.textContent).toBe('AMD Ryzen 9 7950X 16-Core Processor');
        expect(model?.getAttribute('title')).toBe('AMD Ryzen 9 7950X 16-Core Processor');
        expect(model?.className).toContain('truncate');
        expect(document.querySelector('[data-part="host-uptime"]')?.textContent).toBe(
            `Host uptime ${formatUptime(90_061)}`
        );
        expect(screen.queryByText('Uptime')).toBeNull();
    });

    it('shows the Wings version, flagged when a newer release is out', () => {
        mocks.result = { data: reading(), error: null, isLoading: false };
        mocks.version = { data: { daemon: '1.11.13' } };
        render(<NodeHostCard nodeId={1} />);

        let line = document.querySelector('[data-part="daemon-version"]');

        expect(line?.textContent).toBe('Daemon Version Wings 1.11.13');
        expect(line?.querySelector('[data-outdated]')).toBeNull();

        cleanup();
        mocks.version = { data: { daemon: '1.12.0' } };
        render(<NodeHostCard nodeId={1} />);

        line = document.querySelector('[data-part="daemon-version"]');
        const value = line?.querySelector('[data-outdated]');

        expect(value?.className).toContain('text-warning');
        expect(value?.getAttribute('title')).toBe('Update available: 1.12.0');

        cleanup();
        mocks.system = { data: undefined };
        render(<NodeHostCard nodeId={1} />);

        expect(document.querySelector('[data-part="daemon-version"]')).toBeNull();
        mocks.system = { data: { version: '1.11.13' } };
        mocks.version = { data: { daemon: '1.11.13' } };
    });

    it('leaves the model out when an older agent does not send it', () => {
        const { model: _model, ...cpu } = reading().cpu;

        mocks.result = { data: reading({ cpu }), error: null, isLoading: false };
        render(<NodeHostCard nodeId={1} />);

        expect(document.querySelector('[data-part="cpu-model"]')).toBeNull();
        expect(document.querySelector('[data-part="host-uptime"]')).toBeTruthy();

        cleanup();
        mocks.result = { data: reading({ cpu: { ...cpu, model: null } }), error: null, isLoading: false };
        render(<NodeHostCard nodeId={1} />);

        expect(document.querySelector('[data-part="cpu-model"]')).toBeNull();
    });

    it('collapses a large host and marks an old reading stale', () => {
        mocks.result = {
            data: reading({
                cpu: { average: 50, cores: Array.from({ length: 64 }, () => 50) },
                temperature: 85,
                received_at: new Date(Date.now() - 120_000).toISOString(),
            }),
            error: null,
            isLoading: false,
        };
        render(<NodeHostCard nodeId={1} />);

        expect(screen.getByRole('list').querySelectorAll('li')).toHaveLength(16);
        expect(document.querySelector('[data-part="temperature"]')?.getAttribute('data-level')).toBe('danger');
        expect(document.querySelector('[data-ui="admin-node-host"]')?.getAttribute('data-state')).toBe('stale');
        expect(screen.getByText('Stale')).toBeTruthy();
    });
});
