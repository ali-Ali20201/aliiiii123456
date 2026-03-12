import React, { useEffect, useState, useRef } from "react";
import { Settings as SettingsIcon, Upload, Trash2 } from "lucide-react";

export default function Settings() {
  const [rechargeText, setRechargeText] = useState("");
  const [rechargeImage, setRechargeImage] = useState("");
  const [instructionsText, setInstructionsText] = useState("");
  const [contactUsText, setContactUsText] = useState("");
  const [appPaused, setAppPaused] = useState(false);
  const [appPausedMessage, setAppPausedMessage] = useState("");
  const [sypRate, setSypRate] = useState("");
  const [tryRate, setTryRate] = useState("");
  const [message, setMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch settings');
        return res.json();
      })
      .then((data) => {
        setRechargeText(data.recharge_text || "");
        setRechargeImage(data.recharge_image || "");
        setInstructionsText(data.instructions_text || "");
        setContactUsText(data.contact_us_text || "");
        setAppPaused(data.app_paused === "true");
        setAppPausedMessage(data.app_paused_message || "");
        setSypRate(data.syp_rate || "");
        setTryRate(data.try_rate || "");
      })
      .catch(console.error);
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    const formData = new FormData();
    formData.append("image", file);

    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        setRechargeImage(data.url);
      } else {
        setMessage("فشل رفع الصورة");
      }
    } catch (err) {
      setMessage("خطأ في الاتصال أثناء رفع الصورة");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");

    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recharge_text: rechargeText,
          recharge_image: rechargeImage,
          instructions_text: instructionsText,
          contact_us_text: contactUsText,
          app_paused: appPaused,
          app_paused_message: appPausedMessage,
          syp_rate: sypRate,
          try_rate: tryRate,
        }),
      });

      if (res.ok) {
        setMessage("تم حفظ الإعدادات بنجاح");
      } else {
        setMessage("حدث خطأ أثناء حفظ الإعدادات");
      }
    } catch (err) {
      setMessage("حدث خطأ في الاتصال");
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
        <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center">
          <SettingsIcon className="w-6 h-6 ml-2 text-indigo-600" />
          إعدادات التطبيق
        </h1>

        {message && (
          <div className="mb-6 p-4 bg-green-100 text-green-700 rounded-lg">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              النص المعروض في صفحة الشحن
            </label>
            <textarea
              required
              rows={5}
              value={rechargeText}
              onChange={(e) => setRechargeText(e.target.value)}
              className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
              placeholder="أدخل النص الذي سيظهر للمستخدمين في صفحة شحن الرصيد..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              صورة صفحة الشحن
            </label>
            <div className="flex items-center space-x-4 space-x-reverse">
              <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                onChange={handleImageUpload}
                className="hidden"
                id="recharge-image-upload"
              />
              <label
                htmlFor="recharge-image-upload"
                className="cursor-pointer inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
              >
                <Upload className="w-4 h-4 ml-2" />
                {isUploading ? "جاري الرفع..." : "اختر صورة من الجهاز"}
              </label>
              {rechargeImage && (
                <div className="relative">
                  <img 
                    src={rechargeImage} 
                    alt="Preview" 
                    className="h-20 w-40 object-contain rounded-lg border bg-gray-50" 
                    referrerPolicy="no-referrer"
                  />
                  <button
                    type="button"
                    onClick={() => setRechargeImage("")}
                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-sm"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="pt-6 border-t border-gray-200">
            <h2 className="text-lg font-medium text-gray-900 mb-4">صفحة التعليمات</h2>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                محتوى صفحة التعليمات (سيتم تحويل الروابط إلى روابط قابلة للضغط تلقائياً)
              </label>
              <textarea
                rows={8}
                value={instructionsText}
                onChange={(e) => setInstructionsText(e.target.value)}
                className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border text-right"
                placeholder="اكتب التعليمات هنا، أي رابط مثل https://youtube.com سيصبح قابلاً للضغط تلقائياً..."
              />
              <p className="mt-2 text-sm text-gray-500">
                فقط قم بكتابة النص ولصق الروابط، وسيقوم النظام بتحويلها إلى روابط زرقاء يمكن الضغط عليها.
              </p>
            </div>
          </div>

          <div className="pt-6 border-t border-gray-200">
            <h2 className="text-lg font-medium text-gray-900 mb-4">صفحة اتصل بنا</h2>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                محتوى صفحة اتصل بنا
              </label>
              <textarea
                rows={5}
                value={contactUsText}
                onChange={(e) => setContactUsText(e.target.value)}
                className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border text-right"
                placeholder="اكتب معلومات التواصل هنا، الروابط ستصبح قابلة للضغط تلقائياً..."
              />
            </div>
          </div>

          <div className="pt-6 border-t border-gray-200">
            <h2 className="text-lg font-medium text-gray-900 mb-4">أسعار الصرف</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  سعر صرف الليرة السورية (مقابل الدولار)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={sypRate}
                  onChange={(e) => setSypRate(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  سعر صرف الليرة التركية (مقابل الدولار)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={tryRate}
                  onChange={(e) => setTryRate(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
                />
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-gray-200">
            <h2 className="text-lg font-medium text-gray-900 mb-4">إيقاف التطبيق</h2>
            
            <div className="flex items-center mb-4">
              <input
                id="appPaused"
                type="checkbox"
                checked={appPaused}
                onChange={(e) => setAppPaused(e.target.checked)}
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded"
              />
              <label htmlFor="appPaused" className="ml-2 block text-sm text-gray-900 mr-2">
                تفعيل وضع إيقاف التطبيق (سيمنع المستخدمين من استخدام التطبيق)
              </label>
            </div>

            {appPaused && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  النص المعروض عند إيقاف التطبيق
                </label>
                <textarea
                  rows={3}
                  value={appPausedMessage}
                  onChange={(e) => setAppPausedMessage(e.target.value)}
                  className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
                  placeholder="مثال: التطبيق متوقف حالياً للصيانة، يرجى العودة لاحقاً..."
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-lg font-medium text-white bg-indigo-600 hover:bg-indigo-700"
          >
            حفظ الإعدادات
          </button>
        </form>
      </div>
    </div>
  );
}
