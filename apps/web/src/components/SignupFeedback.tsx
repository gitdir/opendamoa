import type { ReactNode } from 'react';

export type SignupFeedbackStatus = 'success' | 'error' | 'neutral';

export function SignupFeedback({ status, children, className = '' }: { status: SignupFeedbackStatus; children: ReactNode; className?: string }) {
  return <p className={`signup-feedback is-${status} ${className}`} role={status === 'error' ? 'alert' : 'status'}>{children}</p>;
}
