'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addBankDetails } from '../../services/api';
import { apiError } from '../../utils/apiError';
import { useSellerProfile } from '../../components/onboarding/useSellerProfile';
import OnboardingShell, { Field, FormError, Note, inputClass } from '../../components/onboarding/OnboardingShell';
import { Spinner } from '../../components/ui/Loader';

const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export default function BankDetailsPage() {
  const router = useRouter();
  const { profile, error: loadError, reload } = useSellerProfile('/onboarding/bank-details');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [bank, setBank] = useState({ state: 'idle', name: '', branch: '' }); // idle | looking | found | unknown
  const asked = useRef('');

  useEffect(() => {
    if (!profile || form) return;
    const saved = (profile.bank_details || []).find((b) => b.is_primary) || (profile.bank_details || [])[0];
    const limits = profile.delivery_area_limits || {};
    setForm({
      holder: saved?.account_holder_name || profile.personal?.name || '',
      account: saved?.account_number || '',
      again: saved?.account_number || '',
      ifsc: saved?.ifsc_code || '',
      radius: Math.round(profile.delivery_area?.radius_km || limits.default_km || 20),
    });
  }, [profile, form]);

  // The bank and branch behind the IFSC code, so the seller can see it is the right one.
  const ifsc = form?.ifsc || '';
  useEffect(() => {
    if (!IFSC.test(ifsc)) { asked.current = ''; setBank({ state: 'idle', name: '', branch: '' }); return; }
    if (asked.current === ifsc) return;
    asked.current = ifsc;
    setBank({ state: 'looking', name: '', branch: '' });
    fetch(`https://ifsc.razorpay.com/${ifsc}`)
      .then(async (res) => {
        if (asked.current !== ifsc) return;
        if (res.status === 404) { setBank({ state: 'unknown', name: '', branch: '' }); return; }
        const d = res.ok ? await res.json() : null;
        setBank(d ? { state: 'found', name: d.BANK || '', branch: [d.BRANCH, d.CITY].filter(Boolean).join(', ') } : { state: 'idle', name: '', branch: '' });
      })
      .catch(() => { if (asked.current === ifsc) setBank({ state: 'idle', name: '', branch: '' }); });
  }, [ifsc]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const limits = { min: profile?.delivery_area_limits?.min_km || 20, max: profile?.delivery_area_limits?.max_km || 50 };

  const save = async () => {
    const e = {};
    if (form.holder.trim().length < 2) e.holder = 'Add the account holder’s name.';
    if (!/^\d{9,18}$/.test(form.account)) e.account = 'The account number has 9 to 18 digits.';
    if (form.account !== form.again) e.again = 'The two account numbers are different.';
    if (!IFSC.test(form.ifsc)) e.ifsc = 'An IFSC code has 11 characters, like HDFC0001234.';
    else if (bank.state === 'unknown') e.ifsc = 'No bank branch has this IFSC code. Copy it from your passbook or cheque.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await addBankDetails({ account_holder_name: form.holder.trim(), account_number: form.account, ifsc_code: form.ifsc, bank_name: bank.name, radius_km: form.radius });
      router.push('/onboarding/thank-you');
    } catch (err) {
      setErrors({ form: apiError(err, 'Could not save the bank details. Try again.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingShell
      step="bank"
      title="Bank account and delivery"
      loading={!form}
      error={loadError}
      onRetry={reload}
      aside={(
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-gray-800">Your sales money</h2>
          <Note title="An account in your name">Use an account in your own name or your business’s name. An account in someone else’s name has to be checked by our team first.</Note>
          <Note title="When you are paid">After the order is delivered and the return time is over. Every payout shows the orders, the fees and the GST on them in Payments.</Note>
          <Note title="Same-day delivery">Buyers inside your radius get their order the same day from a local driver. Buyers farther away can still order.</Note>
        </div>
      )}
    >
      {form && (
        <div className="space-y-4">
          <FormError>{errors.form}</FormError>
          <Field id="holder" label="Account holder’s name *" error={errors.holder}>
            <input id="holder" type="text" value={form.holder} onChange={(e) => set({ holder: e.target.value })} maxLength={100} autoComplete="off" className={inputClass(errors.holder)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="account" label="Account number *" error={errors.account}>
              <input id="account" type="text" inputMode="numeric" value={form.account} onChange={(e) => set({ account: e.target.value.replace(/\D/g, '').slice(0, 18) })} autoComplete="off" className={inputClass(errors.account)} />
            </Field>
            <Field id="again" label="Account number again *" error={errors.again}>
              <input id="again" type="text" inputMode="numeric" value={form.again} onChange={(e) => set({ again: e.target.value.replace(/\D/g, '').slice(0, 18) })} autoComplete="off" className={inputClass(errors.again)} />
            </Field>
          </div>
          <Field
            id="ifsc"
            label="IFSC code *"
            error={errors.ifsc}
            hint={bank.state === 'looking' ? 'Looking up the bank…'
              : bank.state === 'found' ? `${bank.name}${bank.branch ? `, ${bank.branch}` : ''}`
                : bank.state === 'unknown' ? 'No bank branch has this code. Check it.'
                  : 'On your passbook or cheque'}
          >
            <input id="ifsc" type="text" value={form.ifsc} onChange={(e) => set({ ifsc: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11) })} autoComplete="off" spellCheck={false} className={`${inputClass(errors.ifsc)} font-mono tracking-wide`} />
          </Field>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div className="flex items-baseline justify-between">
              <label htmlFor="radius" className="text-sm font-medium text-gray-800">Same-day delivery radius</label>
              <span className="text-base font-semibold text-primary">{form.radius} km</span>
            </div>
            <input id="radius" type="range" min={limits.min} max={limits.max} step={1} value={form.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="mt-2 w-full accent-primary" />
            <p className="mt-1 text-xs text-gray-500">Buyers within this distance of your shop get same-day delivery. You can change it later in Profile.</p>
          </div>

          <div className="flex justify-between pt-2">
            <Link href="/onboarding/business-details" className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Back</Link>
            <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-primary !px-5 !py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-60">
              {saving && <Spinner size={14} className="text-white" />}
              {saving ? 'Saving…' : 'Finish'}
            </button>
          </div>
        </div>
      )}
    </OnboardingShell>
  );
}
