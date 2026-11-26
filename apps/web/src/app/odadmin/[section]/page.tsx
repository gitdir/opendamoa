import { notFound, redirect } from 'next/navigation';
import { AdminApp } from '../AdminApp';

const sections = ['businesses', 'applications', 'partner-applications', 'paid-applications', 'categories', 'boards', 'users', 'inquiries', 'toss-pos', 'portfolios', 'portfolio-styles', 'settings', 'landing-customers'];

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === 'stats' || section === 'statistics') redirect('/odadmin');
  if (!sections.includes(section)) notFound();
  return <AdminApp section={section} />;
}
