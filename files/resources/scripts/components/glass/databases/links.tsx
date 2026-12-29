import type { ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { TableProperties } from 'lucide-react';
import { RowActionButton } from '@/components/elements/table/RowActions';
import { __ } from '@/i18n';
import { usePermissions } from '@/plugins/usePermissions';
import { useServerRouteId } from '@/router/params';

/** Back to the server's list of databases. */
export function DatabasesBackLink({ children }: { children: ReactNode }) {
    const id = useServerRouteId() ?? '';

    return (
        <Link
            to='/server/$id/databases'
            params={{ id }}
            className='inline-flex h-10 items-center gap-1.5 rounded-md border border-border bg-card/60 px-3 text-sm text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground sm:h-9'
        >
            {children}
        </Link>
    );
}

/** A database row's action that opens its contents; only for those who may see its password. */
export function DatabaseBrowseAction({ databaseId, name }: { databaseId: string; name: string }) {
    const id = useServerRouteId() ?? '';
    const navigate = useNavigate();
    const [canSee, canBrowse] = usePermissions(['database.view_password', 'tools.database-browse']);
    const allowed = canSee && canBrowse;

    if (!allowed) {
        return null;
    }

    return (
        <RowActionButton
            icon={TableProperties}
            label={__('Browse contents')}
            aria-label={__('Browse the contents of {{name}}', { name })}
            onClick={() => void navigate({ to: '/server/$id/databases/$databaseId', params: { id, databaseId } })}
        />
    );
}
