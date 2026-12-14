import { ImagePlus, Plus, Star, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import { validateImageFile } from '../../lib/geo';
import { removeImageFromStorage, uploadImageToStorage } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import type { Category, Product, ProductAvailability } from '../../types/database';

interface ProductEditorModalProps {
  open: boolean;
  businessId: string;
  categories: Category[];
  product: Product | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

interface ExistingImageDraft {
  id: string;
  storage_path: string;
  image_url: string;
  is_primary: boolean;
}

interface NewImageDraft {
  file: File;
  previewUrl: string;
}

interface VariationDraft {
  id?: string;
  group_name: string;
  option_name: string;
  option_type: 'variation' | 'addon';
  price_delta: string;
  is_required: boolean;
}

export function ProductEditorModal({
  open,
  businessId,
  categories,
  product,
  onClose,
  onSaved,
}: ProductEditorModalProps) {
  const { user } = useAuth();
  const { openImageViewer } = useMediaViewer();
  const isEditing = Boolean(product);

  const [newDraft, setNewDraft, clearNewDraft] = useSessionDraft<{
    name: string;
    description: string;
    basePrice: string;
    stockQty: string;
    lowStockThreshold: string;
    prepTime: string;
    availability: ProductAvailability;
    selectedCategories: string[];
    variations: VariationDraft[];
  }>(`product_editor_new_${businessId}`, {
    name: '',
    description: '',
    basePrice: '',
    stockQty: '25',
    lowStockThreshold: '5',
    prepTime: '15',
    availability: 'AVAILABLE',
    selectedCategories: [],
    variations: [],
  });

  const [name, setName] = useState(newDraft.name);
  const [description, setDescription] = useState(newDraft.description);
  const [basePrice, setBasePrice] = useState(newDraft.basePrice);
  const [stockQty, setStockQty] = useState(newDraft.stockQty);
  const [lowStockThreshold, setLowStockThreshold] = useState(newDraft.lowStockThreshold);
  const [prepTime, setPrepTime] = useState(newDraft.prepTime);
  const [availability, setAvailability] = useState<ProductAvailability>(newDraft.availability);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(newDraft.selectedCategories);

  const [existingImages, setExistingImages] = useState<ExistingImageDraft[]>([]);
  const [removedImageIds, setRemovedImageIds] = useState<ExistingImageDraft[]>([]);
  const [newImages, setNewImages] = useState<NewImageDraft[]>([]);
  const [variations, setVariations] = useState<VariationDraft[]>(newDraft.variations);

  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setRemovedImageIds([]);
    setNewImages([]);

    if (product) {
      setName(product.name);
      setDescription(product.description);
      setBasePrice(String(product.base_price));
      setStockQty(String(product.stock_quantity));
      setLowStockThreshold(String(product.low_stock_threshold));
      setPrepTime(String(product.prep_time_minutes));
      setAvailability(product.availability_status);
      setExistingImages(
        (product.product_images ?? []).map((img) => ({
          id: img.id,
          storage_path: img.storage_path,
          image_url: img.image_url,
          is_primary: img.is_primary,
        }))
      );
      setSelectedCategories(
        (product.product_categories ?? []).map((pc) => pc.category.id)
      );
      setVariations(
        (product.product_variations ?? []).map((v) => ({
          id: v.id,
          group_name: v.group_name,
          option_name: v.option_name,
          option_type: v.option_type,
          price_delta: String(v.price_delta),
          is_required: v.is_required,
        }))
      );
    } else {
      setName(newDraft.name);
      setDescription(newDraft.description);
      setBasePrice(newDraft.basePrice);
      setStockQty(newDraft.stockQty);
      setLowStockThreshold(newDraft.lowStockThreshold);
      setPrepTime(newDraft.prepTime);
      setAvailability(newDraft.availability);
      setExistingImages([]);
      setSelectedCategories(newDraft.selectedCategories);
      setVariations(newDraft.variations);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product]);

  // Keep draft persisted when adding a new product so tab switching never loses inputs
  useEffect(() => {
    if (!open || isEditing) return;
    setNewDraft({
      name,
      description,
      basePrice,
      stockQty,
      lowStockThreshold,
      prepTime,
      availability,
      selectedCategories,
      variations,
    });
  }, [
    availability,
    basePrice,
    description,
    isEditing,
    lowStockThreshold,
    name,
    open,
    prepTime,
    selectedCategories,
    setNewDraft,
    stockQty,
    variations,
  ]);

  if (!open) return null;

  const totalImageCount = existingImages.length + newImages.length;

  const handleSelectFiles = (files: FileList | null) => {
    if (!files) return;
    setError(null);
    const incoming: NewImageDraft[] = [];

    for (const file of Array.from(files)) {
      if (totalImageCount + incoming.length >= 5) {
        setError('Maximum of 5 product pictures allowed.');
        break;
      }
      const err = validateImageFile(file);
      if (err) {
        setError(err);
        continue;
      }
      incoming.push({
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (incoming.length > 0) {
      setNewImages((prev) => [...prev, ...incoming]);
    }
  };

  const removeExistingImage = (img: ExistingImageDraft) => {
    setExistingImages((prev) => prev.filter((i) => i.id !== img.id));
    setRemovedImageIds((prev) => [...prev, img]);
  };

  const removeNewImage = (index: number) => {
    setNewImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addVariationRow = (optionType: 'variation' | 'addon') => {
    setVariations((prev) => [
      ...prev,
      {
        group_name: optionType === 'variation' ? 'Size' : 'Add-ons',
        option_name: '',
        option_type: optionType,
        price_delta: '0',
        is_required: false,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (!name.trim() || !description.trim()) {
      setError('Product name and description are required.');
      return;
    }
    const priceNum = Number(basePrice);
    if (Number.isNaN(priceNum) || priceNum < 0) {
      setError('Enter a valid non-negative price.');
      return;
    }
    if (selectedCategories.length === 0) {
      setError('Please select at least one product category.');
      return;
    }
    if (totalImageCount < 1) {
      setError(
        'Mandatory Image Rule: Upload at least 1 product picture before publishing your food or drink item.'
      );
      return;
    }

    if (busyRef.current) return;
    busyRef.current = true;
    let newlyCreatedId: string | null = null;
    try {
      const targetStatus: ProductAvailability =
        product?.availability_status === 'ADMIN_SUSPENDED'
          ? 'ADMIN_SUSPENDED'
          : availability;

      let productId = product?.id;

      // Insert as UNAVAILABLE first when creating, upload images, then set target status
      // so the database trigger trg_enforce_product_image sees existing images.
      if (!isEditing) {
        const { data: created, error: createErr } = await supabase
          .from('products')
          .insert({
            business_id: businessId,
            name: name.trim(),
            description: description.trim(),
            base_price: priceNum,
            stock_quantity: Math.max(0, Number(stockQty || 0)),
            low_stock_threshold: Math.max(0, Number(lowStockThreshold || 5)),
            prep_time_minutes: Math.max(0, Number(prepTime || 15)),
            availability_status: 'UNAVAILABLE',
          })
          .select('id')
          .single();

        if (createErr) throw new Error(createErr.message);
        productId = created.id;
        newlyCreatedId = created.id;
      }

      if (!productId) throw new Error('Product ID missing');

      // Delete removed images from DB & Storage
      for (const rem of removedImageIds) {
        const { error: remDbErr } = await supabase.from('product_images').delete().eq('id', rem.id);
        if (remDbErr) throw new Error(remDbErr.message);
        await removeImageFromStorage('product-images', rem.storage_path).catch(() => {});
      }

      // Upload new images
      const uploadedRows: Array<{
        product_id: string;
        storage_path: string;
        image_url: string;
        display_order: number;
        is_primary: boolean;
      }> = [];

      for (let i = 0; i < newImages.length; i++) {
        const up = await uploadImageToStorage(
          'product-images',
          user.id,
          newImages[i].file,
          productId
        );
        uploadedRows.push({
          product_id: productId,
          storage_path: up.storagePath,
          image_url: up.publicUrl,
          display_order: existingImages.length + i,
          is_primary: existingImages.length === 0 && i === 0,
        });
      }

      if (uploadedRows.length > 0) {
        const { error: imgErr } = await supabase
          .from('product_images')
          .insert(uploadedRows);
        if (imgErr) throw new Error(imgErr.message);
      }

      // Ensure primary flag exists if existing primary was removed
      if (existingImages.length > 0 && !existingImages.some((i) => i.is_primary)) {
        const { error: primErr } = await supabase
          .from('product_images')
          .update({ is_primary: true })
          .eq('id', existingImages[0].id);
        if (primErr) throw new Error(primErr.message);
      }

      // Update final product fields & target availability status
      const { error: updErr } = await supabase
        .from('products')
        .update({
          name: name.trim(),
          description: description.trim(),
          base_price: priceNum,
          stock_quantity: Math.max(0, Number(stockQty || 0)),
          low_stock_threshold: Math.max(0, Number(lowStockThreshold || 5)),
          prep_time_minutes: Math.max(0, Number(prepTime || 15)),
          availability_status: targetStatus,
        })
        .eq('id', productId);

      if (updErr) throw new Error(updErr.message);

      // Sync M:N product categories
      const { error: delCatErr } = await supabase
        .from('product_categories')
        .delete()
        .eq('product_id', productId);
      if (delCatErr) throw new Error(delCatErr.message);

      const catInsert = selectedCategories.map((catId) => ({
        product_id: productId,
        category_id: catId,
      }));
      const { error: insCatErr } = await supabase.from('product_categories').insert(catInsert);
      if (insCatErr) throw new Error(insCatErr.message);

      // Sync variations & add-ons
      const { error: delVarErr } = await supabase
        .from('product_variations')
        .delete()
        .eq('product_id', productId);
      if (delVarErr) throw new Error(delVarErr.message);

      const validVars = variations
        .filter((v) => v.group_name.trim() && v.option_name.trim())
        .map((v) => ({
          product_id: productId,
          group_name: v.group_name.trim(),
          option_name: v.option_name.trim(),
          option_type: v.option_type,
          price_delta: Math.max(0, Number(v.price_delta || 0)),
          is_required: v.is_required,
          is_available: true,
        }));
      if (validVars.length > 0) {
        const { error: insVarErr } = await supabase
          .from('product_variations')
          .insert(validVars);
        if (insVarErr) throw new Error(insVarErr.message);
      }

      if (!isEditing) {
        clearNewDraft();
      }
      await onSaved();
      onClose();
    } catch (err) {
      if (newlyCreatedId) {
        await supabase.from('products').delete().eq('id', newlyCreatedId);
      }
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-3xl bg-white p-6 hg-warm-shadow border border-[#E7E5E4] max-h-[92vh] overflow-y-auto pb-safe">
        <div className="flex items-center justify-between pb-3 border-b border-[#E7E5E4]">
          <div>
            <h2 className="text-lg font-display font-extrabold text-[#1C1917]">
              {isEditing ? 'Edit Product' : 'Add New Menu Product'}
            </h2>
            <p className="text-xs text-[#6B7280]">
              At least 1 clear food or drink picture is required before customers can order it.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B7280] hover:bg-[#FFF4ED] hover:text-[#1C1917] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Mandatory Product Image Uploader (up to 5) */}
          <div className="rounded-2xl bg-[#FFF4ED]/70 border border-[#FF6B00]/25 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1C1917]">
                Product Pictures ({totalImageCount}/5) *
              </span>
              <span className="text-[11px] text-[#FF6B00] font-semibold">
                JPG, PNG, WebP • Max 5MB each
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {existingImages.map((img, idx) => (
                <div
                  key={img.id}
                  className="relative group aspect-square rounded-xl overflow-hidden border border-[#E7E5E4] bg-white"
                >
                  <img
                    src={img.image_url}
                    alt="Product"
                    onClick={() =>
                      openImageViewer(
                        [
                          ...existingImages.map((item) => ({ url: item.image_url, caption: name || 'Product photo' })),
                          ...newImages.map((item) => ({ url: item.previewUrl, caption: name || 'New product photo' })),
                        ],
                        idx
                      )
                    }
                    className="h-full w-full object-cover cursor-pointer hover:scale-105 transition"
                  />
                  {idx === 0 && (
                    <span className="absolute top-1 left-1 rounded-md bg-[#FF6B00] px-1.5 py-0.5 text-[9px] font-bold text-white flex items-center gap-0.5">
                      <Star className="h-2.5 w-2.5 fill-white" /> Main
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeExistingImage(img)}
                    className="absolute top-1 right-1 rounded-full bg-red-600 p-1 text-white opacity-90 hover:opacity-100 cursor-pointer"
                    title="Remove photo"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}

              {newImages.map((img, idx) => (
                <div
                  key={img.previewUrl}
                  className="relative group aspect-square rounded-xl overflow-hidden border-2 border-[#FF6B00] bg-white"
                >
                  <img
                    src={img.previewUrl}
                    alt="Preview"
                    onClick={() =>
                      openImageViewer(
                        [
                          ...existingImages.map((item) => ({ url: item.image_url, caption: name || 'Product photo' })),
                          ...newImages.map((item) => ({ url: item.previewUrl, caption: name || 'New product photo' })),
                        ],
                        existingImages.length + idx
                      )
                    }
                    className="h-full w-full object-cover cursor-pointer hover:scale-105 transition"
                  />
                  <span className="absolute bottom-1 left-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] text-white font-semibold">
                    New
                  </span>
                  <button
                    type="button"
                    onClick={() => removeNewImage(idx)}
                    className="absolute top-1 right-1 rounded-full bg-red-600 p-1 text-white cursor-pointer"
                    title="Remove preview"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}

              {totalImageCount < 5 && (
                <label className="aspect-square rounded-xl border-2 border-dashed border-[#FF6B00]/40 bg-white hover:bg-[#FFF4ED] flex flex-col items-center justify-center text-center p-2 cursor-pointer transition">
                  <ImagePlus className="h-6 w-6 text-[#FF6B00]" />
                  <span className="text-[10px] font-bold text-[#1C1917] mt-1">
                    Add Photo
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    onChange={(e) => handleSelectFiles(e.target.files)}
                  />
                </label>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Signature Cheeseburger"
                className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm focus:border-[#FF6B00] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                Price (₱) *
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                placeholder="149.00"
                className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm focus:border-[#FF6B00] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1">
              Description *
            </label>
            <textarea
              required
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe ingredients, portion size, taste..."
              className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm focus:border-[#FF6B00] focus:outline-none"
            />
          </div>

          {/* Categories */}
          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
              Product Categories *
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categories
                .filter((c) => c.scope === 'product' || c.scope === 'both')
                .map((cat) => {
                  const selected = selectedCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setSelectedCategories((prev) =>
                          prev.includes(cat.id)
                            ? prev.filter((id) => id !== cat.id)
                            : [...prev, cat.id]
                        )
                      }
                      className={`min-h-[38px] rounded-lg px-2.5 py-1 text-xs font-semibold border cursor-pointer transition ${
                        selected
                          ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                          : 'bg-[#FCFBF9] text-[#1C1917] border-[#E7E5E4]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Stock & Availability */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                Stock Quantity
              </label>
              <input
                type="number"
                min={0}
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                Low Stock Alert
              </label>
              <input
                type="number"
                min={0}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                Prep Time (mins)
              </label>
              <input
                type="number"
                min={0}
                value={prepTime}
                onChange={(e) => setPrepTime(e.target.value)}
                className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[40px] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                Availability
              </label>
              <select
                disabled={product?.availability_status === 'ADMIN_SUSPENDED'}
                value={availability}
                onChange={(e) =>
                  setAvailability(e.target.value as ProductAvailability)
                }
                className="w-full rounded-xl border border-[#E7E5E4] px-2.5 py-2 min-h-[40px] text-xs font-semibold bg-white"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="UNAVAILABLE">UNAVAILABLE</option>
                <option value="SOLD_OUT">SOLD OUT</option>
                <option value="ARCHIVED">ARCHIVED</option>
                {product?.availability_status === 'ADMIN_SUSPENDED' && (
                  <option value="ADMIN_SUSPENDED">ADMIN SUSPENDED</option>
                )}
              </select>
            </div>
          </div>

          {/* Variations & Add-ons Builder */}
          <div className="rounded-2xl border border-[#E7E5E4] bg-[#FCFBF9] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1C1917]">
                Variations &amp; Add-ons (Optional)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => addVariationRow('variation')}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-white border border-[#E7E5E4] px-2.5 py-1 text-xs font-semibold text-[#1C1917] hover:border-[#FF6B00] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Variation
                </button>
                <button
                  type="button"
                  onClick={() => addVariationRow('addon')}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-white border border-[#E7E5E4] px-2.5 py-1 text-xs font-semibold text-[#1C1917] hover:border-[#FF6B00] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add-on
                </button>
              </div>
            </div>

            {variations.length === 0 ? (
              <p className="text-[11px] text-[#6B7280]">
                Add sizes (Small/Large), sugar/ice levels, or extras (Extra Cheese, Pearls, Rice).
              </p>
            ) : (
              <div className="space-y-2">
                {variations.map((v, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-xl border border-[#E7E5E4]"
                  >
                    <input
                      type="text"
                      value={v.group_name}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].group_name = e.target.value;
                        setVariations(copy);
                      }}
                      placeholder="Group (Size)"
                      className="col-span-3 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={v.option_name}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].option_name = e.target.value;
                        setVariations(copy);
                      }}
                      placeholder="Option (Large)"
                      className="col-span-4 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs"
                    />
                    <select
                      value={v.option_type}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].option_type = e.target.value as 'variation' | 'addon';
                        setVariations(copy);
                      }}
                      className="col-span-2 rounded-lg border border-zinc-200 px-1.5 py-1.5 text-xs"
                    >
                      <option value="variation">Choice</option>
                      <option value="addon">Add-on</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={v.price_delta}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].price_delta = e.target.value;
                        setVariations(copy);
                      }}
                      placeholder="+₱"
                      className="col-span-2 rounded-lg border border-zinc-200 px-2 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVariations((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 flex justify-center text-red-500 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E7E5E4]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[#E7E5E4] px-4 py-2 text-sm font-semibold text-[#1C1917] hover:bg-[#FCFBF9] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-6 py-2 text-sm font-bold text-white shadow-md shadow-[#FF6B00]/20 cursor-pointer"
            >
              {isEditing ? 'Update Product' : 'Publish Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
