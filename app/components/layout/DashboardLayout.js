'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import Sidebar from './sidebar';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut, useSession, getSession } from 'next-auth/react';
import RouteProgress from '../RouteProgress';
import axiosInstance from '../../utils/axios';
import Logo from '../brand/Logo';
import { Spinner } from '../ui/Loader';
import { addProductHref } from '../../utils/sellerLinks';

// The report endpoints answer errors as JSON, which arrives as a Blob here.
async function blobError(error, fallback) {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text());
      return body.message || body.error || fallback;
    } catch { /* not JSON */ }
  }
  return error?.response?.data?.message || fallback;
}

async function downloadReport(path, filename) {
  const session = await getSession();
  const response = await axiosInstance.get(path, {
    responseType: 'blob',
    headers: { Authorization: `Bearer ${session?.accessToken}` },
  });
  const url = window.URL.createObjectURL(response.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking right away can cancel the download in Safari and Firefox.
  setTimeout(() => window.URL.revokeObjectURL(url), 10000);
}

export default function DashboardLayout({ children }) {

  const { data: session } = useSession();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [businessName, setBusinessName] = useState(null); // null while loading
  const [ownerName, setOwnerName] = useState('');
  const [storeId, setStoreId] = useState('');
  const [downloading, setDownloading] = useState(null);
  const [reportMessage, setReportMessage] = useState(null);
  const menusRef = useRef(null);
  const pathname = usePathname();

  // On a phone the menu would take a third of the screen: closed until asked for, and again after a choice.
  useEffect(() => {
    if (window.matchMedia('(max-width: 767px)').matches) setIsSidebarOpen(false);
  }, [pathname]);

  // Close the header menus on a click anywhere else.
  useEffect(() => {
    const onDown = (e) => {
      if (menusRef.current && !menusRef.current.contains(e.target)) {
        setActiveDropdown(null);
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  useEffect(() => {
    if (!reportMessage) return undefined;
    const t = setTimeout(() => setReportMessage(null), 6000);
    return () => clearTimeout(t);
  }, [reportMessage]);

  const runReport = async (key, path, filename) => {
    setActiveDropdown(null);
    setDownloading(key);
    try {
      await downloadReport(path, filename);
    } catch (error) {
      setReportMessage(await blobError(error, 'Could not download the report'));
    } finally {
      setDownloading(null);
    }
  };

  useEffect(() => {
    const fetchBusinessName = async () => {
      try {
        const session = await getSession();
        if (session?.accessToken) {
          const response = await axiosInstance.get('/v1/seller/accounts/profile', {
            headers: {
              Authorization: `Bearer ${session.accessToken}`,
            },
          });
          
          if (response.data.success) {
            const data = response.data.data || {};
            setBusinessName(data.business_details?.business_name || '');
            setOwnerName(data.personal?.name || '');
            setStoreId(data.personal?.id ? String(data.personal.id).slice(-6).toUpperCase() : (session.user?.phone || ''));
            return;
          }
        }
        setBusinessName('');
      } catch {
        setBusinessName('');
      }
    };

    fetchBusinessName();
  }, []);
  
  const handleLogout = () => {
    // Remove auth token from localStorage
    localStorage.removeItem('sellerAuth');
    signOut({ callbackUrl: '/' });
  };

  const today = () => new Date().toISOString().slice(0, 10);
  const navigationItems = [
    { name: 'Add Product', href: addProductHref(session) },
    { name: 'Returns', href: '/store-manage/returns' },
    {
      name: 'Reports',
      items: [
        { key: 'sales', name: 'Sales report (Excel)', onClick: () => runReport('sales', '/v1/seller/dashboard/sales-report', `oykloom-sales-report-${today()}.xlsx`) },
        { key: 'returns', name: 'Returns report (CSV)', onClick: () => runReport('returns', '/v1/seller/dashboard/returns-report', `oykloom-returns-report-${today()}.csv`) },
      ],
    },
    {
      name: 'Support',
      items: [
        { name: 'FAQs', href: '/store-manage/support/faqs' },
        { name: 'Raise Ticket', href: '/store-manage/support/ticket' },
      ],
    },
  ];

  return (
    <>
      <RouteProgress />
      <div className="min-h-screen bg-gray-50">
        {/* Full width header */}
        <header className="w-full h-16 bg-white border-b border-gray-200 fixed top-0 left-0 z-30">
          <div className="px-6 h-full flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="text-gray-500 hover:text-gray-600"
                aria-label={isSidebarOpen ? 'Hide menu' : 'Show menu'}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <Link href="/store-manage" className="flex items-center gap-3">
                <Logo className="h-7 w-auto" label="Seller" />
                <span className="hidden border-l border-gray-300 pl-3 text-sm text-gray-600 sm:inline">
                  {businessName === null
                    ? <span className="inline-block h-3 w-28 animate-pulse rounded bg-gray-200 align-middle" />
                    : (businessName || 'Your store')}
                </span>
              </Link>
            </div>
            <div className="flex items-center gap-6" ref={menusRef}>
              <nav className="hidden md:flex space-x-6">
                {navigationItems.map((item, index) => (
                  <div key={index} className="relative group">
                    {item.items ? (
                      <>
                        <button
                          type="button"
                          onClick={() => { setIsUserMenuOpen(false); setActiveDropdown(activeDropdown === item.name ? null : item.name); }}
                          aria-expanded={activeDropdown === item.name}
                          className="!p-0 text-gray-600 hover:text-gray-900 text-sm font-medium flex items-center gap-1 cursor-pointer"
                        >
                          {(item.items.some((i) => i.key && i.key === downloading)) && <Spinner size={12} />}
                          {item.name}
                          <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 transition-transform ${activeDropdown === item.name ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                        {activeDropdown === item.name && (
                          <div className="absolute left-0 mt-2 w-52 bg-white rounded-md shadow-lg border border-gray-100 py-1 z-50">
                            {item.items.map((subItem, subIndex) => (
                              subItem.href ? (
                                <Link
                                  key={subIndex}
                                  href={subItem.href}
                                  onClick={() => setActiveDropdown(null)}
                                  className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                                >
                                  {subItem.name}
                                </Link>
                              ) : (
                                <button
                                  key={subIndex}
                                  type="button"
                                  onClick={subItem.onClick}
                                  disabled={!!downloading}
                                  className="flex w-full items-center gap-2 !px-4 !py-2 text-left text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-60"
                                >
                                  {downloading === subItem.key ? <Spinner size={14} /> : null}
                                  {subItem.name}
                                </button>
                              )
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <Link
                        href={item.href}
                        className="text-gray-600 hover:text-gray-900 text-sm font-medium"
                      >
                        {item.name}
                      </Link>
                    )}
                  </div>
                ))}
              </nav>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => { setActiveDropdown(null); setIsUserMenuOpen(!isUserMenuOpen); }}
                  aria-expanded={isUserMenuOpen}
                  className="flex flex-col items-end gap-1"
                >
                  <span className="text-sm font-medium text-gray-800">{ownerName}</span>
                  {storeId && <span className="text-xs text-gray-600">Store ID: {storeId}</span>}
                </button>
                {isUserMenuOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-white rounded-md shadow-lg border border-gray-100 py-1 z-50">
                    <Link href="/store-manage/profile" onClick={() => setIsUserMenuOpen(false)} className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                      Profile
                    </Link>
                    <Link href="/store-manage/profile?tab=delivery" onClick={() => setIsUserMenuOpen(false)} className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                      Delivery area
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="block w-full text-left !px-4 !py-2 text-sm text-gray-700 hover:bg-gray-100 border-t border-gray-100"
                    >
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {reportMessage && (
          <div role="alert" className="fixed right-6 top-[72px] z-40 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 shadow-sm">
            {reportMessage}
            <button type="button" onClick={() => setReportMessage(null)} className="!p-0 text-red-500 hover:text-red-700" aria-label="Dismiss">✕</button>
          </div>
        )}

        <div className="pt-16 flex">
          {/* Sidebar */}
          <div className={`fixed inset-y-0 left-0 transform ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} transition-transform duration-300 ease-in-out z-20 pt-16`}>
            {/* The sidebar reads ?tab= (profile tabs), so it needs a Suspense boundary. */}
            <Suspense fallback={<div className="w-24 h-[calc(100vh-64px)] bg-white border-r border-gray-200" />}>
              <Sidebar />
            </Suspense>
          </div>
          
          {/* Main Content */}
          <main className={`flex-1 min-w-0 min-h-[calc(100vh-64px)] transition-all duration-300 ${isSidebarOpen ? 'ml-24' : 'ml-0'}`}>
            {children}
          </main>
        </div>
      </div>
    </>
  );
} 