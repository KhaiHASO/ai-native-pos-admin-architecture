import type { Metadata } from 'next';
import './globals.css';
import { AIAdminProvider } from '@/components/layout/AIAdminProvider';
import { AppShell } from '@/components/layout/AppShell';

export const metadata: Metadata = {
  title: 'POSMart AI-Native Admin Demo | DeepSeek Platform',
  description: 'Dự án học tập toàn bộ 12 module và 7 phương thức tương tác AI-Native Admin trên bài toán bán máy POS.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <AIAdminProvider>
          <AppShell>{children}</AppShell>
        </AIAdminProvider>
      </body>
    </html>
  );
}
