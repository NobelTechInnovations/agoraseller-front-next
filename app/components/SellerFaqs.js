'use client';

import Link from 'next/link';
import { Icon } from '@iconify/react';

// Answers describe how the platform works today (delivery areas, order
// steps, pickup codes). Keep them in step with the order flow.
const SECTIONS = [
  {
    title: 'Delivery area and local buyers',
    icon: 'mdi:map-marker-radius-outline',
    items: [
      {
        id: 'delivery-area',
        q: 'What is my delivery area?',
        text: 'It is a circle around your store, between 20 and 50 km wide. Buyers inside it see your products in their local results and get same-day delivery by a local driver. Set the store location and the radius under Profile, Delivery Area.',
        a: (
          <>
            It is a circle around your store, between 20 and 50 km wide. Buyers inside it see your products in their local
            results and get <b>same-day delivery</b> by a local driver. Set the store location and the radius under{' '}
            <Link href="/store-manage/profile?tab=delivery" className="text-primary underline">Profile → Delivery Area</Link>.
          </>
        ),
      },
      {
        id: 'outside-area',
        q: 'Can buyers outside my delivery area order from me?',
        a: 'Yes. Those orders are marked Standard. You accept and pack them the same way, and Oykloom’s standard delivery ships them instead of a local driver.',
      },
      {
        id: 'not-visible',
        q: 'Why can’t nearby buyers see my products?',
        text: 'Check that your delivery area is set up and shows Taking same-day orders on the Delivery Area tab, that the products are listed and in stock, and that your account is approved.',
        a: (
          <>
            Check that your delivery area is set up and shows “Taking same-day orders” on the{' '}
            <Link href="/store-manage/profile?tab=delivery" className="text-primary underline">Delivery Area</Link> tab, that the products
            are listed and in stock, and that your account is approved. Changes to the area reach buyers within about a minute.
          </>
        ),
      },
      {
        id: 'move-store',
        q: 'How do I move my store or change the radius?',
        a: 'Open Profile → Delivery Area, drag the pin (or use your current location, or type the coordinates), choose the radius and save.',
      },
    ],
  },
  {
    title: 'Orders',
    icon: 'mdi:package-variant-closed',
    items: [
      {
        id: 'new-order',
        q: 'What do I do when a new order arrives?',
        text: "New orders wait under Orders, Pending. Accept the order if you can fulfil it, or reject it if you can't.",
        a: (
          <>
            New orders wait under <Link href="/store-manage/orders?tab=pending" className="text-primary underline">Orders → Pending</Link>.
            Accept the order if you can fulfil it, or reject it if you can’t. Accept quickly: same-day buyers are waiting.
          </>
        ),
      },
      {
        id: 'same-day-standard',
        q: 'What is the difference between Same-day and Standard orders?',
        a: 'Same-day: the buyer is inside your delivery area and a local driver collects the order from your store. Standard: the buyer is outside it and the order ships by Oykloom standard delivery. Use the Delivery filter on the Orders page to see each kind.',
      },
      {
        id: 'packed',
        q: 'When do I press “Packed”?',
        a: 'When the order is packed and ready to hand over. For a same-day order this calls a local driver; for a standard order it tells Oykloom delivery the parcel is ready.',
      },
      {
        id: 'pickup-code',
        q: 'What is the pickup code?',
        a: 'Once a driver job is created, the order shows a 6-digit pickup code. Give it to the driver when they collect the parcel; it confirms they took the right order.',
      },
      {
        id: 'download-orders',
        q: 'Can I download my orders?',
        a: 'Yes. On the Orders page, choose a tab and filters, then press Download CSV. Sales and returns reports are under Reports in the top bar.',
      },
    ],
  },
  {
    title: 'Products',
    icon: 'mdi:tag-outline',
    items: [
      {
        id: 'add-product',
        q: 'How do I add a product?',
        a: 'Use Add Product in the top bar or under Listings in the side menu. Every new product is checked first (details, photos and quality) and then goes live by itself; the listing shows when. If something is missing, it tells you what to change. A main photo on a white background shows higher in search.',
      },
    ],
  },
  {
    title: 'Stock and listing changes',
    icon: 'mdi:archive-outline',
    items: [
      {
        id: 'update-stock',
        q: 'How do I update stock quickly?',
        a: (
          <>
            Open <Link href="/store-manage/inventory" className="text-primary underline">Inventory</Link>, change the number (or use − / +)
            and save. Every variant has its own row. Price and stock changes never need review, and buyers see them within about a minute.
          </>
        ),
        text: 'Open Inventory, change the number or use the minus and plus buttons and save. Every variant has its own row. Price and stock changes never need review.',
      },
      {
        id: 'hidden-after-edit',
        q: 'Why is my product hidden after I edited it?',
        a: 'Changes to a live product’s title, photos, description, category, brand or variants are checked again automatically. Most are live within a minute. If something needs changing, the product page lists it. Price and stock changes go live straight away.',
      },
      {
        id: 'suspended',
        q: 'Oykloom suspended a product. What can I do?',
        a: (
          <>
            A suspended product stays hidden until Oykloom reviews it again. <Link href="/store-manage/support/ticket?type=product&concern=Product%20suspended" className="text-primary underline">Raise a ticket</Link> with
            the product ID and what you changed.
          </>
        ),
        text: 'A suspended product stays hidden until Oykloom reviews it again. Raise a ticket with the product ID and what you changed.',
      },
    ],
  },
  {
    title: 'Payments',
    icon: 'mdi:cash-multiple',
    items: [
      {
        id: 'when-paid',
        q: 'When do I get paid?',
        a: (
          <>
            Oykloom adds delivered orders to a payout and sends it to the bank account under{' '}
            <Link href="/store-manage/profile?tab=bank" className="text-primary underline">Profile → Bank Details</Link>. Scheduled payouts and their dates are under{' '}
            <Link href="/store-manage/payments/due-payments" className="text-primary underline">Payments → Outstanding</Link>; paid ones move to Previous payments with the bank reference (UTR).
          </>
        ),
        text: 'Oykloom adds delivered orders to a payout and sends it to the bank account under Profile, Bank Details. Scheduled payouts are under Payments, Outstanding; paid ones move to Previous payments with the bank reference UTR.',
      },
      {
        id: 'deductions',
        q: 'What is taken from a payout?',
        a: 'Return shipping fees for returned orders and the cost of sponsored-listing (ads) clicks. Open a payout’s View details to see every order and charge in it.',
      },
      {
        id: 'payout-failed',
        q: 'A payout failed. What now?',
        a: (
          <>
            Check your bank details under <Link href="/store-manage/profile?tab=bank" className="text-primary underline">Profile → Bank Details</Link>, then{' '}
            <Link href="/store-manage/support/ticket?type=payment&concern=Payout%20failed" className="text-primary underline">raise a ticket</Link> so Oykloom can send it again.
          </>
        ),
        text: 'Check your bank details under Profile, Bank Details, then raise a ticket so Oykloom can send it again.',
      },
    ],
  },
  {
    title: 'Advertising',
    icon: 'mdi:bullhorn-outline',
    items: [
      {
        id: 'ads-how',
        q: 'How do sponsored listings work?',
        a: (
          <>
            Create a campaign under <Link href="/store-manage/advertisement" className="text-primary underline">Advertising</Link>: pick products, a cost per click (CPC)
            and a daily budget. Your products then show marked “Sponsored” at the top of matching search results and category pages on the Oykloom website, for buyers
            who can order them. Only live, in-stock products are shown. When several sellers advertise for the same search, ads are ranked by bid × ad quality
            (how often buyers click your ads), so a well-liked product can beat a slightly higher bid.
          </>
        ),
        text: 'Create a campaign under Advertising: pick products, a cost per click CPC and a daily budget. Your products show marked Sponsored at the top of matching search results and category pages on the Oykloom website. Only live, in-stock products are shown. Ads are ranked by bid times ad quality (how often buyers click your ads).',
      },
      {
        id: 'ads-charges',
        q: 'How am I charged for ads?',
        a: 'Only for clicks. You pay just enough to beat the next ad below you (at least ₹2), never more than your CPC, and never more than your daily budget in a day: once the budget is used, your ads stop until midnight (or straight away again if you raise the budget). Repeat clicks by the same buyer within 30 minutes count once, and clicks after you pause or end a campaign are free. Click charges are taken from your next payout as Ads cost; if that payout is smaller than the charges, the rest comes off the one after.',
      },
    ],
  },
  {
    title: 'Returns',
    icon: 'mdi:keyboard-return',
    items: [
      {
        id: 'returns',
        q: 'Where do I see returns?',
        a: (
          <>
            Under <Link href="/store-manage/returns" className="text-primary underline">Returns</Link> in the side menu. Returned orders also appear in your payouts with their return shipping fee.
          </>
        ),
        text: 'Under Returns in the side menu. Returned orders also appear in your payouts with their return shipping fee.',
      },
    ],
  },
];

/** Plain text of an answer, for search. */
const plain = (item) => `${item.q} ${item.text || (typeof item.a === 'string' ? item.a : '')}`.toLowerCase();

/**
 * Seller FAQs: used on the public /faq page and inside the seller dashboard.
 * `query` filters the questions; `openId` opens one (links use #faq-<id>).
 */
export default function SellerFaqs({ query = '', openId = '' }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const sections = SECTIONS
    .map((section) => ({ ...section, items: section.items.filter((item) => words.every((w) => plain(item).includes(w))) }))
    .filter((section) => section.items.length > 0);

  if (sections.length === 0) {
    return (
      <div className="rounded-xl border border-gray-100 bg-white px-5 py-8 text-center text-sm text-gray-600 shadow-sm">
        No answers match “{query}”. Try other words, or raise a ticket below.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <section key={section.title} className="bg-white rounded-xl border border-gray-100 shadow-sm">
          <h4 className="flex items-center gap-2 border-b border-gray-100 px-5 py-3 text-base font-semibold text-gray-800">
            <Icon icon={section.icon} className="text-primary" width="20" />
            {section.title}
          </h4>
          <div className="divide-y divide-gray-100">
            {section.items.map((item) => (
              <details key={item.id} id={`faq-${item.id}`} open={openId === item.id || words.length > 0} className="group px-5 py-3 scroll-mt-20">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-gray-800">
                  {item.q}
                  <Icon icon="mdi:chevron-down" width="18" className="shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2 text-sm leading-relaxed text-gray-600">{item.a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
