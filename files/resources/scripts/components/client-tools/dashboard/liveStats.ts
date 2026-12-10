import { useEffect, useSyncExternalStore } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { serverResourceUsageQueryOptions, type ClientStatsAttributes } from '@/api/account/servers/queries';
import http from '@/api/http';
import { oneOf, readStored, writeStored } from '../storage';

/**
 * Live usage for the server list. One request covers every server on the page (the panel answers
 * from a short cache), and each server keeps a short history per metric for its trend line.
 */
export type TrendMetric = 'cpu' | 'memory' | 'network';
export const TREND_METRICS: readonly TrendMetric[] = ['cpu', 'memory', 'network'];
export const HISTORY_POINTS = 30;
const POLL_MS = 10_000;

export interface LiveReading {
    readonly state: string;
    readonly cpu: number;
    readonly memory: number;
    /** Bytes per second received (download) and sent (upload), from the last two distinct readings. */
    readonly rxRate: number;
    readonly txRate: number;
}

export interface LiveServer {
    readonly reading: LiveReading;
    /** `network` holds the download rate; the upload rate is in `upload`. */
    readonly history: Readonly<Record<TrendMetric | 'upload', readonly number[]>>;
}

type ResourcePayload = ClientStatsAttributes;

const servers = new Map<string, LiveServer>();
const counters = new Map<string, { rx: number; tx: number; at: number }>();
const listeners = new Set<() => void>();
/** What the list reads: a copy of `servers`, replaced after every poll. */
let snapshot: ReadonlyMap<string, LiveServer> = new Map();
let wanted: string[] = [];
let inFlight = false;
let client: QueryClient | null = null;
/** Servers whose usage the batch keeps current, so their cards do not poll one by one. */
const batched = new Set<string>();

export const isBatched = (uuid: string): boolean => batched.has(uuid);

const emptyHistory = (): LiveServer['history'] => ({ cpu: [], memory: [], network: [], upload: [] });
const push = (list: readonly number[], value: number) => [...list, value].slice(-HISTORY_POINTS);

/** Bytes per second since the last distinct reading, or the previous rates when nothing moved. */
function rates(uuid: string, rx: number, tx: number, now: number, previous: LiveReading | undefined) {
    const before = counters.get(uuid);
    const kept = { rxRate: previous?.rxRate ?? 0, txRate: previous?.txRate ?? 0 };

    if (!before) {
        counters.set(uuid, { rx, tx, at: now });

        return kept;
    }

    if (rx === before.rx && tx === before.tx) {
        return kept;
    }

    const seconds = Math.max(1, (now - before.at) / 1000);

    counters.set(uuid, { rx, tx, at: now });

    // The counters start again from zero when the server restarts.
    return {
        rxRate: rx >= before.rx ? (rx - before.rx) / seconds : 0,
        txRate: tx >= before.tx ? (tx - before.tx) / seconds : 0,
    };
}

function record(uuid: string, payload: ResourcePayload, now: number) {
    const { resources } = payload;
    const previous = servers.get(uuid);
    const { rxRate, txRate } = rates(
        uuid,
        resources.network_rx_bytes,
        resources.network_tx_bytes,
        now,
        previous?.reading
    );
    const off = payload.current_state === 'offline' || payload.is_suspended;
    const history = previous?.history ?? emptyHistory();
    const reading: LiveReading = {
        state: payload.current_state,
        cpu: off ? 0 : resources.cpu_absolute,
        memory: off ? 0 : resources.memory_bytes,
        rxRate: off ? 0 : rxRate,
        txRate: off ? 0 : txRate,
    };

    servers.set(uuid, {
        reading,
        history: {
            cpu: push(history.cpu, reading.cpu),
            memory: push(history.memory, reading.memory),
            network: push(history.network, reading.rxRate),
            upload: push(history.upload, reading.txRate),
        },
    });
}

function poll() {
    if (inFlight || wanted.length === 0 || document.hidden) {
        return;
    }

    inFlight = true;
    http.get<{ data: Record<string, ResourcePayload> }>('/api/client/resources', { params: { uuids: wanted } })
        .then(({ data }) => {
            const now = Date.now();

            for (const [uuid, payload] of Object.entries(data.data ?? {})) {
                record(uuid, payload, now);
                // The same cache entry the cards read, so they show the batch's reading.
                client?.setQueryData(serverResourceUsageQueryOptions(uuid).queryKey, {
                    object: 'stats',
                    attributes: payload,
                });
            }

            snapshot = new Map(servers);

            for (const listener of listeners) {
                listener();
            }
        })
        .catch((error: Error) => console.error(error))
        .finally(() => {
            inFlight = false;
        });
}

/**
 * Called by the list: keeps the given servers up to date while it is mounted, with one request
 * for all of them that also fills each server's resource usage query.
 */
export function useLivePolling(uuids: readonly string[]): void {
    const key = uuids.join(',');
    const queryClient = useQueryClient();

    // Marked while rendering, so the cards rendered below already leave the polling to the batch.
    for (const uuid of uuids) {
        batched.add(uuid);
    }

    useEffect(() => {
        wanted = key ? key.split(',') : [];
        for (const uuid of wanted) {
            batched.add(uuid);
        }

        client = queryClient;
        poll();
        const timer = setInterval(poll, POLL_MS);
        const onVisible = () => {
            if (!document.hidden) {
                poll();
            }
        };

        document.addEventListener('visibilitychange', onVisible);

        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
            for (const uuid of wanted) {
                batched.delete(uuid);
            }

            wanted = [];
        };
    }, [key, queryClient]);
}

const subscribe = (listener: () => void) => {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
};

/** Each polled server's latest reading and history; a server has none until its first reading arrives. */
export const useLiveServers = (): ReadonlyMap<string, LiveServer> => useSyncExternalStore(subscribe, () => snapshot);

const metricKey = (uuid: string) => `panel:trend-metric:${uuid}`;

export const readTrendMetric = (uuid: string): TrendMetric =>
    readStored<TrendMetric>(metricKey(uuid), 'cpu', oneOf(TREND_METRICS));

export const saveTrendMetric = (uuid: string, metric: TrendMetric): void => writeStored(metricKey(uuid), metric);
