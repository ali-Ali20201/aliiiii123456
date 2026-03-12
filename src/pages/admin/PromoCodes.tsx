import React, { useState, useEffect } from "react";
import { Gift, Trash2, CreditCard, Clock, Users as UsersIcon, Edit, Check, X } from "lucide-react";
import { format } from "date-fns";
import { useSocket } from "../../hooks/useSocket";

export default function AdminPromoCodes() {
  const socket = useSocket();
  const [activeTab, setActiveTab] = useState<'manual' | 'promo'>('manual');
  const [settings, setSettings] = useState({ syp_rate: "1", try_rate: "1" });
  
  // Promo Codes State
  const [codes, setCodes] = useState<any[]>([]);
  const [code, setCode] = useState("");
  const [type, setType] = useState("balance");
  const [value, setValue] = useState("");
  const [currency, setCurrency] = useState("$");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editingCode, setEditingCode] = useState<any>(null);

  // Manual Transactions State
  const [manualTransactions, setManualTransactions] = useState<any[]>([]);

  useEffect(() => {
    fetchCodes();
    fetchManualTransactions();
    fetch("/api/settings")
      .then((res) => res.json())
      .then(setSettings)
      .catch(console.error);

    if (socket) {
      socket.on('promo_codes_updated', fetchCodes);
      socket.on('balance_updated', fetchManualTransactions);
      return () => {
        socket.off('promo_codes_updated', fetchCodes);
        socket.off('balance_updated', fetchManualTransactions);
      };
    }
  }, [socket]);

  const fetchCodes = async () => {
    try {
      const res = await fetch("/api/admin/promo-codes-with-usage");
      if (!res.ok) throw new Error('Failed to fetch promo codes');
      setCodes(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  const fetchManualTransactions = async () => {
    try {
      const res = await fetch("/api/admin/manual-transactions");
      if (!res.ok) throw new Error('Failed to fetch manual transactions');
      setManualTransactions(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  const calculateAmount = (amt: number, fromCurrency: string) => {
    if (fromCurrency === "$") return amt;
    if (fromCurrency === "SYP") return amt / parseFloat(settings.syp_rate);
    if (fromCurrency === "TRY") return amt / parseFloat(settings.try_rate);
    return amt;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    setError("");

    const finalValue = calculateAmount(parseFloat(value), currency);

    try {
      const res = await fetch("/api/promo-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.toUpperCase(),
          type,
          value: finalValue,
        }),
      });

      const data = await res.json().catch(() => ({ error: "حدث خطأ أثناء إضافة الكود" }));
      if (res.ok) {
        setMessage(`تم إضافة الكود بنجاح (القيمة ${finalValue.toFixed(2)} $، تم التحويل من ${value} ${currency})`);
        setCode("");
        setValue("");
        fetchCodes();
      } else {
        setError(data.error || "حدث خطأ أثناء إضافة الكود");
      }
    } catch (err) {
      setError("حدث خطأ في الاتصال");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا الكود؟")) return;
    try {
      const res = await fetch(`/api/promo-codes/${id}`, { method: "DELETE" });
      if (res.ok) fetchCodes();
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateCode = async (id: number) => {
    try {
      const res = await fetch(`/api/promo-codes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: editingCode.code.toUpperCase(),
          type: editingCode.type,
          value: editingCode.value,
        }),
      });
      if (res.ok) {
        setEditingCode(null);
        fetchCodes();
      } else {
        alert("حدث خطأ أثناء التحديث");
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
        <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center">
          <Gift className="w-6 h-6 ml-2 text-indigo-600" />
          الشحن والسحب وأكواد الإحالة
        </h1>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 mb-6">
          <button
            onClick={() => setActiveTab('manual')}
            className={`px-6 py-3 font-bold text-sm transition-colors border-b-2 ${
              activeTab === 'manual'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <div className="flex items-center">
              <CreditCard className="w-4 h-4 ml-2" />
              الشحن والسحب اليدوي
            </div>
          </button>
          <button
            onClick={() => setActiveTab('promo')}
            className={`px-6 py-3 font-bold text-sm transition-colors border-b-2 ${
              activeTab === 'promo'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            <div className="flex items-center">
              <Gift className="w-4 h-4 ml-2" />
              أكواد الإحالة
            </div>
          </button>
        </div>

        {/* Manual Transactions Tab */}
        {activeTab === 'manual' && (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">المعرف (ID)</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">المستخدم</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">العملية</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">المبلغ</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">التاريخ والوقت</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {manualTransactions.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-500">#{t.user_id}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-gray-900">{t.user_name}</span>
                        <span className="text-xs text-indigo-600 font-mono">{t.user_code}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-bold rounded-full ${
                        t.transaction_number.includes('إيداع') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {t.transaction_number.includes('إيداع') ? 'إضافة رصيد' : 'سحب رصيد'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap font-bold">
                      <span className={t.transaction_number.includes('إيداع') ? 'text-green-600' : 'text-red-600'}>
                        {t.transaction_number.includes('إيداع') ? '+' : '-'}{t.amount} {t.currency}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex items-center">
                        <Clock className="w-4 h-4 ml-2 text-gray-400" />
                        {format(new Date(t.created_at), "yyyy-MM-dd HH:mm")}
                      </div>
                    </td>
                  </tr>
                ))}
                {manualTransactions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                      لا توجد عمليات شحن أو سحب يدوية
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Promo Codes Tab */}
        {activeTab === 'promo' && (
          <div className="space-y-8">
            {message && (
              <div className="p-4 bg-green-100 text-green-700 rounded-lg">
                {message}
              </div>
            )}
            {error && (
              <div className="p-4 bg-red-100 text-red-700 rounded-lg">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6 bg-gray-50 p-6 rounded-xl border border-gray-200">
              <h3 className="text-lg font-bold text-gray-900 mb-4">إنشاء كود جديد</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    الكود (مثال: KHALED2026)
                  </label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    نوع الكود
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
                  >
                    <option value="balance">إضافة رصيد للمحفظة</option>
                    <option value="discount">خصم عند الشراء (إظهار السعر القديم)</option>
                  </select>
                </div>
                {(type === "balance" || type === "discount") && (
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        {type === "balance" ? "القيمة" : "قيمة الخصم"}
                      </label>
                      <input
                        type="number"
                        required
                        min="0.01"
                        step="0.01"
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
                      />
                    </div>
                    <div className="w-32">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        العملة
                      </label>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
                      >
                        <option value="$">$</option>
                        <option value="SYP">SYP</option>
                        <option value="TRY">TRY</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full sm:w-auto flex justify-center py-3 px-8 border border-transparent rounded-md shadow-sm text-lg font-medium text-white bg-indigo-600 hover:bg-indigo-700"
              >
                إضافة الكود
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">الكود</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">النوع</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">القيمة</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">المستخدمين (الذين استعملوه)</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">تاريخ الإنشاء</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {codes.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap font-mono font-bold text-indigo-600">
                        {editingCode?.id === c.id ? (
                          <input
                            type="text"
                            value={editingCode.code}
                            onChange={(e) => setEditingCode({ ...editingCode, code: e.target.value })}
                            className="w-full border border-gray-300 rounded px-2 py-1"
                          />
                        ) : (
                          c.code
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {editingCode?.id === c.id ? (
                          <select
                            value={editingCode.type}
                            onChange={(e) => setEditingCode({ ...editingCode, type: e.target.value })}
                            className="w-full border border-gray-300 rounded px-2 py-1"
                          >
                            <option value="balance">إضافة رصيد</option>
                            <option value="discount">خصم شراء</option>
                          </select>
                        ) : c.type === "balance" ? (
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                            إضافة رصيد
                          </span>
                        ) : (
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                            خصم شراء
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap font-bold">
                        {editingCode?.id === c.id ? (
                          <input
                            type="number"
                            step="0.01"
                            value={editingCode.value}
                            onChange={(e) => setEditingCode({ ...editingCode, value: parseFloat(e.target.value) })}
                            className="w-24 border border-gray-300 rounded px-2 py-1"
                          />
                        ) : (
                          `${c.value} $`
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {c.usages && c.usages.length > 0 ? (
                          <div className="space-y-2 max-h-32 overflow-y-auto pr-2 custom-scrollbar">
                            {c.usages.map((usage: any, idx: number) => (
                              <div key={idx} className="flex items-center justify-between text-xs bg-gray-50 p-2 rounded border border-gray-100">
                                <div className="flex items-center">
                                  <UsersIcon className="w-3 h-3 ml-1 text-gray-400" />
                                  <span className="font-bold text-gray-900">{usage.name}</span>
                                  <span className="text-gray-500 mr-1">(#{usage.id})</span>
                                </div>
                                <div className="flex items-center text-gray-500">
                                  <Clock className="w-3 h-3 ml-1" />
                                  {format(new Date(usage.used_at), "yyyy-MM-dd HH:mm")}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-sm text-gray-400">لم يُستخدم بعد</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {format(new Date(c.created_at), "yyyy-MM-dd")}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        {editingCode?.id === c.id ? (
                          <div className="flex items-center gap-2">
                            <button onClick={() => handleUpdateCode(c.id)} className="text-green-600 hover:text-green-900">
                              <Check className="w-5 h-5" />
                            </button>
                            <button onClick={() => setEditingCode(null)} className="text-gray-400 hover:text-gray-600">
                              <X className="w-5 h-5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            <button onClick={() => setEditingCode(c)} className="text-indigo-600 hover:text-indigo-900">
                              <Edit className="w-5 h-5" />
                            </button>
                            <button onClick={() => handleDelete(c.id)} className="text-red-600 hover:text-red-900">
                              <Trash2 className="w-5 h-5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {codes.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                        لا توجد أكواد حالياً
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
