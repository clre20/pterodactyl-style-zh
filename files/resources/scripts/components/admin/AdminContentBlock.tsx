import type { PageContentBlockProps } from '@/components/elements/PageContentBlock';
import PageContentBlock from '@/components/elements/PageContentBlock';
import PageHeading from '@/components/elements/PageHeading';
import AdminBreadcrumbs from '@/components/admin/AdminBreadcrumbs';

interface Props extends PageContentBlockProps {
    heading: string;
    description?: string;
}

const AdminContentBlock = ({ heading, description, children, ...props }: Props) => (
    <PageContentBlock {...props}>
        <PageHeading title={heading} description={description} actions={<AdminBreadcrumbs current={heading} />} />
        {children}
    </PageContentBlock>
);

export default AdminContentBlock;
