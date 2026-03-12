import React, { useEffect, useState } from "react";
import { CreditCard, CheckCircle, XCircle } from "lucide-react";
import { format } from "date-fns";
import { useSocket } from "../../hooks/useSocket";

export default function Recharges() {
  const [requests, setRequests] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({ syp_rate: "15000", try_rate: "32" });
  const socket = useSocket();

  useEffect(() => {
    fetchRequests();
    fetch("/api/settings")
      .then(res => res.json())
      .then(setSettings)
      .catch(console.error);
  }, []);

  const convertCurrency = (amount: number, from: string, to: string) => {
    const fromMap: Record<string, string> = { '$': '$', 'SYP': 'SYR', 'TRY': 'TRY', 'ل.س': 'SYR', 'ل.ت': 'TRY', 'SYR': 'SYR' };
    const toMap: Record<string, string> = { '$': '$', 'SYP': 'SYR', 'TRY': 'TRY', 'ل.س': 'SYR', 'ل.ت': 'TRY', 'SYR': 'SYR' };
    
    const normalizedFrom = fromMap[from] || from;
    const normalizedTo = toMap[to] || to;
    
    if (normalizedFrom === normalizedTo) return amount;
    
    let inUsd = amount;
    if (normalizedFrom === 'SYR') inUsd = amount / parseFloat(settings.syp_rate);
    else if (normalizedFrom === 'TRY') inUsd = amount / parseFloat(settings.try_rate);
    
    if (normalizedTo === 'SYR') return inUsd * parseFloat(settings.syp_rate);
    if (normalizedTo === 'TRY') return inUsd * parseFloat(settings.try_rate);
    return inUsd;
  };

  useEffect(() => {
    if (socket) {
      socket.on('recharge_requested', fetchRequests);
      return () => {
        socket.off('recharge_requested', fetchRequests);
      };
    }
  }, [socket]);

  const fetchRequests = () => {
    fetch("/api/recharge")
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch recharges');
        return res.json();
      })
      .then(setRequests)
      .catch(console.error);
  };

  const handleAction = async (id: number, status: "accepted" | "rejected") => {
    try {
      const res = await fetch(`/api/recharge/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        fetchRequests();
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
          <CreditCard className="w-6 h-6 ml-2 text-indigo-600" />
          طلبات الشحن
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
                  رقم العملية
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  المبلغ المرسل
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  المبلغ في الرصيد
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
              {requests.map((req) => (
                <tr key={req.id} className={
                  req.transaction_number === 'سحب من قبل المسؤول' ? 'bg-red-50' : 
                  req.transaction_number === 'إيداع من قبل المسؤول' ? 'bg-green-50' : ''
                }>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    <div>{req.user_name}</div>
                    {req.user_a_code && (
                      <div className="text-xs text-indigo-600 font-mono mt-1">{req.user_a_code}</div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {format(new Date(req.created_at), "yyyy-MM-dd HH:mm")}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {req.transaction_number}
                  </td>
                  <td className={`px-6 py-4 whitespace-nowrap text-sm font-bold ${
                    req.transaction_number === 'سحب من قبل المسؤول' ? 'text-red-600' : 'text-gray-700'
                  }`}>
                    {req.transaction_number === 'سحب من قبل المسؤول' ? '-' : '+'}{req.amount} {req.currency}
                  </td>
                  <td className={`px-6 py-4 whitespace-nowrap text-sm font-bold ${
                    req.transaction_number === 'سحب من قبل المسؤول' ? 'text-red-600' : 'text-indigo-600'
                  }`}>
                    {req.transaction_number === 'سحب من قبل المسؤول' ? '-' : '+'}{convertCurrency(req.amount, req.currency, req.user_currency).toFixed(2)} {req.user_currency}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {req.status === "pending" && (
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">
                        قيد الانتظار
                      </span>
                    )}
                    {req.status === "accepted" && (
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                        مقبول
                      </span>
                    )}
                    {req.status === "rejected" && (
                      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                        مرفوض
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    {req.status === "pending" && (
                      <div className="flex space-x-2 space-x-reverse">
                        <button
                          onClick={() => handleAction(req.id, "accepted")}
                          className="text-green-600 hover:text-green-900 flex items-center"
                        >
                          <CheckCircle className="w-5 h-5 ml-1" /> قبول
                        </button>
                        <button
                          onClick={() => handleAction(req.id, "rejected")}
                          className="text-red-600 hover:text-red-900 flex items-center"
                        >
                          <XCircle className="w-5 h-5 ml-1" /> رفض
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {requests.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-4 text-center text-gray-500"
                  >
                    لا توجد طلبات شحن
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
