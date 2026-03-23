'use client';


import React, { useState, useEffect } from "react";
import { Eye, Star, Maximize2 } from "lucide-react";
import { Product, ProductVariant } from '@/components/types';
import ImageLightbox from './ImageLightbox';


interface ProductCardProps {
  product: Product;
  productVariants: ProductVariant[];
  onAddToCart: (product: Product | (Product & { productVariants?: ProductVariant[] }), size: string, color: string) => void;
  onQuickView: (product: Product) => void;
}


const ProductCard: React.FC<ProductCardProps> = ({ product, productVariants, onAddToCart, onQuickView }) => {
  // Compute available sizes and colors from variants
  const sizes = Array.from(new Set(productVariants.map((v: ProductVariant) => v.size)));
  const [selectedSize, setSelectedSize] = useState<string>(sizes[0] ?? '');
  const colors = Array.from(new Set(productVariants.filter((v: ProductVariant) => v.size === selectedSize).map((v: ProductVariant) => v.color)));
  const [selectedColor, setSelectedColor] = useState<string>(colors[0] ?? '');

  // Find the variant for the selected size/color
  const selectedVariant = productVariants.find((v: ProductVariant) => v.size === selectedSize && v.color === selectedColor);
  // Dynamically fetched images from folder if needed
  const [folderImages, setFolderImages] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchDeltaX, setTouchDeltaX] = useState<number>(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    const loadFolderImages = async () => {
      if (!selectedVariant) { setFolderImages([]); return; }
      try {
        // 1. Direct variant images
        if (selectedVariant.images && selectedVariant.images.length) {
          setFolderImages(selectedVariant.images);
          return;
        }
        // Helper to fetch folder
        const fetchFolder = async (folder?: string | null) => {
          if (!folder) return [] as string[];
          const res = await fetch(`/api/media/list?folder=${encodeURIComponent(folder)}`);
          if (!res.ok) return [];
          const json = await res.json();
          return json.files || [];
        };
        // 2. Variant folder listing
        const variantFolderImages = await fetchFolder(selectedVariant.image_folder);
        if (variantFolderImages.length) { setFolderImages(variantFolderImages); return; }
        // 3. Cross-color fallback
        for (const v of productVariants) {
          if (v === selectedVariant) continue;
            if (v.images && v.images.length) { setFolderImages(v.images); return; }
          const otherFolderImages = await fetchFolder(v.image_folder);
          if (otherFolderImages.length) { setFolderImages(otherFolderImages); return; }
        }
        // 4. Product root fallback (treat product.image as folder if no extension)
        if (product.image && !/\.(png|jpe?g|webp|gif|avif)$/i.test(product.image)) {
          const productRootImages = await fetchFolder(product.image);
          if (productRootImages.length) { setFolderImages(productRootImages); return; }
        }
        setFolderImages([]);
      } catch (e) {
        console.warn('loadFolderImages error', e);
        setFolderImages([]);
      }
    };
    loadFolderImages();
  }, [selectedVariant, productVariants, product.image]);

  useEffect(() => { setActiveIndex(0); }, [folderImages]);

  // Compute discount if possible
  const discount = selectedVariant && selectedVariant.original_price > 0
    ? Math.round(((selectedVariant.original_price - (selectedVariant.price ?? selectedVariant.original_price)) / selectedVariant.original_price) * 100)
    : 0;

  // When variants list changes, ensure we have a valid default selection
  useEffect(() => {
    if (productVariants.length === 0) {
      setSelectedSize('');
      setSelectedColor('');
      return;
    }
    // If current size is not present anymore, reset to first
    if (!sizes.includes(selectedSize)) {
      setSelectedSize(sizes[0]);
    }
    // Recompute colors based on (possibly new) selectedSize
    const sizeColors = Array.from(new Set(productVariants.filter(v => v.size === (sizes.includes(selectedSize) ? selectedSize : sizes[0])).map(v => v.color)));
    if (!sizeColors.includes(selectedColor)) {
      setSelectedColor(sizeColors[0] ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productVariants]);

  // Update colors when size changes
  useEffect(() => {
    const newColors = Array.from(new Set(productVariants.filter((v: ProductVariant) => v.size === selectedSize).map((v: ProductVariant) => v.color)));
    if (!newColors.includes(selectedColor)) {
      setSelectedColor(newColors[0] ?? '');
    }
    // eslint-disable-next-line
  }, [selectedSize, productVariants]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setTouchStartX(e.touches[0].clientX);
      setTouchDeltaX(0);
    }
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX !== null && e.touches.length === 1) {
      setTouchDeltaX(e.touches[0].clientX - touchStartX);
    }
  };
  const handleTouchEnd = () => {
    if (touchStartX !== null) {
      if (touchDeltaX > 40) {
        setActiveIndex((activeIndex - 1 + folderImages.length) % folderImages.length);
      } else if (touchDeltaX < -40) {
        setActiveIndex((activeIndex + 1) % folderImages.length);
      }
    }
    setTouchStartX(null);
    setTouchDeltaX(0);
  };

  return (
    <>
    <div className="bg-white rounded-lg shadow-sm hover:shadow-lg transition-shadow border">
      <div className="relative">
  <div
    className="relative h-64 bg-gray-100 rounded-t-lg overflow-hidden group select-none"
    onTouchStart={handleTouchStart}
    onTouchMove={handleTouchMove}
    onTouchEnd={handleTouchEnd}
  >
          {folderImages.length > 0 ? (
            <>
              <img
                src={folderImages[activeIndex]}
                alt={product.name}
                loading="lazy"
                className="w-full h-64 object-cover rounded-t-lg transition-transform"
                style={{ transform: touchStartX !== null ? `translateX(${touchDeltaX}px)` : undefined }}
              />
              {folderImages.length > 1 && (
                <div className="absolute inset-0 flex items-center justify-between px-2 pointer-events-none">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setActiveIndex((activeIndex - 1 + folderImages.length) % folderImages.length); }}
                    className="bg-black/40 text-white rounded-full h-8 w-8 flex items-center justify-center pointer-events-auto hover:bg-black/60"
                  >&lt;</button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setActiveIndex((activeIndex + 1) % folderImages.length); }}
                    className="bg-black/40 text-white rounded-full h-8 w-8 flex items-center justify-center pointer-events-auto hover:bg-black/60"
                  >&gt;</button>
                </div>
              )}
              <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1">
                {folderImages.map((_, i) => (
                  <button
                    key={i}
                    onClick={(e) => { e.stopPropagation(); setActiveIndex(i); }}
                    className={`h-2 w-2 rounded-full ${i === activeIndex ? 'bg-white' : 'bg-white/40'}`}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="w-full h-64 flex items-center justify-center text-xs text-gray-500">
              {product.image ? (
                <img
                  src={product.image}
                  alt={product.name}
                  className="w-full h-64 object-cover rounded-t-lg"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display='none'; }}
                />
              ) : 'No images'}
            </div>
          )}
        </div>
        {discount > 0 && (
          <span className="absolute top-2 left-2 bg-red-500 text-white text-xs px-2 py-1 rounded">
            {discount}% OFF
          </span>
        )}
        {product.featured && (
          <span className="absolute top-2 right-2 bg-purple-600 text-white text-xs px-2 py-1 rounded">
            Featured
          </span>
        )}
        <button
          onClick={() => onQuickView(product)}
          className="absolute inset-0 bg-black/0 hover:bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all z-10 pointer-events-none"
          aria-label={`Quick view ${product.name}`}
        >
          <Eye className="h-6 w-6 text-white drop-shadow pointer-events-auto" />
        </button>
        {folderImages.length > 0 && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setLightboxOpen(true); }}
            aria-label="Enlarge image"
            className="absolute bottom-2 right-2 bg-white/80 backdrop-blur text-gray-800 text-xs px-2 py-1 rounded shadow hover:bg-white z-20 flex items-center gap-1"
          >
            <Maximize2 className="h-3 w-3" /> View
          </button>
        )}
      </div>
      
      <div className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-gray-500">{product.category}</span>
          <div className="flex items-center">
            <Star className="h-4 w-4 text-yellow-400 fill-current" />
            <span className="text-sm text-gray-600 ml-1">{product.rating} ({product.reviews})</span>
          </div>
        </div>
        
        <h3 className="font-semibold text-lg mb-2">{product.name}</h3>
        
        <div className="flex items-center space-x-2 mb-3">
          <span className="text-xl font-bold text-purple-600">₹{selectedVariant?.price ?? selectedVariant?.original_price ?? '-'}</span>
          {selectedVariant && selectedVariant.original_price > (selectedVariant.price ?? 0) && (
            <span className="text-sm text-gray-500 line-through">₹{selectedVariant.original_price}</span>
          )}
        </div>
        
        <div className="mb-3">
          <div className="flex items-center space-x-2 mb-2">
            <span className="text-sm font-medium">Size:</span>
            <select
              value={selectedSize}
              onChange={(e) => setSelectedSize(e.target.value)}
              className="text-sm border border-gray-300 rounded px-2 py-1"
            >
              {sizes.map(size => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
          
          <div className="flex items-center space-x-2">
            <span className="text-sm font-medium">Color:</span>
            <select
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              className="text-sm border border-gray-300 rounded px-2 py-1"
            >
              {colors.map(color => (
                <option key={color} value={color}>{color}</option>
              ))}
            </select>
          </div>
        </div>
        
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm text-gray-600">Stock: {selectedVariant?.stock ?? '-'}</span>
          <span className={`text-xs px-2 py-1 rounded ${
            (selectedVariant?.stock ?? 0) > 10 ? 'bg-green-100 text-green-700' : 
            (selectedVariant?.stock ?? 0) > 0 ? 'bg-yellow-100 text-yellow-700' : 
            'bg-red-100 text-red-700'
          }`}>
            {(selectedVariant?.stock ?? 0) > 10 ? 'In Stock' : (selectedVariant?.stock ?? 0) > 0 ? 'Low Stock' : 'Out of Stock'}
          </span>
        </div>
        
        <button
          onClick={() => onAddToCart({ ...(product as any), productVariants }, selectedSize, selectedColor)}
          disabled={!selectedVariant || selectedVariant.stock === 0}
          className="w-full bg-purple-600 text-white py-2 px-4 rounded-lg hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
        >
          {!selectedVariant || selectedVariant.stock === 0 ? 'Out of Stock' : 'Add to Cart'}
        </button>
      </div>
    </div>
    {lightboxOpen && folderImages.length > 0 && (
      <ImageLightbox
        images={folderImages}
        index={activeIndex}
        onIndexChange={setActiveIndex}
        onClose={() => setLightboxOpen(false)}
        title={product.name}
      />
    )}
  </>
  );
};

export default ProductCard;