import AdminContentBlock from '@/components/admin/AdminContentBlock';
import { View } from '@/views/View';
import { __ } from '@/i18n';

export default function ActivityContainer() {
    return (
        <AdminContentBlock
            title={__('Admin · Activity')}
            heading={__('Activity')}
            description={__(
                'Actions taken through the admin panel, newest first. Server and account activity stays on those screens.'
            )}
        >
            <View name='activity.log' scope='admin' />
        </AdminContentBlock>
    );
}
