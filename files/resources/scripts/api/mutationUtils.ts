import type { Query, QueryClient, QueryFilters } from '@tanstack/react-query';
import { hasGeneratedOperationId } from '@/api/queryKeyGuards';
import { __ } from '@/i18n';

export type ResourceMutationAction = 'create' | 'update' | 'delete';

/** The resource nouns the panel passes to `resourceMutationMessages`, translated. */
const resourceNoun = (resource: string): string => {
    switch (resource) {
        case 'application API key':
            return __('application API key');
        case 'database host':
            return __('database host');
        case 'egg':
            return __('egg');
        case 'variable':
            return __('variable');
        case 'location':
            return __('location');
        case 'mount':
            return __('mount');
        case 'node':
            return __('node');
        case 'server':
            return __('server');
        case 'database':
            return __('database');
        case 'tag':
            return __('tag');
        case 'user':
            return __('user');
        default:
            return resource;
    }
};

const sentenceCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const resourceMutationCopy = (action: ResourceMutationAction, resource: string, name?: string) => {
    const values = { resource, name };
    const titleValues = { resource: sentenceCase(resource) };

    switch (action) {
        case 'create':
            return {
                errorTitle: __('Unable to create {{resource}}', values),
                title: __('{{resource}} created', titleValues),
                description: name
                    ? __('{{name}} has been created.', values)
                    : __('The {{resource}} has been created.', values),
            };
        case 'update':
            return {
                errorTitle: __('Unable to update {{resource}}', values),
                title: __('{{resource}} updated', titleValues),
                description: name
                    ? __('{{name}} has been updated.', values)
                    : __('The {{resource}} has been updated.', values),
            };
        case 'delete':
            return {
                errorTitle: __('Unable to delete {{resource}}', values),
                title: __('{{resource}} deleted', titleValues),
                description: name
                    ? __('{{name}} has been deleted.', values)
                    : __('The {{resource}} has been deleted.', values),
            };
    }
};

export const invalidateGeneratedOperations = (
    queryClient: QueryClient,
    operationIds: readonly string[]
): Promise<void> => {
    if (operationIds.length === 0) {
        return Promise.resolve();
    }

    return queryClient.invalidateQueries({
        predicate: ({ queryKey }) => operationIds.some((operationId) => hasGeneratedOperationId(queryKey, operationId)),
    });
};

export const removeQueriesWhenUnobserved = (queryClient: QueryClient, filters: QueryFilters): void => {
    const cache = queryClient.getQueryCache();
    const observed = new Set<Query>();

    for (const query of cache.findAll(filters)) {
        if (query.getObserversCount() === 0) {
            cache.remove(query);
        } else {
            observed.add(query);
        }
    }

    if (observed.size === 0) {
        return;
    }

    const unsubscribe = cache.subscribe((event) => {
        if (!observed.has(event.query)) {
            return;
        }

        if (event.type === 'observerRemoved' && event.query.getObserversCount() === 0) {
            cache.remove(event.query);
        } else if (event.type === 'removed') {
            observed.delete(event.query);
            if (observed.size === 0) {
                unsubscribe();
            }
        }
    });
};

export const resourceMutationMessages = (resource: string, action: ResourceMutationAction, name?: string) => {
    const { errorTitle, title, description } = resourceMutationCopy(action, resourceNoun(resource), name);

    return { errorTitle, success: { title, description } };
};
