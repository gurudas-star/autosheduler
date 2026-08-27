import Link from 'next/link';
import { AuthForm } from '@/components/AuthForm';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <AuthForm mode="login" />
      <p className="mt-4 text-sm text-ink/60">
        No account?{' '}
        <Link href="/signup" className="font-medium text-tide">
          Sign up
        </Link>
      </p>
    </main>
  );
}
