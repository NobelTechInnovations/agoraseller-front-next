'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageLoader } from '../components/ui/Loader';
import { safeBackPath } from '../utils/sessionExpiry';
import { apiError } from '../utils/apiError';
import { registerSeller } from '../services/api';
import { STEP_LINKS, useSellerProfile } from '../components/onboarding/useSellerProfile';
import OnboardingShell, { Field, FormError, Note, inputClass } from '../components/onboarding/OnboardingShell';
import { Spinner } from '../components/ui/Loader';

export default function OnboardingPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <OnboardingContent />
    </Suspense>
  );
}

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, error: loadError, reload } = useSellerProfile('/onboarding');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Came from a connect page (e.g. Oyklane): go back there once sign-up is done.
    const next = safeBackPath(searchParams.get('next'));
    if (next) sessionStorage.setItem('afterOnboarding', next);
  }, [searchParams]);

  useEffect(() => {
    if (!profile || form) return;
    const review = profile.review || {};
    // Approved or closed accounts have nothing to fill in; someone who stopped halfway continues where they were.
    if (['approved', 'refused'].includes(review.state)) {
      router.replace(safeBackPath(searchParams.get('next')) || '/store-manage');
      return;
    }
    if (profile.personal?.name && profile.personal?.email && review.state === 'details' && review.next_step && review.next_step !== 'personal') {
      router.replace(STEP_LINKS[review.next_step] || '/store-manage');
      return;
    }
    setForm({ name: profile.personal?.name || '', email: profile.personal?.email || '', password: '' });
  }, [profile, form, router, searchParams]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const submit = async (e) => {
    e.preventDefault();
    const problems = {};
    if (form.name.trim().length < 2) problems.name = 'Add your full name, as on your bank account.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) problems.email = 'Enter a valid email address.';
    if (form.password.length < 8) problems.password = 'Use at least 8 characters.';
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setSaving(true);
    try {
      await registerSeller({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      router.push('/onboarding/business-details');
    } catch (err) {
      setErrors({ form: apiError(err, 'Could not save your details. Try again.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingShell
      step="personal"
      title="Your details"
      loading={!form}
      error={loadError}
      onRetry={reload}
      aside={(
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-gray-800">Selling on Oykloom</h2>
          <Note title="Clear fees">Commission, the platform fee and 18% GST on those fees are shown before you list a product and on every order. Delivery is paid by the buyer.</Note>
          <Note title="Money to your bank">Payouts go to your bank account after the order is delivered and the return time is over.</Note>
          <Note title="Quick approval">Your details are checked as soon as you send them. When everything matches, you can sell at once.</Note>
        </div>
      )}
    >
      {form && (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormError>{errors.form}</FormError>
          <Field id="name" label="Full name *" error={errors.name} hint="As on your bank account">
            <input id="name" type="text" value={form.name} onChange={(e) => set({ name: e.target.value })} autoComplete="name" maxLength={80} className={inputClass(errors.name)} />
          </Field>
          <Field id="email" label="Email address *" error={errors.email} hint="We write here when your account is approved">
            <input id="email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} autoComplete="email" maxLength={120} className={inputClass(errors.email)} />
          </Field>
          <Field id="phone" label="Mobile number" hint="Confirmed by the code you entered">
            <input id="phone" type="tel" value={profile?.personal?.phone || ''} disabled className={inputClass(false)} />
          </Field>
          <Field id="password" label="Password *" error={errors.password} hint="At least 8 characters. You can also sign in with a code to your phone.">
            <input id="password" type="password" value={form.password} onChange={(e) => set({ password: e.target.value })} autoComplete="new-password" className={inputClass(errors.password)} />
          </Field>
          <button type="submit" disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary !px-5 !py-2.5 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-60">
            {saving && <Spinner size={14} className="text-white" />}
            {saving ? 'Saving…' : 'Save and continue'}
          </button>
        </form>
      )}
    </OnboardingShell>
  );
}
