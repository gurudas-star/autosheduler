import Link from 'next/link';
import { AuthForm } from '@/components/AuthForm';

export default function SignupPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <AuthForm mode="signup" />
      <p className="mt-4 text-sm text-ink/60">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-tide">
          Log in
        </Link>
      </p>
    </main>
  );
}
