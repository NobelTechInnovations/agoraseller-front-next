'use client';

import { useState, useEffect } from 'react';
import { Icon } from '@iconify/react';
import Link from 'next/link';
import { Suspense } from 'react';
import { useSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';

// Real, backend-wired keyword bidding (Phase 4, M5) — separate from the
// "Sale Events" section below it, which remains sample/mock UI (a distinct,
// not-yet-built promotional-events feature). This section lets a seller bid
// on a search keyword for one of their own products; the backend enforces
// product ownership and caps how much a bid can move ranking (relevance
// always keeps at least 70% of the weight), and shows a plain-language
// suggested bid range instead of just a blank input.
function KeywordBiddingSection() {
  const { data: session } = useSession();
  const [products, setProducts] = useState([]);
  const [bids, setBids] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ productId: '', keyword: '', bidAmount: '' });
  const [suggestion, setSuggestion] = useState(null);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const authHeaders = () => ({ headers: { Authorization: `Bearer ${session?.accessToken}` } });

  const fetchData = async () => {
    if (!session?.accessToken) return;
    try {
      setLoading(true);
      const [productsRes, bidsRes] = await Promise.all([
        axiosInstance.get('/v1/seller/product', authHeaders()),
        axiosInstance.get('/v1/seller/bids', authHeaders()),
      ]);
      if (productsRes.data.success) setProducts(productsRes.data.data.products || []);
      if (bidsRes.data.success) setBids(bidsRes.data.data || []);
    } catch (err) {
      console.error('Error fetching bidding data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accessToken]);

  const fetchSuggestion = async (keyword) => {
    if (!keyword || keyword.trim().length < 2) { setSuggestion(null); return; }
    try {
      setSuggestLoading(true);
      const res = await axiosInstance.get(`/v1/seller/bids/suggest?keyword=${encodeURIComponent(keyword.trim())}`, authHeaders());
      if (res.data.success) setSuggestion(res.data.data);
    } catch (err) {
      setSuggestion(null);
    } finally {
      setSuggestLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.productId || !form.keyword || !form.bidAmount) return;
    try {
      setSaving(true);
      setMessage(null);
      const res = await axiosInstance.post('/v1/seller/bids', {
        productId: form.productId,
        keyword: form.keyword,
        bidAmount: Number(form.bidAmount),
      }, authHeaders());
      if (res.data.success) {
        setMessage({ type: 'success', text: 'Bid saved.' });
        setForm({ productId: '', keyword: '', bidAmount: '' });
        setSuggestion(null);
        fetchData();
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to save bid.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (bidId) => {
    try {
      await axiosInstance.patch(`/v1/seller/bids/${bidId}/toggle`, {}, authHeaders());
      fetchData();
    } catch (err) {
      console.error('Error toggling bid:', err);
    }
  };

  const productTitle = (productId) => {
    const p = products.find((pr) => pr.product_id === productId);
    return p?.descriptions?.[0]?.title || productId;
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 mb-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-gray-800">Keyword Bidding</h2>
        <p className="text-sm text-gray-600">
          Bid on a search keyword to boost one of your products&apos; ranking in search results.
          Bids never override relevance completely — they nudge ranking within a capped range.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4 items-end">
        <div>
          <label className="text-xs text-gray-600 block mb-1">Product</label>
          <select
            value={form.productId}
            onChange={(e) => setForm((f) => ({ ...f, productId: e.target.value }))}
            className="w-full border border-gray-300 rounded-md px-2 py-2 text-sm"
            required
          >
            <option value="">Select a product</option>
            {products.map((p) => (
              <option key={p.product_id} value={p.product_id}>
                {p.descriptions?.[0]?.title || p.product_id}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-600 block mb-1">Keyword</label>
          <input
            type="text"
            value={form.keyword}
            onChange={(e) => setForm((f) => ({ ...f, keyword: e.target.value }))}
            onBlur={(e) => fetchSuggestion(e.target.value)}
            placeholder="e.g. turmeric powder"
            className="w-full border border-gray-300 rounded-md px-2 py-2 text-sm"
            required
          />
        </div>
        <div>
          <label className="text-xs text-gray-600 block mb-1">Bid Amount</label>
          <input
            type="number"
            min="0"
            value={form.bidAmount}
            onChange={(e) => setForm((f) => ({ ...f, bidAmount: e.target.value }))}
            placeholder="₹"
            className="w-full border border-gray-300 rounded-md px-2 py-2 text-sm"
            required
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Bid'}
        </button>
      </form>

      {suggestLoading && <p className="text-xs text-gray-400 mb-3">Checking suggested range...</p>}
      {suggestion && (
        <div className="mb-4 px-3 py-2 bg-blue-50 border border-blue-100 rounded text-sm text-blue-900">
          Suggested bid: <strong>₹{suggestion.suggested_min}–₹{suggestion.suggested_max}</strong>
          <p className="text-xs text-blue-700 mt-1">{suggestion.explanation}</p>
        </div>
      )}
      {message && (
        <div className={`mb-4 px-3 py-2 rounded text-sm ${message.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
          {message.text}
        </div>
      )}

      <h3 className="text-sm font-medium text-gray-700 mb-2">Your Bids</h3>
      {loading ? (
        <p className="text-sm text-gray-400">Loading...</p>
      ) : bids.length === 0 ? (
        <p className="text-sm text-gray-400">No bids yet — create one above to boost a product for a keyword.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="py-2">Product</th>
                <th className="py-2">Keyword</th>
                <th className="py-2">Bid Amount</th>
                <th className="py-2">Status</th>
                <th className="py-2"></th>
              </tr>
            </thead>
            <tbody>
              {bids.map((bid) => (
                <tr key={bid._id} className="border-b border-gray-100">
                  <td className="py-2">{productTitle(bid.product_id)}</td>
                  <td className="py-2">{bid.keyword}</td>
                  <td className="py-2">₹{bid.bid_amount}</td>
                  <td className="py-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${bid.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                      {bid.status}
                    </span>
                  </td>
                  <td className="py-2">
                    <button
                      onClick={() => handleToggle(bid._id)}
                      className="text-blue-600 hover:underline text-xs font-medium"
                    >
                      {bid.status === 'active' ? 'Pause' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AdvertisementPage() {
  const [activeTab, setActiveTab] = useState('ongoing');
  const [selectedEvent, setSelectedEvent] = useState(null);

  // Sample data for sale events
  const saleEvents = [
    {
      id: 1,
      title: "Summer Sale Fest 2024",
      startDate: "2024-05-01",
      endDate: "2024-05-15",
      discountRange: "20-50%",
      category: "All Categories",
      status: "ongoing",
      description: "Join the biggest summer sale event of the year with amazing discounts across all categories.",
      participationDeadline: "2024-04-30",
      minDiscount: 20,
      maxDiscount: 50,
      termsAndConditions: [
        "Minimum discount of 20% required on all participating products",
        "Products must maintain stock throughout the sale period",
        "Cancellation rate should be below 3%",
        "Rating should be above 3.5 stars"
      ]
    },
    {
      id: 2,
      title: "Festive Flash Sale",
      startDate: "2024-06-01",
      endDate: "2024-06-05",
      discountRange: "30-60%",
      category: "Fashion & Electronics",
      status: "upcoming",
      description: "Special flash sale event for fashion and electronics with deep discounts.",
      participationDeadline: "2024-05-25",
      minDiscount: 30,
      maxDiscount: 60,
      termsAndConditions: [
        "Minimum discount of 30% required on all participating products",
        "Limited to Fashion and Electronics categories only",
        "Products must have minimum 4-star rating",
        "Seller performance score must be above 85%"
      ]
    }
  ];

  return (
    <Suspense fallback={<div>Loading...</div>}>
    <div className="p-4 max-w-7xl mx-auto">
      {/* Header Section */}
      <div className="flex justify-between items-center mb-6 bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex items-center gap-2">
          <Icon icon="solar:shop-2-linear" className="text-primary" width="32" height="32" />
          <div>
            <h1 className="text-xl font-semibold text-gray-800">Sale Events</h1>
            <p className="text-sm text-gray-600">Participate in special sale events to boost your sales</p>
          </div>
        </div>
      </div>

      <KeywordBiddingSection />

      {/* Tabs */}
      <div className="bg-white rounded-lg border border-gray-200 mb-6">
        <div className="border-b border-gray-200">
          <div className="flex text-sm">
            <button 
              className={`py-3 px-6 border-b-2 ${activeTab === 'ongoing' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              onClick={() => setActiveTab('ongoing')}
            >
              Ongoing Events
            </button>
            <button 
              className={`py-3 px-6 border-b-2 ${activeTab === 'upcoming' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              onClick={() => setActiveTab('upcoming')}
            >
              Upcoming Events
            </button>
            <button 
              className={`py-3 px-6 border-b-2 ${activeTab === 'past' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              onClick={() => setActiveTab('past')}
            >
              Past Events
            </button>
          </div>
        </div>

        {/* Events List */}
        <div className="p-4">
          {saleEvents
            .filter(event => event.status === activeTab)
            .map(event => (
              <div key={event.id} className="mb-4 last:mb-0">
                <div className="border border-gray-200 rounded-lg p-4 hover:border-blue-200 transition-colors">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-800">{event.title}</h3>
                      <p className="text-sm text-gray-600 mt-1">{event.description}</p>
                    </div>
                    <button 
                      className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/80 transition-colors"
                      onClick={() => setSelectedEvent(event)}
                    >
                      Participate Now
                    </button>
                  </div>
                  
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p className="text-gray-600">Sale Period</p>
                      <p className="font-medium">{event.startDate} - {event.endDate}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Discount Range</p>
                      <p className="font-medium">{event.discountRange}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Category</p>
                      <p className="font-medium">{event.category}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Registration Deadline</p>
                      <p className="font-medium">{event.participationDeadline}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}

          {saleEvents.filter(event => event.status === activeTab).length === 0 && (
            <div className="text-center py-8">
              <Icon icon="solar:calendar-mark-linear" className="mx-auto mb-3 text-gray-400" width="48" height="48" />
              <h3 className="text-gray-700 font-medium mb-1">No {activeTab} events</h3>
              <p className="text-sm text-gray-500">Check back later for new sale events</p>
            </div>
          )}
        </div>
      </div>

      {/* Event Participation Modal */}
      {selectedEvent && (
        <div className="fixed inset-0  bg-opacity-60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-gray-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-start mb-4">
                <h2 className="text-xl font-semibold text-gray-800">{selectedEvent.title}</h2>
                <button 
                  onClick={() => setSelectedEvent(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <Icon icon="solar:close-circle-linear" width="24" height="24" />
                </button>
              </div>

              <div className="mb-6">
                <h3 className="text-sm font-medium text-gray-700 mb-2">Terms & Conditions</h3>
                <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                  {selectedEvent.termsAndConditions.map((term, index) => (
                    <li key={index}>{term}</li>
                  ))}
                </ul>
              </div>

              <div className="flex gap-3">
                <button 
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
                  onClick={() => {
                    // Handle participation acceptance
                    setSelectedEvent(null);
                  }}
                >
                  Accept & Participate
                </button>
                <button 
                  className="flex-1 px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
                  onClick={() => setSelectedEvent(null)}
                >
                  Decline
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </Suspense>
  );
}
