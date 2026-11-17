import { notFound } from 'next/navigation';
import { AdminApp } from '../AdminApp';

const sections = ['businesses', 'applications', 'partner-applications', 'paid-applications', 'categories', 'boards', 'users', 'inquiries', 'toss-pos', 'portfolios', 'portfolio-styles', 'stats', 'statistics', 'settings', 'landing-customers'];

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sections.includes(section)) notFound();
  return <AdminApp section={section} />;
}
