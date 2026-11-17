import { redirect } from 'next/navigation';

export default function RegisterBusinessPage() {
  redirect('/mypage?tab=business&action=create');
}
