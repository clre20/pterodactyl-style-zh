import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { setCurrentUserQueryData } from '@/api/account/queries';
import {
    clientDisableTwoFactorAuthenticationMutation,
    clientEnableTwoFactorAuthenticationMutation,
    clientGetTwoFactorSetupOptions,
} from '@/api/generated/@tanstack/react-query.gen';
import { notifyHttpError } from '@/plugins/notifications';
import { __ } from '@/i18n';

export const useAccountTwoFactorToken = (enabled = true) => useQuery({ ...clientGetTwoFactorSetupOptions(), enabled });

export const useEnableAccountTwoFactor = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...clientEnableTwoFactorAuthenticationMutation(),
        onSuccess: () => {
            setCurrentUserQueryData(queryClient, { useTotp: true });
            toast.success(__('Two-step verification enabled'));
        },
        onError: (error) => notifyHttpError(error, __('Unable to enable two-step verification')),
    });
};

export const useDisableAccountTwoFactor = () => {
    const queryClient = useQueryClient();

    return useMutation({
        ...clientDisableTwoFactorAuthenticationMutation(),
        onSuccess: () => {
            setCurrentUserQueryData(queryClient, { useTotp: false });
            toast.success(__('Two-step verification disabled'));
        },
        onError: (error) => notifyHttpError(error, __('Unable to disable two-step verification')),
    });
};
