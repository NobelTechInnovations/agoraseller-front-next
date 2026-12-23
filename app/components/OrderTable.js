import { useState, useEffect } from "react";
import PropTypes from 'prop-types';
import { Icon } from '@iconify/react';
import axiosInstance from "../utils/axios";
import S3Image from './S3Image';
import DeliveryTypeBadge from './delivery/DeliveryTypeBadge';
import { Spinner } from './ui/Loader';
import { apiError } from '../utils/apiError';
import { SlaBadge, EarningsCard, TrackingCard, ReturnCard, ActionDialog } from './orders/OrderExtras';
import { returnActions, returnNow } from './orders/returnSteps';
import ReviewRequestCard from './orders/ReviewRequestCard';

// Order status → what the seller reads.
const STATUS_LABEL = {
  pending: 'New',
  payment_received: 'New · paid',
  cod_confirmed: 'New · COD confirmed',
  cod_pending_verification: 'COD being verified',
  on_hold: 'On hold',
  confirmed: 'Confirmed',
  payment_failed: 'Payment failed',
  failed: 'Failed',
  return_requested: 'Return requested',
  return_rejected: 'Return rejected',
  return_in_process: 'Return in process',
  returned: 'Returned',
  refunded: 'Refunded',
  rto_return: 'Returned by courier',
  processing: 'Accepted',
  ready_to_ship: 'Packed',
  ready_to_pickup: 'Ready for pickup',
  driver_accepted: 'Driver assigned',
  out_for_delivery: 'Out for delivery',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
};
const STATUS_TONE = {
  delivered: 'bg-green-100 text-green-700 border-green-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  payment_failed: 'bg-red-50 text-red-700 border-red-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  return_requested: 'bg-orange-50 text-orange-800 border-orange-200',
  return_in_process: 'bg-orange-50 text-orange-800 border-orange-200',
  returned: 'bg-purple-50 text-purple-800 border-purple-200',
  refunded: 'bg-purple-50 text-purple-800 border-purple-200',
  rto_return: 'bg-purple-50 text-purple-800 border-purple-200',
};

function ProductThumb({ src }) {
  if (!src) {
    return (
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-gray-200 bg-gray-50 text-gray-400">
        <Icon icon="mdi:package-variant-closed" width="22" />
      </span>
    );
  }
  return <S3Image src={src} alt="product" width={48} height={48} className="h-12 w-12 shrink-0 rounded border border-gray-200 object-cover" />;
}

// Statuses with a next step or a waiting note (NextStep renders something).
const labelOf = (order) => (order.status === 'return_rejected' && order.returnRequest?.decision === 'cancelled' ? 'Return cancelled' : STATUS_LABEL[order.status] || order.status);
const OPEN_STATUSES = ['pending', 'payment_received', 'cod_confirmed', 'processing', 'ready_to_ship', 'ready_to_pickup', 'driver_accepted', 'out_for_delivery', 'shipped', 'return_requested', 'return_in_process'];
// Actions that open the reason / tracking dialog first.
const NEEDS_INPUT = ['reject', 'cancel', 'ship', 'reject_return'];

/** The pickup code (6 digits) the seller gives the driver. */
function PickupCode({ code, wide = false, label = 'Pickup code', title = 'Give this code to the driver when they collect the order' }) {
  if (!code) return null;
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded border border-dashed border-gray-400 bg-gray-50 px-2 py-0.5 text-gray-700 ${wide ? 'text-sm' : 'text-[11px]'}`}
    >
      <Icon icon="mdi:key-variant" width={wide ? 16 : 12} />
      {label} <b className="font-mono tracking-widest text-gray-900">{code}</b>
    </span>
  );
}

const RETURN_TITLE = 'Check the items when the driver brings them back, then give this code. Their stock goes back on sale then.';

/** What the seller can do next, or where the order is waiting. */
function NextStep({ order, busy, onAction, wide = false }) {
  const standard = order.deliveryType === 'standard';
  const btn = `inline-flex items-center justify-center gap-1.5 rounded font-medium disabled:opacity-50 ${wide ? 'flex-1 !py-2.5 !px-4 text-sm' : '!px-3 !py-1 text-xs whitespace-nowrap'}`;
  const note = (text, pulse = false) => (
    <span className={`inline-flex items-center whitespace-nowrap rounded border border-primary px-3 py-1 text-xs text-primary ${wide ? 'flex-1 justify-center py-2.5 text-sm' : ''}`}>
      {text}{pulse && <span className="ml-0.5 animate-pulse">…</span>}
    </span>
  );
  const stack = (top, code, label, title) => (
    <span className={`flex ${wide ? 'flex-1 flex-col gap-2' : 'flex-col items-start gap-1'}`}>
      {top}
      <PickupCode code={code} wide={wide} label={label} title={title} />
    </span>
  );

  switch (order.status) {
    case 'pending':
    case 'payment_received':
    case 'cod_confirmed':
      return (
        <>
          <button type="button" onClick={() => onAction(order, 'accept')} disabled={busy} className={`${btn} bg-primary text-white hover:bg-primary-dark`}>
            {busy && <Spinner size={12} className="text-white" />}Accept{wide ? ' order' : ''}
          </button>
          <button type="button" onClick={() => onAction(order, 'reject')} disabled={busy} className={`${btn} border border-primary text-primary hover:bg-primary-light`}>
            Reject{wide ? ' order' : ''}
          </button>
        </>
      );
    case 'processing':
      return (
        <>
          <button type="button" onClick={() => onAction(order, 'ready_to_ship')} disabled={busy} className={`${btn} bg-secondary text-black hover:brightness-95`}>
            {busy && <Spinner size={12} className="text-black" />}
            {standard ? 'Packed · ready to ship' : 'Packed · ready for pickup'}
          </button>
          {wide && (
            <button type="button" onClick={() => onAction(order, 'cancel')} disabled={busy} className={`${btn} border border-red-300 text-red-700 hover:bg-red-50`}>
              Cancel order
            </button>
          )}
        </>
      );
    case 'ready_to_ship':
      return standard ? (
        <button type="button" onClick={() => onAction(order, 'ship')} disabled={busy} className={`${btn} bg-primary text-white hover:bg-primary-dark`}>
          <Icon icon="mdi:truck-fast-outline" width={wide ? 18 : 14} aria-hidden="true" />Add tracking ID
        </button>
      ) : note('Finding a driver', true);
    case 'shipped':
      return standard ? (
        <button type="button" onClick={() => onAction(order, 'deliver')} disabled={busy} className={`${btn} border border-green-600 text-green-700 hover:bg-green-50`}>
          {busy && <Spinner size={12} />}Mark delivered
        </button>
      ) : note('Shipped');
    case 'return_requested':
    case 'return_in_process':
    case 'returned':
    case 'refunded': {
      const now = returnNow(order.returnRequest);
      const actions = returnActions(order.returnRequest, order.status);
      if (!actions.length) return now && now.tone !== 'done' ? stack(note(now.title), now.code, 'Return code', RETURN_TITLE) : null;
      return actions.map((a) => (
        <button key={a.key} type="button" onClick={() => onAction(order, a.key)} disabled={busy} className={`${btn} ${a.main ? 'bg-primary text-white hover:bg-primary-dark' : 'border border-red-300 text-red-700 hover:bg-red-50'}`}>
          {busy && a.main && <Spinner size={12} className="text-white" />}{a.label}
        </button>
      ));
    }
    case 'ready_to_pickup':
      return stack(note('Finding a driver', true), order.pickupCode);
    case 'driver_accepted':
      if (order.searchingAgain || !order.driver) return stack(note('Finding a new driver', true), order.pickupCode);
      return stack(note(order.driver?.name ? `${order.driver.name} is on the way` : 'Driver is on the way'), order.pickupCode);
    case 'rto_return':
      if (order.returnedAt || !order.returnCode) return note(order.returnedAt ? 'Back at your store' : 'Coming back to you');
      return (
        <span className={`flex ${wide ? 'flex-1 flex-col gap-2' : 'flex-col items-start gap-1'}`}>
          {note('Coming back to you', true)}
          <PickupCode code={order.returnCode} wide={wide} label="Return code" title={RETURN_TITLE} />
        </span>
      );
    case 'out_for_delivery':
      return note('Out for delivery');
    default:
      return null;
  }
}

export default function OrderTable({ orders, refreshOrders }) {
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState({});
  const [flashMessage, setFlashMessage] = useState(null);
  const [dialog, setDialog] = useState(null); // { kind, order }

  // The list refreshes in the background: keep an open drawer in step with it.
  useEffect(() => {
    setSelectedOrder((current) => (current && orders?.find((o) => o._id === current._id)) || current);
  }, [orders]);

  // Clear flash message after 5 seconds
  useEffect(() => {
    if (flashMessage) {
      const timer = setTimeout(() => setFlashMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [flashMessage]);

  const onAction = (order, action) => {
    if (NEEDS_INPUT.includes(action)) return setDialog({ kind: action, order });
    return processOrder(order, action);
  };

  const processOrder = async (order, action, extra = {}) => {
    const orderId = order._id;
    try {
      setLoading(prev => ({ ...prev, [orderId]: true }));
      const response = await axiosInstance.post(`/v1/seller/order/${orderId}/process`, {
        order_process: action,
        ...extra,
      });

      if (response.data.success) {
        const text = action === 'accept' ? `Order ${order.id} accepted` : (response.data.message || 'Order updated');
        setFlashMessage({ type: 'success', text });
        setDialog(null);
        if (selectedOrder && selectedOrder._id === orderId) setSelectedOrder(null);
        if (refreshOrders) refreshOrders();
      } else {
        setFlashMessage({ type: 'error', text: typeof response.data.error === 'string' ? response.data.error : 'Could not update the order' });
      }
    } catch (error) {
      setFlashMessage({ type: 'error', text: apiError(error, 'Could not update the order') });
    } finally {
      setLoading(prev => ({ ...prev, [orderId]: false }));
    }
  };

  return (
    <div className="relative">
      {/* Flash Message */}
      {flashMessage && (
        <div
          className={`mb-3 p-3 rounded-md text-sm ${flashMessage.type === 'success'
            ? 'bg-green-100 text-green-700 border border-green-200'
            : 'bg-red-100 text-red-700 border border-red-200'
          }`}
        >
          <div className="flex items-center">
            <Icon icon={flashMessage.type === 'success' ? 'mdi:check-circle' : 'mdi:alert-circle'} className="mr-2" width="18" />
            {flashMessage.text}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm text-left text-gray-600 bg-white border border-gray-200 shadow-sm rounded-lg">
          <thead className="bg-gray-100 text-xs uppercase text-gray-700">
            <tr>
              <th className="p-2">Order ID</th>
              <th className="p-2">Order Date</th>
              <th className="p-2">Amount</th>
              <th className="p-2">Payment</th>
              <th className="p-2">Items</th>
              <th className="p-2">Customer</th>
              <th className="p-2">Delivery</th>
              <th className="p-2">Status</th>
              <th className="p-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders && orders.length > 0 ? orders.map((order) => (
              <tr key={order._id || order.id} className="border-t border-gray-200 hover:bg-gray-50">
                <td className="p-2">
                  <div className="flex items-center gap-2">
                    <ProductThumb src={order.orderItems?.[0]?.image} />
                    <div className="flex flex-col">
                      <p className="text-xs font-semibold text-gray-800">
                        {order.orderItems?.[0]?.name || 'Product'}
                        {order.orderItems?.length > 1 && <span className="font-normal text-gray-500"> +{order.orderItems.length - 1} more</span>}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="!p-0 text-left text-primary text-xs hover:text-primary-dark hover:underline cursor-pointer"
                      >
                        {order.id}
                      </button>
                    </div>
                  </div>
                </td>
                <td className="p-2 whitespace-nowrap">{order.date}</td>
                <td className="p-2 whitespace-nowrap">{order.amount}</td>
                <td className="p-2">
                  <span className={`px-2 py-1 rounded text-xs ${order.payment === 'COD' ? 'border border-yellow-500 text-yellow-800' : 'border border-blue-500 text-primary'}`}>
                    {order.payment}
                  </span>
                </td>
                <td className="p-2">{order.items}</td>
                <td className="p-2">
                  <p className="text-gray-800">{order.customer.name}</p>
                  {order.customer.pincode && <p className="text-[11px] text-gray-500">PIN {order.customer.pincode}</p>}
                </td>
                <td className="p-2"><DeliveryTypeBadge type={order.deliveryType} /></td>
                <td className="p-2">
                  <div className="flex flex-col items-start gap-1">
                    <span className={`whitespace-nowrap px-2 py-1 border rounded text-xs ${STATUS_TONE[order.status] || 'bg-yellow-50 text-yellow-800 border-yellow-200'}`}>
                      {labelOf(order)}
                    </span>
                    <SlaBadge order={order} />
                  </div>
                </td>
                <td className="p-2">
                  <div className="flex gap-2">
                    <NextStep order={order} busy={!!loading[order._id]} onAction={onAction} />
                  </div>
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan="9" className="text-center py-8">
                  <div className='text-center'>
                    <Icon icon="nonicons:not-found-16" className='text-slate-400 text-center inline' width="48" height="48" />
                  </div>
                  <h2 className="text-base font-medium text-gray-700 mb-1">No orders here</h2>
                  <p className="text-sm text-gray-500">New orders show up as soon as buyers place them.</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Right-side Drawer */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-gray-500/30 z-50" onClick={() => setSelectedOrder(null)}>
          <div className="fixed inset-y-0 right-0 w-full max-w-[400px] bg-gray-50 shadow-lg flex flex-col" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="flex justify-between items-center px-6 py-4 bg-white shadow-sm sticky top-0 z-10">
              <span className="text-sm font-medium text-gray-800">Order Details</span>
              <button type="button" onClick={() => setSelectedOrder(null)} className="text-gray-400 hover:text-gray-600" aria-label="Close">
                <Icon icon="mdi:close" width="20" height="20" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto">
              {/* Order Status */}
              <div className="px-6 py-4 bg-white">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-primary"></div>
                    <div>
                      <p className="text-sm font-medium text-gray-800">Order #{selectedOrder.id}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{selectedOrder.date} · {labelOf(selectedOrder)}</p>
                    </div>
                  </div>
                  <DeliveryTypeBadge type={selectedOrder.deliveryType} />
                </div>
                <p className="mt-3 rounded bg-primary-light px-3 py-2 text-xs text-gray-700">
                  {selectedOrder.deliveryType === 'standard'
                    ? 'The buyer is outside your delivery area. Pack it, then add the courier and tracking ID when it ships.'
                    : 'The buyer is inside your delivery area. Pack it within the ship-by time; a local driver picks it up today.'}
                </p>
                <div className="mt-3"><SlaBadge order={selectedOrder} wide /></div>
              </div>

              <TrackingCard tracking={selectedOrder.tracking} />
              <ReturnCard request={selectedOrder.returnRequest} />

              {(selectedOrder.pickupCode || selectedOrder.driver) && (
                <div className="px-6 pt-4">
                  <h3 className="text-xs font-medium text-gray-500 mb-3">PICKUP</h3>
                  <div className="bg-white rounded p-4 shadow-sm space-y-3">
                    {selectedOrder.pickupCode && (
                      <div>
                        <p className="text-xs text-gray-500">Give this code to the driver at pickup</p>
                        <p className="mt-1 font-mono text-2xl font-semibold tracking-[0.3em] text-gray-900">{selectedOrder.pickupCode}</p>
                      </div>
                    )}
                    {selectedOrder.driver && (
                      <div className="flex items-start gap-3 border-t border-gray-100 pt-3">
                        <Icon icon="mdi:moped-outline" className="text-gray-400 mt-0.5" width="20" />
                        <div className="text-sm">
                          <p className="font-medium text-gray-800">{selectedOrder.driver.name || 'Delivery partner'}</p>
                          {selectedOrder.driver.phone && (
                            <a href={`tel:${selectedOrder.driver.phone}`} className="text-xs text-primary hover:underline">{selectedOrder.driver.phone}</a>
                          )}
                          {selectedOrder.driver.vehicle_number && (
                            <p className="text-xs text-gray-500">{[selectedOrder.driver.vehicle_type, selectedOrder.driver.vehicle_number].filter(Boolean).join(' · ')}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {selectedOrder.rejectReason && ['rejected', 'cancelled'].includes(selectedOrder.status) && (
                <div className="px-6 pt-4">
                  <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {{ buyer: 'Cancelled by the buyer', seller: 'You cancelled it', system: 'Cancelled: not shipped in time', admin: 'Cancelled by Oykloom' }[selectedOrder.cancelledBy] || 'Reason'}: {selectedOrder.rejectReason}
                  </p>
                </div>
              )}
              {selectedOrder.undelivered && selectedOrder.status === 'rto_return' && (
                <div className="px-6 pt-4 space-y-3">
                  <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    Not delivered: {selectedOrder.undelivered.text}.{' '}
                    {selectedOrder.returnedAt
                      ? 'It is back at your store and its stock is on sale again.'
                      : selectedOrder.returnCode
                        ? 'The driver brings it back to you. Check the items, then give the driver the return code below: its stock goes back on sale then.'
                        : 'The driver brings it back to you, and its stock is on sale again.'}
                  </p>
                  {selectedOrder.returnCode && !selectedOrder.returnedAt && (
                    <div className="bg-white rounded p-4 shadow-sm">
                      <p className="text-xs text-gray-500">Give this code to the driver when they hand the items back</p>
                      <p className="mt-1 font-mono text-2xl font-semibold tracking-[0.3em] text-gray-900">{selectedOrder.returnCode}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Products Section */}
              <div className="px-6 py-4">
                <h3 className="text-xs font-medium text-gray-500 mb-4">ORDER ITEMS</h3>
                <div className="space-y-3">
                  {selectedOrder.orderItems && selectedOrder.orderItems.map((item, index) => (
                    <div key={`${item.id}-${index}`} className="flex gap-4 bg-white rounded p-3 shadow-sm">
                      <ProductThumb src={item.image} />
                      <div className="flex-1">
                        <h4 className="text-sm font-medium text-gray-800">{item.name}</h4>
                        <p className="text-xs text-gray-500 mt-1">SKU: {item.id}</p>
                        <div className="flex justify-between items-center mt-2">
                          <span className="text-xs text-gray-500">Qty: {item.quantity}</span>
                          <span className="text-sm font-medium text-primary">{item.price}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <ReviewRequestCard order={selectedOrder} />

              {/* Bill Details */}
              <div className="px-6 py-4">
                <h3 className="text-xs font-medium text-gray-500 mb-4">BILL DETAILS</h3>
                <div className="bg-white rounded p-4 shadow-sm space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Items total</span>
                    <span className="text-gray-800">{selectedOrder.subtotal}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Delivery charge</span>
                    <span className="text-gray-800">{selectedOrder.shipping}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Taxes</span>
                    <span className="text-gray-800">{selectedOrder.tax}</span>
                  </div>
                  {selectedOrder.offer && (
                    <div className="flex justify-between gap-3 text-sm">
                      <span className="text-gray-500">Oykloom offer (paid by Oykloom, not you)</span>
                      <span className="whitespace-nowrap text-gray-800">− {selectedOrder.offer}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Payment</span>
                    <span className="text-gray-800">{selectedOrder.payment === 'COD' ? 'Cash on delivery' : 'Prepaid'}</span>
                  </div>
                  <div className="pt-3 mt-3 border-t border-gray-100">
                    <div className="flex justify-between text-sm font-medium">
                      <span className="text-gray-800">Grand total</span>
                      <span className="text-primary">{selectedOrder.total}</span>
                    </div>
                  </div>
                </div>
              </div>

              <EarningsCard order={selectedOrder} />

              {/* Delivery Details */}
              <div className="px-6 py-4">
                <h3 className="text-xs font-medium text-gray-500 mb-4">DELIVERY DETAILS</h3>
                <div className="bg-white rounded p-4 shadow-sm">
                  <div className="flex gap-3 items-start">
                    <Icon icon="mdi:map-marker-outline" className="text-gray-400 mt-1" width="18" />
                    <div>
                      <p className="text-sm font-medium text-gray-800">{selectedOrder.customer.name}</p>
                      {selectedOrder.customer.shared === 'shipping' ? (
                        <>
                          {selectedOrder.customer.phone && <p className="text-xs text-gray-500 mt-1">{selectedOrder.customer.phone}</p>}
                          <p className="text-xs text-gray-500 mt-1">{selectedOrder.customer.address}</p>
                          <p className="text-[11px] text-gray-400 mt-2">Use these details only to ship this order or collect the return.</p>
                        </>
                      ) : (
                        <>
                          {selectedOrder.customer.pincode && <p className="text-xs text-gray-500 mt-1">PIN {selectedOrder.customer.pincode}</p>}
                          <p className="text-[11px] text-gray-400 mt-2">
                            {selectedOrder.deliveryType === 'standard'
                              ? 'The address and phone show while you ship the order or collect a return.'
                              : 'Oykloom delivers same-day orders, so the address and phone stay private.'}
                            {' '}To talk to the buyer, reply to their complaint in Buyer complaints.
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            {(OPEN_STATUSES.includes(selectedOrder.status) || returnActions(selectedOrder.returnRequest, selectedOrder.status).length > 0) && (
              <div className="px-6 py-4 bg-white shadow-[0_-1px_3px_rgba(0,0,0,0.05)] sticky bottom-0">
                <div className="flex gap-3">
                  <NextStep order={selectedOrder} busy={!!loading[selectedOrder._id]} onAction={onAction} wide />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {dialog && (
        <ActionDialog
          kind={dialog.kind}
          order={dialog.order}
          busy={!!loading[dialog.order._id]}
          onClose={() => setDialog(null)}
          onSubmit={(extra) => processOrder(dialog.order, dialog.kind, extra)}
        />
      )}
    </div>
  );
}

OrderTable.propTypes = {
  orders: PropTypes.array.isRequired,
  refreshOrders: PropTypes.func,
};
