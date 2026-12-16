
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Palette,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

type Category =
  | "All Products"
  | "Math Worksheets"
  | "Coloring Books"
  | "Excel Guides"
  | "Learning Resources";

type Product = {
  id: number;
  title: string;
  category: Exclude<Category, "All Products">;
  description: string;
  price: number;
  oldPrice?: number;
  format: string;
  pages: string;
  badge?: string;
  featured?: boolean;
  color: string;
  icon: "math" | "color" | "excel" | "learning";
};

const categories: Category[] = [
  "All Products",
  "Math Worksheets",
  "Coloring Books",
  "Excel Guides",
  "Learning Resources",
];

// Demo products and prices: replace these with your actual products.
const products: Product[] = [
  {
    id: 1,
    title: "Ultimate Math Practice Workbook",
    category: "Math Worksheets",
    description:
      "A collection of engaging mathematics exercises designed to strengthen essential math skills.",
    price: 9.99,
    oldPrice: 14.99,
    format: "PDF",
    pages: "120 pages",
    badge: "Bestseller",
    featured: true,
    color: "from-[#FFF0D5] to-[#FFD6A5]",
    icon: "math",
  },
  {
    id: 2,
    title: "Fun Animals Coloring Book",
    category: "Coloring Books",
    description:
      "A creative coloring collection featuring beautiful animal illustrations for young learners.",
    price: 6.99,
    format: "PDF",
    pages: "45 pages",
    badge: "Popular",
    color: "from-[#E5F5E9] to-[#BDE7CE]",
    icon: "color",
  },
  {
    id: 3,
    title: "Excel Mastery Beginner's Guide",
    category: "Excel Guides",
    description:
      "Learn Excel step by step, from basic formulas to practical spreadsheet techniques.",
    price: 12.99,
    format: "PDF",
    pages: "85 pages",
    badge: "New",
    color: "from-[#E2F1E8] to-[#A9D9BD]",
    icon: "excel",
  },
  {
    id: 4,
    title: "Times Tables Practice Pack",
    category: "Math Worksheets",
    description:
      "Fun multiplication exercises, practice sheets and activities for building confidence.",
    price: 4.99,
    format: "PDF",
    pages: "35 pages",
    color: "from-[#FCE6EF] to-[#F6C5D9]",
    icon: "math",
  },
  {
    id: 5,
    title: "My First Learning Activity Book",
    category: "Learning Resources",
    description:
      "A collection of interactive learning activities for early childhood development.",
    price: 7.99,
    format: "PDF",
    pages: "60 pages",
    color: "from-[#E9E5FF] to-[#D0C7FF]",
    icon: "learning",
  },
  {
    id: 6,
    title: "Excel Budget Planner",
    category: "Excel Guides",
    description:
      "Organize your income, expenses, savings and financial goals with a practical spreadsheet template.",
    price: 8.99,
    format: "XLSX",
    pages: "Excel template",
    color: "from-[#DFF1F3] to-[#B4DFE3]",
    icon: "excel",
  },
  {
    id: 7,
    title: "Creative Kids Coloring Collection",
    category: "Coloring Books",
    description:
      "A collection of creative printable coloring activities for children.",
    price: 8.99,
    format: "PDF",
    pages: "70 pages",
    color: "from-[#FFF0D5] to-[#F8D28B]",
    icon: "color",
  },
  {
    id: 8,
    title: "Complete Mathematics Revision Pack",
    category: "Math Worksheets",
    description:
      "A comprehensive revision resource covering important mathematical concepts and exercises.",
    price: 14.99,
    oldPrice: 19.99,
    format: "PDF",
    pages: "150 pages",
    badge: "Great Value",
    color: "from-[#E6EAFE] to-[#C7D3FA]",
    icon: "math",
  },
];

type BasketItem = {
  productId: number;
  quantity: number;
};

function ProductArtwork({ product }: { product: Product }) {
  const Icon =
    product.icon === "math"
      ? Calculator
      : product.icon === "color"
        ? Palette
        : product.icon === "excel"
          ? FileSpreadsheet
          : GraduationCap;

  return (
    <div
      className={`relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${product.color}`}
    >
      <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/30" />
      <div className="absolute -bottom-10 -left-6 h-32 w-32 rounded-full bg-white/30" />

      <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-white/60 bg-white/75 shadow-lg backdrop-blur-sm">
        <Icon className="h-12 w-12 text-[#302044]" strokeWidth={1.5} />
      </div>

      <div className="absolute bottom-3 left-3 rounded-md bg-white/85 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#302044]">
        Digital Download
      </div>

      <div className="absolute right-3 top-3 rounded-md bg-white/80 px-2 py-1 text-[10px] font-bold text-[#302044]">
        {product.format}
      </div>
    </div>
  );
}

export default function ShopPage() {
  const [activeCategory, setActiveCategory] =
    useState<Category>("All Products");

  const [searchQuery, setSearchQuery] = useState("");
  const [basket, setBasket] = useState<BasketItem[]>([]);
  const [basketOpen, setBasketOpen] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState(false);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory =
        activeCategory === "All Products" ||
        product.category === activeCategory;

      const matchesSearch =
        product.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.description.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, searchQuery]);

  const basketCount = basket.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const basketTotal = basket.reduce((total, item) => {
    const product = products.find((p) => p.id === item.productId);
    return total + (product?.price ?? 0) * item.quantity;
  }, 0);

  const addToBasket = (productId: number) => {
    setBasket((current) => {
      const existing = current.find(
        (item) => item.productId === productId
      );

      if (existing) {
        return current.map((item) =>
          item.productId === productId
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...current, { productId, quantity: 1 }];
    });

    setCheckoutMessage(false);
    setBasketOpen(true);
  };

  const removeFromBasket = (productId: number) => {
    setBasket((current) =>
      current.filter((item) => item.productId !== productId)
    );
  };

  const scrollToProducts = () => {
    document.getElementById("shop-products")?.scrollIntoView({
      behavior: "smooth",
    });
  };

  return (
   <main
  className="relative isolate min-h-screen overflow-hidden bg-[#20242b] text-white"
  style={{
    backgroundImage: `
      linear-gradient(
        rgba(13, 18, 25, 0.38),
        rgba(13, 18, 25, 0.48)
      ),
      url('/images/justdy-chalkboard-background.webp')
    `,
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundAttachment: "fixed",
  }}
>

{/* Close Shop Button */}
<Link
  href="/"
  aria-label="Close shop and return home"
  title="Close shop"
  className="fixed right-6 top-20 z-1500 flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-[#20242b]/80 text-white shadow-lg backdrop-blur-md transition-all duration-200 hover:rotate-90 hover:scale-110 hover:border-[#FFD6A5] hover:bg-[#FFD6A5] hover:text-[#302044] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD6A5] sm:right-8"
>
  <X className="h-5 w-5" strokeWidth={2.5} />
</Link>


      <section
        id="shop-products"
       className="mx-auto max-w-7xl scroll-mt-24 px-5 py-20 text-white sm:px-8"
      >
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-widest text-[#147D72]">
              Explore our collection
            </p>
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Find something useful.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-7 text-white/70">
              Browse resources created to support learning, creativity
              and everyday productivity.
            </p>
          </div>

          <button
            onClick={() => setBasketOpen(true)}
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#302044]/15 bg-white px-5 py-3 text-sm font-semibold transition hover:border-[#147D72] hover:text-[#147D72]"
          >
            <ShoppingBag className="h-4 w-4" />
            Basket ({basketCount})
          </button>
        </div>

        {/* Search */}
        <div className="mb-7 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#51465D]/50" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search worksheets, guides, coloring books..."
              className="h-12 w-full rounded-xl border border-[#302044]/15 bg-white pl-12 pr-4 text-sm outline-none transition placeholder:text-[#51465D]/45 focus:border-[#147D72] focus:ring-2 focus:ring-[#147D72]/10"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`rounded-full px-4 py-2.5 text-xs font-semibold transition ${
                  activeCategory === category
                    ? "bg-[#302044] text-white"
                    : "border border-[#302044]/10 bg-white text-[#51465D] hover:border-[#147D72] hover:text-[#147D72]"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        <div className="mb-6 flex items-center justify-between">
          <p className="text-sm text-white/70">
            Showing {filteredProducts.length} products
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {filteredProducts.map((product) => (
            <article
              key={product.id}
              className="group overflow-hidden rounded-2xl border border-[#302044]/10 bg-white transition duration-300 hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="relative p-3">
                <ProductArtwork product={product} />

                {product.badge && (
                  <span className="absolute left-6 top-6 rounded-full bg-[#8C9112] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    {product.badge}
                  </span>
                )}
              </div>

              <div className="px-5 pb-5 pt-2">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[#147D72]">
                  {product.category}
                </p>

                <h3 className="min-h-[48px] text-base font-bold leading-6 text-[#302044]">
                  {product.title}
                </h3>

                <p className="mt-2 min-h-[60px] text-xs leading-5 text-[#51465D]/70">
                  {product.description}
                </p>

                <div className="mt-4 flex items-center justify-between text-[11px] text-[#51465D]/60">
                  <span>{product.pages}</span>
                  <span className="flex items-center gap-1">
                    <Download className="h-3 w-3" />
                    {product.format}
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#302044]/10 pt-4">
                  <div>
                    <span className="text-lg font-extrabold text-[#302044]">
                      ${product.price.toFixed(2)}
                    </span>

                    {product.oldPrice && (
                      <span className="ml-2 text-xs text-[#51465D]/40 line-through">
                        ${product.oldPrice.toFixed(2)}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => addToBasket(product.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#302044] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#147D72]"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {filteredProducts.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#302044]/20 bg-white py-20 text-center">
            <Search className="mx-auto mb-4 h-10 w-10 text-[#147D72]/60" />
            <h3 className="text-lg font-bold">No products found</h3>
            <p className="mt-2 text-sm text-[#51465D]/60">
              Try another search or select a different category.
            </p>
            <button
              onClick={() => {
                setSearchQuery("");
                setActiveCategory("All Products");
              }}
              className="mt-5 text-sm font-bold text-[#147D72] hover:underline"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      {/* Digital products information */}
     <section className="border-t border-white/10 bg-[#20242b]/75 backdrop-blur-sm">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-16 sm:px-8 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-sm font-bold uppercase tracking-widest text-[#147D72]">
              Digital learning made simple
            </p>
            <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">
              Everything you need, conveniently in one place.
            </h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-[#51465D]/80">
              Whether you are a student looking for extra practice,
              a parent supporting your child&apos;s learning, a teacher
              searching for classroom resources, or a professional
              improving your Excel skills, Justdy has resources to
              help you move forward.
            </p>
          </div>

          <div className="rounded-2xl bg-white p-7 shadow-sm sm:p-9">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E5F5E9]">
              <Download className="h-6 w-6 text-[#147D72]" />
            </div>
            <h3 className="text-xl font-bold">
              A growing collection of digital resources
            </h3>
            <p className="mt-3 text-sm leading-7 text-[#51465D]/70">
              New worksheets, books, guides and practical templates
              can be added as the Justdy shop grows.
            </p>
            <button
              onClick={scrollToProducts}
              className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#147D72] hover:gap-3"
            >
              Browse the collection
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Basket drawer */}
      {basketOpen && (
        <div className="fixed inset-0 z-[2000] flex justify-end">
          <button
            aria-label="Close basket"
            onClick={() => setBasketOpen(false)}
            className="absolute inset-0 bg-black/50"
          />

          <aside className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#302044]/10 px-6 py-5">
              <div>
                <h2 className="text-xl font-extrabold">Your basket</h2>
                <p className="mt-1 text-xs text-[#51465D]/60">
                  {basketCount} item(s) selected
                </p>
              </div>

              <button
                onClick={() => setBasketOpen(false)}
                className="rounded-lg p-2 transition hover:bg-[#302044]/5"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {basket.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[#E5F5E9]">
                    <ShoppingBag className="h-9 w-9 text-[#147D72]" />
                  </div>
                  <h3 className="text-lg font-bold">
                    Your basket is empty
                  </h3>
                  <p className="mt-2 text-sm text-[#51465D]/60">
                    Explore our collection and add something you like.
                  </p>
                  <button
                    onClick={() => setBasketOpen(false)}
                    className="mt-6 rounded-lg bg-[#302044] px-5 py-3 text-sm font-semibold text-white"
                  >
                    Explore products
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {basket.map((item) => {
                    const product = products.find(
                      (p) => p.id === item.productId
                    );

                    if (!product) return null;

                    return (
                      <div
                        key={item.productId}
                        className="flex gap-4 border-b border-[#302044]/10 pb-5"
                      >
                        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl">
                          <ProductArtwork product={product} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold leading-5">
                            {product.title}
                          </h3>
                          <p className="mt-1 text-xs text-[#51465D]/60">
                            {product.format} · Qty: {item.quantity}
                          </p>
                          <p className="mt-2 text-sm font-extrabold">
                            ${(product.price * item.quantity).toFixed(2)}
                          </p>
                        </div>

                        <button
                          onClick={() =>
                            removeFromBasket(item.productId)
                          }
                          aria-label={`Remove ${product.title}`}
                          className="h-fit rounded-lg p-2 text-red-500 transition hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {basket.length > 0 && (
              <div className="border-t border-[#302044]/10 p-6">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#51465D]">
                    Subtotal
                  </span>
                  <span className="text-xl font-extrabold">
                    ${basketTotal.toFixed(2)}
                  </span>
                </div>

                <p className="mb-4 text-xs leading-5 text-[#51465D]/60">
                  Payment and secure digital delivery will be enabled
                  once the checkout system is connected.
                </p>

                <button
                  onClick={() => setCheckoutMessage(true)}
                  className="w-full rounded-xl bg-[#8C9112] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#787A2C]"
                >
                  Continue to checkout
                </button>

                {checkoutMessage && (
                  <p className="mt-3 rounded-lg bg-[#FFF0D5] p-3 text-xs leading-5 text-[#51465D]">
                    Checkout is not connected yet. Your selected
                    products are still in your basket.
                  </p>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
