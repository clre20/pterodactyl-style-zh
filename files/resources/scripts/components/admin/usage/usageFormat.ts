/** The value formats of the usage page, shared by its charts, tables and chart downloads. */
import { bytesToString } from '@/lib/formatters';
import { __ } from '@/i18n';

export const formatPercent = (value: number): string => `${Number(value.toFixed(1))}%`;

export const formatTemperature = (value: number): string => `${Number(value.toFixed(1))}°C`;

export const formatBytes = (value: number): string => bytesToString(value, 1);

const AXIS_BYTE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];

/** A short byte size for an axis tick, such as "1.0 GiB" or "334 MiB": at most three digits and one decimal. */
export const formatBytesAxis = (value: number): string => {
    if (!(value >= 1)) {
        return '0 B';
    }

    let unit = 0;
    let scaled = value;

    // Moving up at 1000 keeps "1001.4 MiB" from turning into a four-digit label.
    while (scaled >= 1000 && unit < AXIS_BYTE_UNITS.length - 1) {
        scaled /= 1024;
        unit++;
    }

    // A no-break space: the chart wraps tick labels at spaces.
    return `${scaled < 10 && unit > 0 ? scaled.toFixed(1) : Math.round(scaled)} ${AXIS_BYTE_UNITS[unit]}`;
};

export const formatHours = (value: number): string => __('{{hours}} h', { hours: value.toLocaleString() });
