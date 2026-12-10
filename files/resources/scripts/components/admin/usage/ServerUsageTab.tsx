import SubjectUsage from '@/components/admin/usage/SubjectUsage';
import { useServerDetail } from '@/components/admin/servers/useServerDetail';

export default function ServerUsageTab() {
    const { server } = useServerDetail();

    return <SubjectUsage subject='servers' id={server.attributes.id} />;
}
