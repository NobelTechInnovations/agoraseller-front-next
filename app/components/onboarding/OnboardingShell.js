'use client';

import OnboardingSteps from '../OnboardingSteps';
import Logo from '../brand/Logo';
import { PageLoader } from '../ui/Loader';

/** The sign-up page frame: logo, steps and the form on the left, notes on the right. */
export default function OnboardingShell({ step, title, loading = false, error = '', onRetry, aside, children }) {
  return (
    <div className="flex min-h-screen bg-white">
      <div className="w-full p-6 md:w-3/5 md:p-12">
        <div className="mx-auto max-w-2xl">
          <div className="mb-6">
            <h1 className="sr-only">Sell on Oykloom</h1>
            <Logo className="h-9 w-auto" label="Seller" />
          </div>
          <OnboardingSteps currentStep={step} />
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-gray-800">{title}</h2>
            {error ? (
              <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
                {error} {onRetry && <button type="button" onClick={onRetry} className="!p-0 font-medium underline">Try again</button>}
              </div>
            ) : loading ? <PageLoader label="Loading your details…" /> : children}
          </div>
        </div>
      </div>
      <aside className="hidden bg-primary-light md:block md:w-2/5">
        <div className="flex h-full flex-col items-center justify-center p-8">
          <div className="max-w-md">{aside}</div>
        </div>
      </aside>
    </div>
  );
}

export function FormError({ children }) {
  return children ? <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{children}</div> : null;
}

/** A labelled field with its hint and error underneath. */
export function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-red-600" role="alert">{error}</p> : hint ? <p className="mt-1 text-xs text-gray-500">{hint}</p> : null}
    </div>
  );
}

export const inputClass = (error) => `w-full rounded-lg border ${error ? 'border-red-500' : 'border-gray-300'} px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 disabled:bg-gray-100 disabled:text-gray-600`;

export function Note({ title, children }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm">
      <h3 className="mb-1 text-sm font-medium text-gray-800">{title}</h3>
      <div className="text-xs leading-relaxed text-gray-600">{children}</div>
    </div>
  );
}
