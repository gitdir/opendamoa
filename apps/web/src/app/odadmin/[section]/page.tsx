import { notFound } from 'next/navigation';
import { AdminApp } from '../AdminApp';

const sections = ['businesses', 'applications', 'partner-applications', 'categories', 'users', 'inquiries', 'portfolios', 'statistics', 'settings'];

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sections.includes(section)) notFound();
  return <AdminApp section={section} />;
}
