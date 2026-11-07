import { notFound, redirect } from 'next/navigation';

const legacySections = ['businesses', 'categories', 'members', 'users', 'inquiries', 'portfolios', 'statistics', 'settings'];

export default async function LegacyAdminSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!legacySections.includes(section)) notFound();
  redirect(`/odadmin/${section === 'members' ? 'users' : section}`);
}
