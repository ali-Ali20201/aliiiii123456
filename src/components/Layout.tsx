import React, { useEffect, useState } from "react";
import { Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ShoppingBag,
  CreditCard,
  ListOrdered,
  Settings,
  LogOut,
  PackagePlus,
  LayoutDashboard,
  Menu,
  X,
  Store,
  HelpCircle,
  Gift,
  Phone,
  Mail,
  Copy,
  Check,
  Users as UsersIcon
} from "lucide-react";

import { useSocket } from "../hooks/useSocket";
import Auth from "./Auth";

export default function Layout() {
  const { user, logout, updateCurrency, setUser } = useAuth();
  const socket = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [appPaused, setAppPaused] = useState(false);
  const [appPausedMessage, setAppPausedMessage] = useState("");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [notifications, setNotifications] = useState({ orders: 0, recharges: 0 });
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    if (user?.a_code) {
      navigator.clipboard.writeText(user.a_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch settings');
        return res.json();
      })
      .then((data) => {
        setAppPaused(data.app_paused === "true");
        setAppPausedMessage(data.app_paused_message || "التطبيق متوقف حالياً للصيانة، يرجى العودة لاحقاً.");
      })
      .catch(console.error);
  }, []);

  // WebSocket for real-time updates
  useEffect(() => {
    if (socket && user) {
      socket.on('balance_updated', ({ userId, newBalance }: { userId: number, newBalance: number }) => {
        if (userId === user.id) {
          const updatedUser = { ...user, balance: newBalance };
          setUser(updatedUser);
          localStorage.setItem("user", JSON.stringify(updatedUser));
        }
      });

      socket.on('order_created', () => {
        if (user.role === 'admin') {
          fetchNotifications();
        }
      });

      socket.on('recharge_requested', () => {
        if (user.role === 'admin') {
          fetchNotifications();
        }
      });

      socket.on('order_updated', ({ userId }: { userId: number }) => {
        if (userId === user.id || user.role === 'admin') {
          fetchNotifications();
        }
      });

      socket.on('recharge_updated', ({ userId }: { userId: number }) => {
        if (userId === user.id || user.role === 'admin') {
          fetchNotifications();
        }
      });

      return () => {
        socket.off('balance_updated');
        socket.off('order_created');
        socket.off('recharge_requested');
        socket.off('order_updated');
        socket.off('recharge_updated');
      };
    }
  }, [socket, user]);

  const fetchNotifications = () => {
    if (!user) return;
    fetch(`/api/notifications/${user.id}`)
      .then((res) => {
        if (!res.ok) return;
        return res.json();
      })
      .then((data) => {
        if (data && !data.error) {
          setNotifications({ orders: data.orders, recharges: data.recharges });
        }
      })
      .catch(console.error);
  };

  // Poll for notifications as fallback
  useEffect(() => {
    if (!user) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000); // Poll every 30 seconds as fallback
    
    const handleRefresh = () => fetchNotifications();
    window.addEventListener('refreshNotifications', handleRefresh);

    return () => {
      clearInterval(interval);
      window.removeEventListener('refreshNotifications', handleRefresh);
    };
  }, [user]);

  // Close menu when route changes
  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4" dir="rtl">
        <Auth />
      </div>
    );
  }

  const adminLinks = [
    { to: "/admin", icon: <LayoutDashboard className="w-5 h-5 ml-3" />, text: "لوحة التحكم" },
    { to: "/admin/products", icon: <PackagePlus className="w-5 h-5 ml-3" />, text: "المنتجات" },
    { to: "/admin/categories", icon: <ShoppingBag className="w-5 h-5 ml-3" />, text: "الأقسام" },
    { to: "/admin/recharges", icon: <CreditCard className="w-5 h-5 ml-3" />, text: "طلبات الشحن", badge: notifications.recharges },
    { to: "/admin/orders", icon: <ListOrdered className="w-5 h-5 ml-3" />, text: "الطلبات", badge: notifications.orders },
    { to: "/admin/promo-codes", icon: <Gift className="w-5 h-5 ml-3" />, text: "الشحن والسحب وأكواد الإحالة" },
    { to: "/instructions", icon: <HelpCircle className="w-5 h-5 ml-3" />, text: "التعليمات" },
    { to: "/contact-us", icon: <Phone className="w-5 h-5 ml-3" />, text: "اتصل بنا" },
    { to: "/admin/settings", icon: <Settings className="w-5 h-5 ml-3" />, text: "الإعدادات" },
    { to: "/admin/messages", icon: <Mail className="w-5 h-5 ml-3" />, text: "إرسال رسالة" },
    { to: "/admin/balance", icon: <CreditCard className="w-5 h-5 ml-3" />, text: "إدارة الرصيد" },
    { to: "/admin/users", icon: <UsersIcon className="w-5 h-5 ml-3" />, text: "المستخدمين" },
  ];

  const userLinks = [
    { to: "/", icon: <Store className="w-5 h-5 ml-3" />, text: "المنتجات" },
    { to: "/recharge", icon: <CreditCard className="w-5 h-5 ml-3" />, text: "شحن الرصيد" },
    { to: "/orders", icon: <ListOrdered className="w-5 h-5 ml-3" />, text: "طلباتي", badge: notifications.orders + notifications.recharges },
    { to: "/promo-codes", icon: <Gift className="w-5 h-5 ml-3" />, text: "أكواد الإحالة" },
    { to: "/mail", icon: <Mail className="w-5 h-5 ml-3" />, text: "البريد" },
    { to: "/instructions", icon: <HelpCircle className="w-5 h-5 ml-3" />, text: "التعليمات" },
    { to: "/contact-us", icon: <Phone className="w-5 h-5 ml-3" />, text: "اتصل بنا" },
  ];

  const links = user.role === "admin" ? adminLinks : userLinks;
  const totalNotifications = notifications.orders + notifications.recharges;

  const handleLogoutConfirm = () => {
    logout();
    navigate("/");
    setShowLogoutConfirm(false);
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col" dir="rtl">
      {/* Top Navigation Bar */}
      <nav className="bg-white shadow-sm relative z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            {/* Hamburger Menu Button (Right side in RTL) */}
            <div className="flex items-center">
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="p-2 rounded-md text-gray-600 hover:text-gray-900 hover:bg-gray-100 focus:outline-none relative"
              >
                {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                {!isMenuOpen && totalNotifications > 0 && (
                  <span className="absolute top-1 right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 border-2 border-white"></span>
                  </span>
                )}
              </button>
              <span className="text-xl font-bold text-indigo-600 mr-4">علي كاش</span>
            </div>

            {/* Balance Display (Left side in RTL) */}
            <div className="flex items-center">
              <div className="text-base sm:text-lg text-gray-700 flex items-center bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
                <span className="hidden sm:inline ml-2">الرصيد:</span>
                <span className="font-bold text-green-600 text-lg sm:text-xl">
                  {user.balance} {user.preferred_currency}
                </span>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Side Drawer Menu */}
      {isMenuOpen && (
        <div className="fixed inset-0 z-40 flex">
          {/* Overlay */}
          <div 
            className="fixed inset-0 bg-gray-600 bg-opacity-50 transition-opacity" 
            onClick={() => setIsMenuOpen(false)}
          ></div>

          {/* Drawer */}
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-white shadow-xl">
            <div className="pt-5 pb-4 px-4 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold text-indigo-600">القائمة</span>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="mt-4 flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-lg">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                </div>
                <div className="mr-3 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <div className="text-base font-medium text-gray-800 truncate max-w-full">{user.name}</div>
                    {user.a_code && (
                      <div className="flex items-center gap-1.5 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100 flex-shrink-0">
                        <span className="text-xs font-mono font-bold text-indigo-700">{user.a_code}</span>
                        <button 
                          onClick={handleCopyCode}
                          className="text-indigo-400 hover:text-indigo-600 transition-colors"
                          title="نسخ الكود"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="text-sm font-medium text-gray-500 truncate">{user.email}</div>
                </div>
              </div>
            </div>

            <div className="flex-1 h-0 overflow-y-auto">
              <nav className="px-2 py-4 space-y-1">
                <div className="px-2 py-2 text-sm font-medium text-gray-500">تحديد العملة</div>
                <div className="flex items-center gap-2 px-2 pb-4">
                  <button
                    onClick={() => updateCurrency('$')}
                    className={`flex-1 py-2 rounded-md font-bold ${user.preferred_currency === '$' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                  >
                    $
                  </button>
                  <button
                    onClick={() => updateCurrency('SYR')}
                    className={`flex-1 py-2 rounded-md font-bold ${user.preferred_currency === 'SYR' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                  >
                    SYR
                  </button>
                  <button
                    onClick={() => updateCurrency('TRY')}
                    className={`flex-1 py-2 rounded-md font-bold ${user.preferred_currency === 'TRY' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                  >
                    TRY
                  </button>
                </div>
                {links.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    className={`group flex items-center justify-between px-2 py-3 text-base font-medium rounded-md ${
                      location.pathname === link.to
                        ? "bg-indigo-50 text-indigo-600"
                        : "text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                  >
                    <div className="flex items-center">
                      {link.icon}
                      {link.text}
                    </div>
                    {link.badge ? (
                      <span className="inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-red-100 bg-red-600 rounded-full">
                        {link.badge}
                      </span>
                    ) : null}
                  </Link>
                ))}
              </nav>
            </div>

            <div className="p-4 border-t border-gray-200">
              <button
                onClick={() => {
                  setIsMenuOpen(false);
                  setShowLogoutConfirm(true);
                }}
                className="w-full flex items-center justify-center px-4 py-3 border border-transparent rounded-md shadow-sm text-base font-medium text-white bg-red-600 hover:bg-red-700"
              >
                <LogOut className="w-5 h-5 ml-2" />
                تسجيل الخروج
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4"
          onClick={() => setShowLogoutConfirm(false)}
        >
          <div 
            className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <LogOut className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">تسجيل الخروج</h3>
            <p className="text-gray-600 mb-6">هل تريد فعلاً الخروج من الحساب؟</p>
            <div className="flex space-x-3 space-x-reverse">
              <button
                onClick={handleLogoutConfirm}
                className="flex-1 bg-red-600 text-white py-2 px-4 rounded-lg hover:bg-red-700 font-medium transition-colors"
              >
                نعم
              </button>
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 bg-gray-100 text-gray-800 py-2 px-4 rounded-lg hover:bg-gray-200 font-medium transition-colors"
              >
                لا
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto py-6 px-4 sm:px-6 lg:px-8 relative pb-24 md:pb-6">
        {appPaused && user.role !== "admin" && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/80 backdrop-blur-sm">
            <div className="bg-white p-8 rounded-2xl shadow-2xl max-w-md w-full text-center mx-4">
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">تنبيه</h2>
              <p className="text-gray-600 text-lg leading-relaxed mb-8">
                {appPausedMessage}
              </p>
            </div>
          </div>
        )}
        <Outlet />
      </main>

      {/* Bottom Navigation for Mobile */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-30 pb-safe">
        <div className="flex justify-around items-center h-16">
          {links.slice(0, 4).map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`flex flex-col items-center justify-center w-full h-full space-y-1 relative ${
                location.pathname === link.to
                  ? "text-indigo-600"
                  : "text-gray-500 hover:text-gray-900"
              }`}
            >
              <div className="relative">
                {React.cloneElement(link.icon as React.ReactElement, { className: "w-6 h-6 ml-0" })}
                {link.badge ? (
                  <span className="absolute -top-1 -right-2 flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold leading-none text-white bg-red-600 rounded-full">
                    {link.badge}
                  </span>
                ) : null}
              </div>
              <span className="text-[10px] font-medium">{link.text}</span>
            </Link>
          ))}
          <button
            onClick={() => setIsMenuOpen(true)}
            className="flex flex-col items-center justify-center w-full h-full space-y-1 text-gray-500 hover:text-gray-900"
          >
            <Menu className="w-6 h-6" />
            <span className="text-[10px] font-medium">المزيد</span>
          </button>
        </div>
      </div>
    </div>
  );
}
