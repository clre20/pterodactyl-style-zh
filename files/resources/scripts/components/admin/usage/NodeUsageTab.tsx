import SubjectUsage from '@/components/admin/usage/SubjectUsage';
import { useNodeDetail } from '@/components/admin/nodes/useNodeDetail';

export default function NodeUsageTab() {
    const { node } = useNodeDetail();

    return <SubjectUsage subject='nodes' id={node.attributes.id} />;
}
