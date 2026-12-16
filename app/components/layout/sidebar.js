import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { HiHome } from 'react-icons/hi';
import { BsListTask, BsBox, BsPlusCircle } from 'react-icons/bs';
import { MdInventory2, MdPayments, MdWarehouse, MdInsights, MdMyLocation, MdStorefront, MdRateReview } from 'react-icons/md';
import { addProductHref } from '../../utils/sellerLinks';
import { IoStatsChart } from 'react-icons/io5';
import { RiAdvertisementLine } from 'react-icons/ri';
import { FaHandshake } from 'react-icons/fa';

/*
 * Exactly one menu item is selected: the one that owns the page.
 * Before, "Welcome" (/store-manage) matched every page as a prefix and
 * "Inventory" matched the listing and add-product pages too.
 */
const PREFIXES = [
  ['shop', '/store-manage/shop'],
  ['orders', '/store-manage/orders'],
  ['reviews', '/store-manage/reviews'],
  ['insights', '/store-manage/analytics'],
  ['payments', '/store-manage/payments'],
  ['returns', '/store-manage/returns'],
  ['ads', '/store-manage/advertisement'],
  ['partner', '/store-manage/support'],
];

export function activeMenu(pathname, tab) {
  const p = String(pathname || '').replace(/\/+$/, '') || '/';
  if (p === '/store-manage') return { item: 'welcome', sub: null };
  if (p === '/store-manage/profile' || p.startsWith('/store-manage/profile/')) {
    if (tab === 'delivery') return { item: 'delivery', sub: null };
    if (tab === 'warehouse') return { item: 'partner', sub: 'warehouse' };
    return { item: null, sub: null };
  }
  if (p === '/store-manage/inventory/listing' || p.startsWith('/store-manage/inventory/listing/')) return { item: 'listings', sub: 'all' };
  if (/^\/store-manage\/inventory\/[^/]+\/(add|edit)(\/|$)/.test(p)) return { item: 'listings', sub: /\/add(\/|$)/.test(p) ? 'add' : null };
  if (p === '/store-manage/inventory' || p.startsWith('/store-manage/inventory/')) return { item: 'inventory', sub: null };
  if (p === '/store-manage/support/complaints' || p.startsWith('/store-manage/support/complaints/')) return { item: 'partner', sub: 'complaints' };
  for (const [item, prefix] of PREFIXES) {
    if (p === prefix || p.startsWith(`${prefix}/`)) return { item, sub: item === 'partner' ? 'support' : null };
  }
  return { item: null, sub: null };
}

const Sidebar = () => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const [hoveredMenu, setHoveredMenu] = useState(null);
  const active = activeMenu(pathname, searchParams?.get('tab'));

  const navigationLinks = [
    { key: 'welcome', name: 'Welcome', href: '/store-manage', icon: HiHome },
    {
      key: 'listings',
      name: 'Listings',
      href: '/store-manage/inventory/listing',
      icon: BsListTask,
      subMenu: [
        { key: 'all', name: 'All Listings', href: '/store-manage/inventory/listing' },
        { key: 'add', name: 'Add Product', href: addProductHref(session), icon: BsPlusCircle },
      ],
    },
    // Small shops: Oykloom's shared items, quantities, open/closed
    { key: 'shop', name: 'My Shop', href: '/store-manage/shop', icon: MdStorefront },
    { key: 'inventory', name: 'Inventory', href: '/store-manage/inventory', icon: MdInventory2 },
    { key: 'orders', name: 'Orders', href: '/store-manage/orders', icon: BsBox },
    { key: 'reviews', name: 'Reviews', href: '/store-manage/reviews', icon: MdRateReview },
    // Same-day delivery circle around the store (profile → Delivery Area tab)
    { key: 'delivery', name: 'Delivery Area', href: '/store-manage/profile?tab=delivery', icon: MdMyLocation },
    { key: 'insights', name: 'Insights', href: '/store-manage/analytics', icon: MdInsights },
    { key: 'payments', name: 'Payments', href: '/store-manage/payments', icon: MdPayments },
    { key: 'returns', name: 'Return Ratio', href: '/store-manage/returns', icon: IoStatsChart },
    { key: 'ads', name: 'Advertising', href: '/store-manage/advertisement', icon: RiAdvertisementLine },
    {
      key: 'partner',
      name: 'Partner Services',
      href: '/store-manage/support',
      icon: FaHandshake,
      subMenu: [
        { key: 'support', name: 'Support', href: '/store-manage/support' },
        { key: 'complaints', name: 'Buyer complaints', href: '/store-manage/support/complaints' },
        { key: 'warehouse', name: 'Warehouse', href: '/store-manage/profile?tab=warehouse', icon: MdWarehouse },
      ],
    },
  ];

  return (
    <aside className="w-24 h-[calc(100vh-64px)] bg-white border-r border-gray-200 overflow-y-auto">
      <nav className="flex flex-col gap-1 py-3" aria-label="Seller menu">
        {navigationLinks.map((item) => {
          const isActive = active.item === item.key;
          return (
            <div
              key={item.key}
              className="relative"
              onMouseEnter={() => setHoveredMenu(item.key)}
              onMouseLeave={() => setHoveredMenu(null)}
            >
              <Link
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`relative mx-1.5 flex flex-col items-center justify-center rounded-md px-1.5 py-2 text-center text-[11px] font-medium transition-colors
                  ${isActive ? 'bg-primary/10 text-primary' : 'text-gray-700 hover:bg-gray-50 hover:text-primary'}`}
              >
                {isActive && <span className="absolute -left-1.5 top-1.5 bottom-1.5 w-1 rounded-r bg-primary" aria-hidden="true" />}
                <item.icon className={`mb-1 h-4 w-4 ${isActive ? 'text-primary' : 'text-gray-500'}`} aria-hidden="true" />
                {item.name}
              </Link>

              {item.subMenu && hoveredMenu === item.key && (
                <div className="absolute left-24 top-0 z-50 w-48 rounded-md border border-gray-200 bg-white py-2 shadow-lg">
                  {item.subMenu.map((subItem) => {
                    const isSubActive = isActive && active.sub === subItem.key;
                    return (
                      <Link
                        key={subItem.key}
                        href={subItem.href}
                        aria-current={isSubActive ? 'page' : undefined}
                        className={`flex items-center gap-2 px-4 py-2 text-sm transition-colors hover:bg-gray-50
                          ${isSubActive ? 'font-semibold text-primary' : 'text-gray-700'}`}
                      >
                        {subItem.name}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
};

export default Sidebar;
