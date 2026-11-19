import { Suspense } from 'react';
import ResetForm from './reset-form';
import type { Metadata } from 'next';

export const metadata: Metadata = { robots: { index:false, follow:false } };

export default function ResetPage() { return <><meta name="referrer" content="no-referrer" /><Suspense><ResetForm /></Suspense></>; }
