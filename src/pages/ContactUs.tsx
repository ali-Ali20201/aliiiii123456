import React, { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import FormattedText from "../components/FormattedText";

export default function ContactUs() {
  const [contactUsText, setContactUsText] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch settings');
        return res.json();
      })
      .then((data) => {
        setContactUsText(data.contact_us_text || "يمكنك التواصل معنا عبر الروابط الموضحة.");
      })
      .catch(console.error);
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
        <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center">
          <Phone className="w-6 h-6 ml-2 text-indigo-600" />
          اتصل بنا
        </h1>

        <div className="p-4 bg-indigo-50 text-indigo-900 rounded-lg text-lg leading-relaxed whitespace-pre-wrap">
          <FormattedText text={contactUsText} />
        </div>
      </div>
    </div>
  );
}
