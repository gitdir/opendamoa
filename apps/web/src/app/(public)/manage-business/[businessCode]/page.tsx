import { BusinessProfileForm } from '../../../../components/BusinessProfileForm';

export default async function ManageBusinessPage({ params }: { params: Promise<{ businessCode: string }> }) {
  const { businessCode } = await params;
  return <BusinessProfileForm businessCode={businessCode} />;
}
