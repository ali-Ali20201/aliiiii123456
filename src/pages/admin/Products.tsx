import React, { useState, useEffect, useRef } from "react";
import { PackagePlus, Pencil, Trash2, Upload } from "lucide-react";
import { io } from "socket.io-client";

export default function Products() {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("$");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [imageUrl, setImageUrl] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchData();

    const socket = io();
    socket.on("categories_updated", () => {
      fetchData();
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const fetchData = async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/categories")
      ]);
      
      if (!prodRes.ok || !catRes.ok) throw new Error('Failed to fetch products or categories');

      const prodData = await prodRes.json();
      const catData = await catRes.json();
      
      if (Array.isArray(prodData)) setProducts(prodData);
      if (Array.isArray(catData)) setCategories(catData);
    } catch (err) {
      console.error(err);
    }
  };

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
        setImageUrl(data.url);
      }
    } catch (err) {
      console.error("Upload failed", err);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");

    const url = editingId ? `/api/products/${editingId}` : "/api/products";
    const method = editingId ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          price: parseFloat(price),
          currency,
          category_id: categoryId === "" ? null : Number(categoryId),
          image_url: imageUrl || null,
        }),
      });

      if (res.ok) {
        setMessage(editingId ? "تم تعديل المنتج بنجاح" : "تم إضافة المنتج بنجاح");
        resetForm();
        fetchData();
      } else {
        setMessage("حدث خطأ أثناء حفظ المنتج");
      }
    } catch (err) {
      setMessage("حدث خطأ في الاتصال");
    }
  };

  const handleEdit = (product: any) => {
    setEditingId(product.id);
    setName(product.name);
    setDescription(product.description);
    setPrice(product.price.toString());
    setCurrency(product.currency || "$");
    setCategoryId(product.category_id || "");
    setImageUrl(product.image_url || "");
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا المنتج؟")) return;
    try {
      const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
      if (res.ok) fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setPrice("");
    setCurrency("$");
    setCategoryId("");
    setImageUrl("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const getCategoryPath = (catId: number | null, visited = new Set<number>()): string => {
    if (!catId) return "القسم الرئيسي";
    if (visited.has(catId)) return "مسار دائري";
    visited.add(catId);
    
    const category = categories.find(c => c.id === catId);
    if (!category) return "غير معروف";
    if (category.parent_id) {
      return `${getCategoryPath(category.parent_id, visited)} > ${category.name}`;
    }
    return category.name;
  };

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
        <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center">
          <PackagePlus className="w-6 h-6 ml-2 text-indigo-600" />
          {editingId ? "تعديل المنتج" : "إضافة منتج جديد"}
        </h1>

        {message && (
          <div className="mb-6 p-4 bg-green-100 text-green-700 rounded-lg">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                اسم المنتج
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                السعر
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
                >
                  <option value="$">$</option>
                  <option value="SYP">SYP</option>
                  <option value="TRY">TRY</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                القسم
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value === "" ? "" : Number(e.target.value))}
                className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
              >
                <option value="">-- القسم الرئيسي --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getCategoryPath(c.id)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              الوصف
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 p-3 border"
            />
          </div>

          <div className="flex justify-end space-x-3 space-x-reverse">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-3 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 font-medium"
              >
                إلغاء
              </button>
            )}
            <button
              type="submit"
              className="flex-1 sm:flex-none flex justify-center py-3 px-8 border border-transparent rounded-md shadow-sm text-lg font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
            >
              {editingId ? "حفظ التعديلات" : "إضافة المنتج"}
            </button>
          </div>
        </form>
      </div>

      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-4">
          المنتجات الحالية
        </h2>
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-4">
          المنتجات الحالية
        </h2>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 divide-y divide-gray-100">
          {products.map((product) => (
            <div key={product.id} className="p-4 flex items-center justify-between">
              <div className="flex items-center min-w-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {product.name}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {product.description}
                  </p>
                  <p className="text-xs text-indigo-600 font-bold mt-1">
                    {product.price} {product.currency || "$"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 mr-2">
                <button
                  onClick={() => handleEdit(product)}
                  className="text-indigo-600 hover:text-indigo-900 text-sm font-medium p-2"
                >
                  تعديل
                </button>
                <button
                  onClick={() => handleDelete(product.id)}
                  className="text-red-600 hover:text-red-900 text-sm font-medium p-2"
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
          {products.length === 0 && (
            <div className="p-8 text-center text-gray-500">
              لا توجد منتجات حالياً
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
