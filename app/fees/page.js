"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FaRupeeSign, FaCalculator, FaClock, FaTruck, FaBan, FaUndoAlt, FaWallet } from "react-icons/fa";
import Header from "../components/Header";
import axiosInstance from "../utils/axios";
import { usePayoutEstimates, PayoutBreakdown, inr, pct } from "../components/inventory/PayoutEstimate";

// Every number on this page comes from GET /v1/seller/fees/schedule, the
// same policy the payouts use (packages/events/src/policy.js).

function Card({ icon: IconC, title, children }) {
  return (
    <section className="bg-white shadow-xl rounded-lg mb-8 overflow-hidden border border-gray-200">
      <div className="p-6">
        <div className="flex items-center mb-4">
          <IconC className="text-primary text-2xl mr-3" aria-hidden="true" />
          <h2 className="text-xl font-bold text-gray-800">{title}</h2>
        </div>
        {children}
      </div>
    </section>
  );
}

function Rule({ label, children }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 py-3 border-b border-gray-100 last:border-0">
      <dt className="font-semibold text-gray-800">{label}</dt>
      <dd className="sm:col-span-2 text-gray-700">{children}</dd>
    </div>
  );
}

// Rounded like the server (penaltyFor): the charge, then GST on it.
const charge = (value, rate, gst) => {
  const amount = Math.round(value * rate * 100) / 100;
  return inr(amount + Math.round(amount * gst * 100) / 100);
};

export default function FeesPage() {
  const router = useRouter();
  const [schedule, setSchedule] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [price, setPrice] = useState("1000");
  const [weight, setWeight] = useState("600");
  const payout = usePayoutEstimates({ prices: [price], weightG: weight });

  useEffect(() => {
    let alive = true;
    axiosInstance.get("/v1/seller/fees/schedule")
      .then((r) => alive && setSchedule(r.data?.data || null))
      .catch(() => alive && setLoadError("The fee schedule could not be loaded. Refresh the page to try again."));
    return () => { alive = false; };
  }, []);

  const s = schedule;
  const d = s?.delivery;
  const sd = s?.same_day;
  const departments = Object.entries(s?.commission_by_department || {});

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Header onLoginClick={() => router.push("/seller/login")} />

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Fees and payouts</h1>
          <p className="mt-2 text-gray-600">What Oykloom takes from each sale, the charges for late shipping and cancellations, and what reaches your bank. Buyers pay for delivery; you never do.</p>
        </div>

        {loadError && <p role="alert" className="mb-6 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}
        {!s && !loadError && (
          <div className="space-y-4" aria-busy="true" aria-label="Loading fees">
            {[0, 1, 2].map((i) => <div key={i} className="h-32 animate-pulse rounded-lg bg-gray-100" />)}
          </div>
        )}

        {s && (
          <>
            <Card icon={FaRupeeSign} title="Fees on every sale">
              <dl>
                <Rule label="Commission">
                  {pct(s.commission_rate)} of the selling price.
                  {departments.length > 0 && (
                    <span className="block mt-1 text-sm text-gray-600">
                      Different in: {departments.map(([name, rate]) => `${name} ${pct(rate)}`).join(", ")}.
                    </span>
                  )}
                </Rule>
                <Rule label="Platform fee">{inr(s.platform_fee_per_unit)} for each unit sold.</Rule>
                <Rule label="GST on these fees">
                  {pct(s.gst_rate)} on the commission and platform fee. Oykloom is GST-registered in {s.gst_state?.name || "Delhi"}: if your business is in {s.gst_state?.name || "Delhi"} it is CGST + SGST, otherwise IGST. Oykloom&apos;s invoice shows the split so you can claim the input credit.
                </Rule>
                <Rule label="GST on your sales">Yours to charge and file on the GST portal. Oykloom does not deduct it from your payout.</Rule>
                <Rule label="Delivery">
                  Paid by the buyer, never taken from your sale: {inr(s.same_day_delivery_fee)} for same-day delivery from your store, or for standard delivery {inr(d.baseFee)} up to {d.baseWeightG} g, then {inr(d.stepFee)} for each extra {d.stepWeightG} g (by the packed weight you enter on the product).
                </Rule>
              </dl>
              <p className="mt-4 bg-blue-50 p-3 rounded text-sm text-gray-700">
                Fees are fixed when the order is placed, so a later change to this schedule never touches an order you already have.
              </p>
            </Card>

            <Card icon={FaCalculator} title="Work out what you receive">
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-4">
                  <div>
                    <label htmlFor="calc-price" className="block text-sm font-bold text-gray-700 mb-1">Selling price (₹)</label>
                    <input id="calc-price" type="number" min="0" step="0.01" inputMode="decimal" value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="block w-full border border-gray-300 p-2 text-base focus:border-blue-500 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label htmlFor="calc-weight" className="block text-sm font-bold text-gray-700 mb-1">Packed weight (grams)</label>
                    <input id="calc-weight" type="number" min="0" step="1" inputMode="numeric" value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="block w-full border border-gray-300 p-2 text-base focus:border-blue-500 focus:ring-blue-500" />
                  </div>
                  <p className="text-sm text-gray-600">The same calculation runs when you add a product and when your payout is made.</p>
                </div>
                <PayoutBreakdown
                  estimate={payout.data?.estimates?.[0] || null}
                  meta={payout.data}
                  loading={payout.loading}
                  error={payout.error}
                  showLink={false}
                />
              </div>
            </Card>

            <Card icon={FaClock} title="Same-day orders (buyers in your delivery area)">
              <dl>
                <Rule label="Ship by">Pack the order within {sd.dispatch_sla_hours} hours of receiving it. A local driver picks it up the same day.</Rule>
                <Rule label="Shipped late">
                  {pct(sd.late_fee_rate)} of the order value + GST, charged once. On a ₹1,000 order: {charge(1000, sd.late_fee_rate, s.gst_rate)}.
                </Rule>
                <Rule label="Not shipped in time">
                  After {sd.auto_cancel_hours} hours the order is cancelled automatically and you pay {pct(sd.auto_cancel_fee_rate)} of the order value + GST. On a ₹1,000 order: {charge(1000, sd.auto_cancel_fee_rate, s.gst_rate)}.
                </Rule>
              </dl>
            </Card>

            <Card icon={FaTruck} title="Standard orders (buyers outside your area)">
              <p className="text-gray-700">Pack the order, then add the courier and tracking ID when you hand it over. The buyer sees the tracking ID on their order. Mark the order delivered once the courier delivers it.</p>
            </Card>

            <Card icon={FaBan} title="Cancellations">
              <dl>
                <Rule label="You reject or cancel">{pct(s.seller_cancel_fee_rate)} of the order value + GST. On a ₹1,000 order: {charge(1000, s.seller_cancel_fee_rate, s.gst_rate)}.</Rule>
                <Rule label="The buyer cancels">No charge to you. Buyers can cancel until the delivery partner picks up the order; the item goes back into your stock.</Rule>
              </dl>
            </Card>

            <Card icon={FaUndoAlt} title="Returns and refunds">
              <dl>
                <Rule label="Return window">
                  {s.return_window_days} days after delivery. Same-day-only items such as groceries: {s.same_day_only_return_hours} hours, and only if damaged, wrong, missing or expired.
                </Rule>
                <Rule label="Your decision">Approve or reject each request under Orders → Returns. Rejecting needs a reason the buyer can see.</Rule>
                <Rule label="Money">
                  If the returned item was already paid out, that amount is taken back from your next payout, and the commission and platform fee on it (with their GST) come back to you. A return pickup fee of {inr(s.return_pickup_fee)} + GST applies to each returned item.
                </Rule>
                <Rule label="Buyer refund">Started once the item is back with you; it reaches the buyer within {s.refund_days} days.</Rule>
              </dl>
            </Card>

            <Card icon={FaWallet} title="Payouts">
              <p className="text-gray-700">A sale is paid {s.payout_hold_days ?? 15} days after it is delivered, so returns can come in first. Payouts are worked out automatically every day: sales, minus the fees above, minus any late or cancellation charges and sponsored-listing costs (each with GST). Each payout lists every deduction under Payments in your seller panel.</p>
            </Card>
          </>
        )}

        <div className="mt-10 rounded-lg bg-primary px-6 py-8 text-center text-white">
          <h2 className="text-2xl font-bold">Ready to sell on Oykloom?</h2>
          <p className="mt-2 text-white/90">Register with your mobile number and list your first product.</p>
          <Link href="/seller/login" className="mt-4 inline-block rounded bg-secondary px-6 py-3 font-semibold text-black hover:brightness-95">
            Start selling
          </Link>
        </div>
      </main>
    </div>
  );
}
