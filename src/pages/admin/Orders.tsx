import React, { useEffect, useState } from "react";
import { ListOrdered, CheckCircle, XCircle } from "lucide-react";
import { format } from "date-fns";
import { useSocket } from "../../hooks/useSocket";

export default function AdminOrders() {
  const [orders, setOrders] = useState<any[]>([]);
  const socket = useSocket();

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    if (socket) {
      socket.on('order_created', fetchOrders);
      return () => {
        socket.off('order_created', fetchOrders);
      };
    }
  }, [socket]);

  const fetchOrders = () => {
    fetch("/api/orders")
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch orders');
        return res.json();
      })
      .then(setOrders)
      .catch(console.error);
  };

  const handleAction = async (id: number, status: "accepted" | "rejected") => {
    try {
      const res = await fetch(`/api/orders/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        fetchOrders();
        window.dispatchEvent(new Event('refreshNotifications'));
      } else {
        alert("حدث خطأ أثناء تحديث حالة الطلب");
      }
    } catch (err) {
      alert("حدث خطأ في الاتصال");
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
        <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center">
          <ListOrdered className="w-6 h-6 ml-2 text-indigo-600" />
          طلبات الشراء
        </h1>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  اسم المستخدم
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  التاريخ
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  المنتج
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الهاتف / ID
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  الحالة
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  إجراءات
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    <div>{order.user_name}</div>
                    {order.user_a_code && (
                      <div className="text-xs text-indigo-600 font-mono mt-1">{order.user_a_code}</div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {format(new Date(order.created_at), "yyyy-MM-dd HH:mm")}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 flex items-center">
                    <img
                      src={order.product_image}
                      alt={order.product_name}
                      className="w-8 h-8 rounded-md object-cover ml-2"
                      referrerPolicy="no-referrer"
                    />
                    {order.product_name}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {order.phone_or_id}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {order.status === "pending" && (
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">
                        قيد الانتظار
                      </span>
                    )}
                    {order.status === "accepted" && (
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                        مقبول
                      </span>
                    )}
                    {order.status === "rejected" && (
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                        مرفوض
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    {order.status === "pending" && (
                      <div className="flex space-x-2 space-x-reverse">
                        <button
                          onClick={() => handleAction(order.id, "accepted")}
                          className="text-green-600 hover:text-green-900 flex items-center"
                        >
                          <CheckCircle className="w-5 h-5 ml-1" /> قبول
                        </button>
                        <button
                          onClick={() => handleAction(order.id, "rejected")}
                          className="text-red-600 hover:text-red-900 flex items-center"
                        >
                          <XCircle className="w-5 h-5 ml-1" /> رفض
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-4 text-center text-gray-500"
                  >
                    لا توجد طلبات شراء
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
