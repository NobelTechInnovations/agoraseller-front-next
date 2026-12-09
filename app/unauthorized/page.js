import Link from 'next/link';
import Logo from '../components/brand/Logo';

export const metadata = { title: 'No access | Oykloom' };

/**
 * Where the login middleware sends someone whose account can't open a page
 * , and next-auth's error page.
 */
export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-primary-faint px-4 text-center">
      <Logo className="h-10 w-auto" />
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">You don’t have access to this page</h1>
        <p className="mt-2 max-w-md text-sm text-gray-600">
          It needs a different account, or your login has expired. Sign in again with the right account.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/store-manage" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark">
          Seller dashboard
        </Link>
        <Link href="/seller/login" className="rounded-md border border-primary px-4 py-2 text-sm font-medium text-primary hover:bg-primary-light">
          Seller login
        </Link>
      </div>
    </main>
  );
}
