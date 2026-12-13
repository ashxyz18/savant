'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import api from '../../lib/api';
import { formatBDT } from '../../lib/format';
import { 
  User, Package, Settings, LogOut, Edit, 
  Calendar, MapPin, CreditCard, Truck, CheckCircle, Clock, XCircle, X 
} from 'lucide-react';

const STATUS_CONFIG = {
  pending: { label: 'Pending', color: 'bg-yellow-100 text-yellow-800', icon: Clock },
  processing: { label: 'Processing', color: 'bg-blue-100 text-blue-800', icon: Clock },
  shipped: { label: 'Shipped', color: 'bg-purple-100 text-purple-800', icon: Truck },
  delivered: { label: 'Delivered', color: 'bg-green-100 text-green-800', icon: CheckCircle },
  cancelled: { label: 'Cancelled', color: 'bg-red-100 text-red-800', icon: XCircle },
};

export default function AccountPage() {
  const router = useRouter();
  const { user, logout, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('profile');
  const [editProfile, setEditProfile] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: '',
    email: '',
    phone: '',
  });
  const addPhone =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('addPhone') === '1';

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
      });
      // Social login redirects here when the user has no phone yet.
      if (addPhone && !user.phone) {
        setEditProfile(true);
        router.replace('/account');
      }
      loadOrders();
    }
  }, [user]);

  const loadOrders = async () => {
    try {
      setOrdersLoading(true);
      const data = await api.getMyOrders({ limit: 10 });
      setOrders(data.orders || []);
    } catch (error) {
      toast.error('Failed to load orders');
    } finally {
      setOrdersLoading(false);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    try {
      const updated = await api.updateProfile(profileForm);
      toast.success('Profile updated successfully');
      setEditProfile(false);
    } catch (error) {
      toast.error(error.message || 'Failed to update profile');
    }
  };

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully');
    router.push('/');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-900 mx-auto"></div>
          <p className="mt-4 text-neutral-600">Loading account...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-ivory py-8">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar */}
          <div className="lg:w-1/4">
            <div className="bg-white  rounded-3xl shadow-warm-sm p-6 mb-6">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-16 h-16 bg-sand-200/70 rounded-full flex items-center justify-center">
                  <User className="w-8 h-8 text-primary-900" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-medium text-ink">{user.name}</h2>
                  <p className="text-neutral-500 text-sm">{user.email}</p>
                  <p className="text-xs text-neutral-400 mt-1">
                    {user.role === 'admin' ? 'Administrator' : 'Customer'}
                  </p>
                </div>
              </div>

              <nav className="space-y-2">
                <button
                  onClick={() => setActiveTab('profile')}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${activeTab === 'profile' ? 'bg-primary-50 text-primary-700' : 'text-neutral-700 hover:bg-sand-100'}`}
                >
                  <User size={18} />
                  <span className="font-medium">Profile</span>
                </button>
                <button
                  onClick={() => setActiveTab('orders')}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${activeTab === 'orders' ? 'bg-primary-50 text-primary-700' : 'text-neutral-700 hover:bg-sand-100'}`}
                >
                  <Package size={18} />
                  <span className="font-medium">My Orders</span>
                  {orders.length > 0 && (
                    <span className="ml-auto bg-primary-100 text-primary-700 text-xs font-semibold px-2 py-1 rounded-full">
                      {orders.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('settings')}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${activeTab === 'settings' ? 'bg-primary-50 text-primary-700' : 'text-neutral-700 hover:bg-sand-100'}`}
                >
                  <Settings size={18} />
                  <span className="font-medium">Settings</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut size={18} />
                  <span className="font-medium">Log Out</span>
                </button>
              </nav>
            </div>

            <div className="bg-white  rounded-3xl shadow-warm-sm p-6">
              <h3 className="font-semibold text-ink mb-4">Account Stats</h3>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-neutral-600">Total Orders</span>
                  <span className="font-semibold">{orders.length}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-neutral-600">Member Since</span>
                  <span className="font-semibold">
                    {new Date(user.createdAt || Date.now()).toLocaleDateString('en-US', {
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                {user.role === 'admin' && (
                  <a
                    href="/admin"
                    className="block mt-4 w-full py-2 bg-primary-900 text-white text-center rounded-lg font-medium hover:bg-primary-800 transition-colors"
                  >
                    Go to Admin Panel
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="lg:w-3/4">
            {activeTab === 'profile' && (
              <div className="bg-white  rounded-3xl shadow-warm-sm p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="font-display text-3xl font-medium text-ink">Profile Information</h2>
                  <button
                    onClick={() => setEditProfile(!editProfile)}
                    className="flex items-center gap-2 px-4 py-2 bg-sand-100 text-primary-900 rounded-full hover:bg-sand-200 transition-colors"
                  >
                    <Edit size={16} />
                    {editProfile ? 'Cancel' : 'Edit Profile'}
                  </button>
                </div>

                {editProfile ? (
                  <>
                    {addPhone && !user.phone && (
                      <div className="mb-6 p-4 bg-primary-50 border border-primary-200 rounded-lg text-sm text-primary-700">
                        Please add your phone number to complete your account setup.
                      </div>
                    )}
                    <form onSubmit={handleUpdateProfile} className="space-y-6">
                    <div className="grid md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                          Full Name
                        </label>
                        <input
                          type="text"
                          value={profileForm.name}
                          onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                          className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary-700/30 focus:border-primary-700"
                          placeholder="Arif Rahman"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                          Email Address
                        </label>
                        <input
                          type="email"
                          value={profileForm.email}
                          disabled
                          className="w-full px-4 py-3 border border-neutral-300 rounded-lg bg-ivory text-neutral-500"
                        />
                        <p className="text-xs text-neutral-500 mt-1">Email cannot be changed</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          value={profileForm.phone}
                          onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                          className="w-full px-4 py-3 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary-700/30 focus:border-primary-700"
                          placeholder="01XXXXXXXXX"
                        />
                      </div>
                    </div>
                    <div className="flex gap-4">
                      <button
                        type="submit"
                        className="px-6 py-3 bg-primary-900 text-white rounded-lg font-semibold hover:bg-primary-800 transition-colors"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditProfile(false)}
                        className="px-6 py-3 border border-neutral-300 text-neutral-700 rounded-lg font-semibold hover:bg-ivory transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                  </>
                ) : (
                  <div className="space-y-6">
                    <div className="grid md:grid-cols-2 gap-6">
                      <div className="p-4 border border-neutral-200 rounded-lg">
                        <div className="flex items-center gap-3 mb-2">
                          <User className="text-neutral-400" size={20} />
                          <h3 className="font-medium text-ink">Personal Details</h3>
                        </div>
                        <p className="text-neutral-600">{user.name}</p>
                        <p className="text-neutral-500 text-sm mt-1">{user.email}</p>
                        {user.phone && <p className="text-neutral-500 text-sm mt-1">{user.phone}</p>}
                      </div>
                      <div className="p-4 border border-neutral-200 rounded-lg">
                        <div className="flex items-center gap-3 mb-2">
                          <Calendar className="text-neutral-400" size={20} />
                          <h3 className="font-medium text-ink">Member Since</h3>
                        </div>
                        <p className="text-neutral-600">
                          {new Date(user.createdAt || Date.now()).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-lg">
                      <div className="flex items-center gap-3 mb-2">
                        <MapPin className="text-neutral-400" size={20} />
                        <h3 className="font-medium text-ink">Default Shipping Address</h3>
                      </div>
                      <p className="text-neutral-600">No default address set</p>
                      <button className="mt-3 text-primary-900 hover:text-primary-800 font-medium">
                        Add a shipping address
                      </button>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-lg">
                      <div className="flex items-center gap-3 mb-2">
                        <CreditCard className="text-neutral-400" size={20} />
                        <h3 className="font-medium text-ink">Payment Methods</h3>
                      </div>
                      <p className="text-neutral-600">No saved payment methods</p>
                      <button className="mt-3 text-primary-900 hover:text-primary-800 font-medium">
                        Add a payment method
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'orders' && (
              <div className="bg-white  rounded-3xl shadow-warm-sm p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="font-display text-3xl font-medium text-ink">My Orders</h2>
                  <button
                    onClick={loadOrders}
                    className="px-4 py-2 border border-neutral-300 text-neutral-700 rounded-lg hover:bg-ivory transition-colors"
                  >
                    Refresh
                  </button>
                </div>

                {ordersLoading ? (
                  <div className="flex justify-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-900"></div>
                  </div>
                ) : orders.length === 0 ? (
                  <div className="text-center py-12">
                    <Package className="w-16 h-16 text-neutral-300 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-ink mb-2">No orders yet</h3>
                    <p className="text-neutral-600 mb-6">Your order history will appear here.</p>
                    <button
                      onClick={() => router.push('/')}
                      className="px-6 py-3 bg-primary-900 text-white rounded-lg font-semibold hover:bg-primary-800 transition-colors"
                    >
                      Start Shopping
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-neutral-200">
                          <th className="text-left py-3 px-4 text-sm font-medium text-neutral-700">Order #</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-neutral-700">Date</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-neutral-700">Items</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-neutral-700">Total</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-neutral-700">Status</th>
                          <th className="text-left py-3 px-4 text-sm font-medium text-neutral-700">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.map((order) => {
                          const StatusIcon = STATUS_CONFIG[order.status]?.icon || Clock;
                          return (
                            <tr key={order._id} className="border-b border-neutral-200 hover:bg-ivory">
                              <td className="py-4 px-4">
                                <div className="font-medium text-ink">{order.orderNumber}</div>
                              </td>
                              <td className="py-4 px-4">
                                <div className="text-neutral-600">
                                  {new Date(order.createdAt).toLocaleDateString()}
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <div className="text-neutral-600">
                                  {order.items?.length || 0} item{order.items?.length !== 1 ? 's' : ''}
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <div className="font-semibold text-ink">
                                  {formatBDT(order.total) || '৳0.00'}
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <div className="flex items-center gap-2">
                                  <div
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${STATUS_CONFIG[order.status]?.color || 'bg-sand-100 text-ink'}`}
                                  >
                                    <StatusIcon size={12} />
                                    {STATUS_CONFIG[order.status]?.label || order.status}
                                  </div>
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                 <button
                                   onClick={() => { setSelectedOrder(order); setShowOrderModal(true); }}
                                   className="text-primary-900 hover:text-primary-800 font-medium text-sm hover:underline"
                                 >
                                   View Details
                                 </button>
                               </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="bg-white  rounded-3xl shadow-warm-sm p-6">
                <h2 className="font-display text-3xl font-medium text-ink mb-6">Account Settings</h2>
                <div className="space-y-8">
                  <div>
                    <h3 className="text-lg font-semibold text-ink mb-4">Notifications</h3>
                    <div className="space-y-4">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input type="checkbox" className="rounded border-neutral-300 text-primary-900 focus:ring-primary-700/30" defaultChecked />
                        <span className="text-neutral-700">Email notifications for orders</span>
                      </label>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input type="checkbox" className="rounded border-neutral-300 text-primary-900 focus:ring-primary-700/30" defaultChecked />
                        <span className="text-neutral-700">Promotional emails</span>
                      </label>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input type="checkbox" className="rounded border-neutral-300 text-primary-900 focus:ring-primary-700/30" defaultChecked />
                        <span className="text-neutral-700">Order status updates</span>
                      </label>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-ink mb-4">Privacy</h3>
                    <div className="space-y-4">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input type="checkbox" className="rounded border-neutral-300 text-primary-900 focus:ring-primary-700/30" defaultChecked />
                        <span className="text-neutral-700">Share profile with sellers</span>
                      </label>
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input type="checkbox" className="rounded border-neutral-300 text-primary-900 focus:ring-primary-700/30" />
                        <span className="text-neutral-700">Show purchase history</span>
                      </label>
                    </div>
                  </div>
                  <div className="pt-4 border-t">
                    <button
                      onClick={handleLogout}
                      className="flex items-center gap-2 text-red-600 hover:text-red-700 font-medium"
                    >
                      <LogOut size={18} />
                      Sign Out
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

       {/* Order Details Modal */}
       {showOrderModal && selectedOrder && (
         <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
           <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowOrderModal(false)} />
           <div className="relative bg-white  rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 border border-neutral-200 z-10">
             <div className="flex items-center justify-between pb-4 border-b border-neutral-200 mb-6">
               <div>
                 <h2 className="font-display text-2xl font-medium text-ink">Order Details</h2>
                 <p className="text-sm text-neutral-500 font-mono mt-0.5">{selectedOrder.orderNumber}</p>
               </div>
               <button
                 onClick={() => setShowOrderModal(false)}
                 className="w-9 h-9 bg-sand-100 hover:bg-sand-200 rounded-full flex items-center justify-center text-neutral-500 transition-colors"
               >
                 <X className="w-4 h-4" />
               </button>
             </div>

             {/* Order summary info */}
             <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
               <div className="bg-ivory rounded-xl p-3.5 border border-neutral-200">
                 <p className="text-xs text-neutral-500 mb-1">Status</p>
                 <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_CONFIG[selectedOrder.status]?.color || 'bg-sand-100 text-ink'}`}>
                   {STATUS_CONFIG[selectedOrder.status]?.label || selectedOrder.status}
                 </span>
               </div>
               <div className="bg-ivory rounded-xl p-3.5 border border-neutral-200">
                 <p className="text-xs text-neutral-500 mb-1">Payment</p>
                 <p className="text-sm font-semibold text-ink capitalize">{selectedOrder.paymentMethod || 'Card'}</p>
               </div>
               <div className="bg-ivory rounded-xl p-3.5 border border-neutral-200 col-span-2 sm:col-span-1">
                 <p className="text-xs text-neutral-500 mb-1">Date</p>
                 <p className="text-sm font-semibold text-ink">{new Date(selectedOrder.createdAt).toLocaleDateString()}</p>
               </div>
             </div>

             {/* Delivery Address */}
             {selectedOrder.shippingAddress && (
               <div className="bg-ivory rounded-xl p-4 border border-neutral-200 mb-6">
                 <h3 className="text-sm font-bold text-ink mb-2">Delivery Address</h3>
                 <p className="text-sm text-ink font-medium">{selectedOrder.shippingAddress.firstName} {selectedOrder.shippingAddress.lastName}</p>
                 <p className="text-xs text-neutral-600 mt-0.5">{selectedOrder.shippingAddress.address}, {selectedOrder.shippingAddress.city} {selectedOrder.shippingAddress.zipCode}</p>
                 <p className="text-xs text-neutral-600 mt-0.5">Phone: {selectedOrder.shippingAddress.phone} | Email: {selectedOrder.shippingAddress.email}</p>
               </div>
             )}

             {/* Product Items list */}
             <div className="mb-6">
               <h3 className="text-sm font-bold text-ink mb-3">Products in Order ({selectedOrder.items?.length || 0})</h3>
               <div className="space-y-3">
                 {selectedOrder.items?.map((item, idx) => {
                   const img = item.image || item.images?.[0] || item.productDetails?.images?.[0] || item.product?.images?.[0];
                   const imgUrl = img ? (img.startsWith('http') ? img : (process.env.NEXT_PUBLIC_API_URL || 'https://api.savant.com/api').replace('/api', '') + (img.startsWith('/') ? img : `/${img}`)) : null;
                   const sku = item.sku || item.productDetails?.sku || item.product?.sku;
                   const size = item.selectedSize || item.size;
                   const color = item.selectedColor || item.color;
                   return (
                     <div key={idx} className="flex items-center justify-between p-3 bg-ivory rounded-xl border border-neutral-200">
                       <div className="flex items-center gap-3">
                         <div className="w-14 h-14 bg-sand-200 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center border border-neutral-200">
                           {imgUrl ? (
                             <img src={imgUrl} alt={item.name} className="w-full h-full object-contain" />
                           ) : (
                             <span className="text-base font-bold text-neutral-400">{item.name?.charAt(0) || 'P'}</span>
                           )}
                         </div>
                         <div>
                           <div className="flex items-center gap-2 flex-wrap">
                             <p className="text-sm font-semibold text-ink">{item.name || 'Product'}</p>
                             {sku && (
                               <span className="px-1.5 py-0.5 rounded bg-primary-50 text-primary-700 border border-primary-200 text-xs font-mono font-medium">
                                 SKU: {sku}
                               </span>
                             )}
                           </div>
                           <div className="flex items-center gap-2 mt-1 flex-wrap">
                             <span className="text-xs text-neutral-500 font-mono">Qty: {item.quantity}</span>
                             {size && (
                               <span className="px-2 py-0.5 rounded bg-white  text-neutral-700 text-xs font-medium border border-neutral-200">
                                 Size: {size}
                               </span>
                             )}
                             {color && (
                               <span className="px-2 py-0.5 rounded bg-white  text-neutral-700 text-xs font-medium border border-neutral-200">
                                 Color: {color}
                               </span>
                             )}
                           </div>
                         </div>
                       </div>
                       <div className="text-right">
                         <p className="text-sm font-bold text-ink">{formatBDT(item.price * item.quantity)}</p>
                         <p className="text-[11px] text-neutral-500">({formatBDT(item.price)} each)</p>
                       </div>
                     </div>
                   );
                 })}
               </div>
             </div>

             {/* Order Breakdown */}
             <div className="border-t border-neutral-200 pt-4 space-y-2 text-sm">
               <div className="flex justify-between text-neutral-600">
                 <span>Subtotal</span>
                 <span>{formatBDT(selectedOrder.subtotal)}</span>
               </div>
               <div className="flex justify-between text-neutral-600">
                 <span>Shipping</span>
                 <span>{selectedOrder.shippingCost === 0 ? 'Free' : formatBDT(selectedOrder.shippingCost)}</span>
               </div>
               <div className="flex justify-between text-neutral-600">
                 <span>Tax</span>
                 <span>{formatBDT(selectedOrder.tax)}</span>
               </div>
               <div className="flex justify-between font-bold text-base text-ink pt-2 border-t border-neutral-200">
                 <span>Total Amount</span>
                 <span className="text-primary-700">{formatBDT(selectedOrder.total)}</span>
               </div>
             </div>
           </div>
         </div>
       )}
    </div>
  );
}