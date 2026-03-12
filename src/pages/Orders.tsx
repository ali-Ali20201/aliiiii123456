import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { format } from "date-fns";
import { useSocket } from "../hooks/useSocket";

export default function Orders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [recharges, setRecharges] = useState<any[]>([]);
  const socket = useSocket();

  useEffect(() => {
    if (!user) return;

    const fetchData = () => {
      fetch(`/api/orders?user_id=${user.id}`)
        .then((res) => {
          if (!res.ok) throw new Error('Failed to fetch orders');
          return res.json();
        })
        .then(setOrders)
        .catch(console.error);

      fetch(`/api/recharge?user_id=${user.id}`)
        .then((res) => {
          if (!res.ok) throw new Error('Failed to fetch recharges');
          return res.json();
        })
        .then(setRecharges)
        .catch(console.error);

      // Mark notifications as read
      fetch('/api/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id })
      })
      .then(() => {
        window.dispatchEvent(new Event('refreshNotifications'));
      })
      .catch(console.error);
    };

    fetchData();

    if (socket) {
      const handleOrderUpdate = (data: any) => {
        if (data.userId === user.id) fetchData();
      };
      const handleRechargeUpdate = (data: any) => {
        if (data.userId === user.id) fetchData();
      };

      socket.on('order_updated', handleOrderUpdate);
      socket.on('recharge_updated', handleRechargeUpdate);
      socket.on('order_created', () => fetchData());
      socket.on('recharge_requested', () => fetchData());

      return () => {
        socket.off('order_updated', handleOrderUpdate);
        socket.off('recharge_updated', handleRechargeUpdate);
        socket.off('order_created');
        socket.off('recharge_requested');
      };
    }
  }, [user, socket]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "accepted":
        return (
          <span className="px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">
            مقبول
          </span>
        );
      case "rejected":
        return (
          <span className="px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800">
            مرفوض
          </span>
        );
      default:
        return (
          <span className="px-2 py-1 text-xs font-semibold rounded-full bg-yellow-100 text-yellow-800">
            قيد الانتظار
          </span>
        );
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-4">طلبات الشراء</h2>
        <div className="bg-white shadow overflow-hidden sm:rounded-md">
          <ul className="divide-y divide-gray-200">
            {orders.length === 0 ? (
              <li className="p-4 text-gray-500 text-center">
                لا توجد طلبات شراء
              </li>
            ) : (
              orders.map((order) => (
                <li
                  key={order.id}
                  className="p-4 flex items-center justify-between"
                >
                  <div className="flex items-center">
                    <img
                      src={order.product_image}
                      alt={order.product_name}
                      className="w-12 h-12 rounded-md object-cover ml-4"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {order.product_name}
                      </p>
                      <p className="text-sm text-gray-500">
                        التاريخ:{" "}
                        {format(new Date(order.created_at), "yyyy-MM-dd HH:mm")}{" "}
                        | الهاتف/ID: {order.phone_or_id}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-4 space-x-reverse">
                    <span className="text-sm font-bold text-indigo-600">
                      {order.product_price}
                    </span>
                    {getStatusBadge(order.status)}
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>

      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-4">طلبات الشحن</h2>
        <div className="bg-white shadow overflow-hidden sm:rounded-md">
          <ul className="divide-y divide-gray-200">
            {recharges.length === 0 ? (
              <li className="p-4 text-gray-500 text-center">
                لا توجد طلبات شحن
              </li>
            ) : (
              recharges.map((req) => (
                <li
                  key={req.id}
                  className={`p-4 flex items-center justify-between ${
                    req.transaction_number === 'سحب من قبل المسؤول' ? 'bg-red-50' : 
                    req.transaction_number === 'إيداع من قبل المسؤول' ? 'bg-green-50' : ''
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {req.transaction_number === 'سحب من قبل المسؤول' || req.transaction_number === 'إيداع من قبل المسؤول' 
                        ? req.transaction_number 
                        : `رقم العملية: ${req.transaction_number}`}
                    </p>
                    <p className="text-sm text-gray-500">
                      التاريخ:{" "}
                      {format(new Date(req.created_at), "yyyy-MM-dd HH:mm")}
                    </p>
                  </div>
                  <div className="flex items-center space-x-4 space-x-reverse">
                    <span className={`text-sm font-bold ${
                      req.transaction_number === 'سحب من قبل المسؤول' ? 'text-red-600' : 'text-indigo-600'
                    }`}>
                      {req.transaction_number === 'سحب من قبل المسؤول' ? '-' : '+'}{req.amount} {req.currency}
                    </span>
                    {getStatusBadge(req.status)}
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
