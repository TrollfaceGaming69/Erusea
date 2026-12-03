import { ArrowLeft, Funnel, Minus, Package, Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  useInventory,
  type CategoryItem,
  type ProductItem,
} from "../context/InventoryContext";
import type { PaymentOrder } from "./Payment";

type OrderItem = {
  productId: number;
  quantity: number;
};

// Sent back by the payment page so a pending order can still be edited.
type TransactionLocationState = {
  orderItems?: OrderItem[];
  orderCode?: string;
} | null;

const formatPrice = (price: number) => `Rp ${price.toLocaleString("id-ID")}`;

const randomCharacters = (characters: string, length: number) =>
  Array.from(
    { length },
    () => characters[Math.floor(Math.random() * characters.length)]
  ).join("");

// Three random capital letters followed by three random digits, e.g. "JKW027".
const createTransactionCode = () =>
  randomCharacters("ABCDEFGHIJKLMNOPQRSTUVWXYZ", 3) +
  randomCharacters("0123456789", 3);

// Dummy data for testing the order flow. It is shown only while the inventory
// has no products; remove it once products come from the backend.
const dummyCategories: CategoryItem[] = [
  { id: 1, name: "Staples" },
  { id: 2, name: "Noodles" },
  { id: 3, name: "Seasonings" },
  { id: 4, name: "Bakery" },
  { id: 5, name: "Dairy" },
].map((category) => ({ ...category, unit: "pcs", image: "", description: "" }));

const dummyProducts: ProductItem[] = [
  { id: 1, name: "Croissant butter filling", categoryId: 4, price: 45000, stock: 20 },
  { id: 2, name: "Aqua 600Ml", categoryId: 1, price: 5000, stock: 48 },
  { id: 3, name: "Brown bread 400g", categoryId: 4, price: 37800, stock: 15 },
  { id: 4, name: "Baguette 250g", categoryId: 4, price: 27800, stock: 10 },
  { id: 5, name: "Roti tawar sari roti", categoryId: 4, price: 27800, stock: 18 },
  { id: 6, name: "Indomie Goreng", categoryId: 2, price: 3000, stock: 0 },
  { id: 7, name: "Susu ultra 1L", categoryId: 5, price: 27800, stock: 24 },
  { id: 8, name: "Maestro mayones 200g", categoryId: 3, price: 14300, stock: 16 },
  { id: 9, name: "Ciabatta 500g", categoryId: 4, price: 6500, stock: 3 },
  { id: 10, name: "Burnt cheesecake 1 slice", categoryId: 4, price: 22500, stock: 5 },
  { id: 11, name: "Saos tomat del monte 340ml", categoryId: 3, price: 27800, stock: 14 },
  { id: 12, name: "Danish bread", categoryId: 4, price: 4000, stock: 12 },
  { id: 13, name: "Multi-grain Bread 500g", categoryId: 4, price: 4000, stock: 12 },
  { id: 14, name: "Sari roti sobek coklat", categoryId: 4, price: 27800, stock: 20 },
  { id: 15, name: "Minyak goreng bimoli 1L", categoryId: 1, price: 17500, stock: 3 },
  { id: 16, name: "Biokul plain yogurt", categoryId: 5, price: 12300, stock: 10 },
  { id: 17, name: "Margarin forvita 200g", categoryId: 1, price: 18200, stock: 8 },
  { id: 18, name: "Craft cheddar 175g", categoryId: 5, price: 12300, stock: 9 },
  { id: 19, name: "Mie Sedaap Goreng", categoryId: 2, price: 3500, stock: 30 },
].map((product) => ({ ...product, unit: "pcs", image: "", description: "" }));

const ProductCard = ({
  product,
  canAdd,
  onAdd,
}: {
  product: ProductItem;
  canAdd: boolean;
  onAdd: (product: ProductItem) => void;
}) => (
  <div className="flex flex-col gap-4 bg-containerbg p-2 rounded-xl border border-stroke h-full">
    {product.image ? (
      <img
        src={product.image}
        alt={product.name}
        className="w-full h-33 object-contain"
      />
    ) : (
      <div
        aria-hidden="true"
        className="flex w-full h-33 items-center justify-center rounded-md bg-bg text-stroke"
      >
        <Package size={48} />
      </div>
    )}
    <div className="flex flex-col gap-1">
      <p className="font-semibold text-[16px]">{formatPrice(product.price)}</p>
      <p className="text-[14px] text-textsecondary">{product.name}</p>
      <p
        className={`text-xs ${
          product.stock === 0
            ? "text-warning"
            : product.stock <= 5
              ? "text-alert"
              : "text-primarygreen"
        }`}
      >
        {product.stock === 0 ? "Out of stock" : `${product.stock} in stock`}
      </p>
    </div>

    <button
      type="button"
      aria-label={`Add ${product.name} to order list`}
      disabled={!canAdd}
      onClick={() => onAdd(product)}
      className="mt-auto bg-accent py-2 text-white rounded-md flex justify-center items-center cursor-pointer disabled:bg-textsecondary disabled:cursor-not-allowed"
    >
      <span className="text-sm">Add to list +</span>
    </button>
  </div>
);

const Transaction = () => {
  const { categories, products } = useInventory();
  const location = useLocation();
  const navigate = useNavigate();
  const returnedOrder = location.state as TransactionLocationState;
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null
  );
  const [orderItems, setOrderItems] = useState<OrderItem[]>(
    () => returnedOrder?.orderItems ?? []
  );
  const [orderCode] = useState(
    () => returnedOrder?.orderCode ?? createTransactionCode()
  );

  const isUsingDummyData = products.length === 0;
  const productList = isUsingDummyData ? dummyProducts : products;
  const categoryList = isUsingDummyData ? dummyCategories : categories;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleProducts = productList.filter(
    (product) =>
      (selectedCategoryId === null ||
        product.categoryId === selectedCategoryId) &&
      product.name.toLowerCase().includes(normalizedQuery)
  );

  const orderLines = orderItems.flatMap((item) => {
    const product = productList.find((p) => p.id === item.productId);
    return product ? [{ product, quantity: item.quantity }] : [];
  });
  const total = orderLines.reduce(
    (sum, { product, quantity }) => sum + product.price * quantity,
    0
  );
  const isOrderEmpty = orderLines.length === 0;

  const getQuantity = (productId: number) =>
    orderItems.find((item) => item.productId === productId)?.quantity ?? 0;

  const addToOrder = (product: ProductItem) => {
    setOrderItems((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (!existing) {
        return product.stock > 0
          ? [...prev, { productId: product.id, quantity: 1 }]
          : prev;
      }
      return prev.map((item) =>
        item.productId === product.id
          ? { ...item, quantity: Math.min(item.quantity + 1, product.stock) }
          : item
      );
    });
  };

  const removeFromOrder = (productId: number) => {
    setOrderItems((prev) =>
      prev.filter((item) => item.productId !== productId)
    );
  };

  // Quantity is capped at the available stock; going below 1 removes the line.
  const setQuantity = (product: ProductItem, quantity: number) => {
    if (quantity < 1) {
      removeFromOrder(product.id);
      return;
    }
    const nextQuantity = Math.min(quantity, product.stock);
    setOrderItems((prev) =>
      prev.map((item) =>
        item.productId === product.id
          ? { ...item, quantity: nextQuantity }
          : item
      )
    );
  };

  const checkout = () => {
    const order: PaymentOrder = {
      code: orderCode,
      items: orderLines.map(({ product, quantity }) => ({
        productId: product.id,
        name: product.name,
        price: product.price,
        quantity,
      })),
    };
    navigate("/payment", { state: { order } });
  };

  const categoryFilters = [
    { id: null, name: "All" },
    ...categoryList.map((category) => ({ id: category.id, name: category.name })),
  ];

  return (
    <div className="h-fit w-full">
      <h1 className="sr-only">Transaction</h1>

      <Link
        to="/dashboard"
        aria-label="Back to dashboard"
        className="block w-fit cursor-pointer text-textsecondary mb-8"
      >
        <ArrowLeft size={52} />
      </Link>

      <div className="flex flex-col laptop:flex-row items-start gap-14">
        <section aria-label="Products" className="w-full min-w-0 laptop:flex-1">
          <div className="flex gap-2 px-3 py-3 bg-containerbg rounded-xl border-stroke border mb-6 items-center focus-within:border-accent">
            <Search className="text-textsecondary" size={16} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Product"
              aria-label="Search product"
              className="w-full bg-transparent text-[16px] outline-none placeholder:text-textsecondary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mb-10">
            <div className="flex items-center gap-2 text-base text-textsecondary">
              <Funnel size={16} aria-hidden="true" />
              <span id="category-filter-label">Filter by category:</span>
            </div>
            <div
              role="group"
              aria-labelledby="category-filter-label"
              className="flex flex-wrap items-center gap-6"
            >
              {categoryFilters.map((filter) => {
                const isActive = selectedCategoryId === filter.id;
                return (
                  <button
                    key={filter.id ?? "all"}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSelectedCategoryId(filter.id)}
                    className={`rounded-lg px-5 py-1 text-base capitalize cursor-pointer ${
                      isActive
                        ? "bg-accent text-white"
                        : "text-textsecondary hover:text-accent"
                    }`}
                  >
                    {filter.name}
                  </button>
                );
              })}
            </div>
          </div>

          {visibleProducts.length === 0 ? (
            <p className="text-textsecondary text-[16px] text-center">
              {productList.length === 0
                ? "the products will be displayed here"
                : "No products match your search"}
            </p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(11.25rem,1fr))] gap-5">
              {visibleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  canAdd={getQuantity(product.id) < product.stock}
                  onAdd={addToOrder}
                />
              ))}
            </div>
          )}
        </section>

        <aside
          aria-labelledby="order-list-title"
          className="w-full laptop:w-[40%] laptop:max-w-152.5 laptop:shrink-0 laptop:mt-10"
        >
          <div className="flex items-center justify-between px-3 mb-12">
            <h2 id="order-list-title" className="text-xl">
              Order List
            </h2>
            <button
              type="button"
              onClick={() => setOrderItems([])}
              disabled={isOrderEmpty}
              className="rounded-md bg-secwarning px-3 py-1.5 text-base text-warning cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              Remove all
            </button>
          </div>

          <div className="overflow-y-auto laptop:h-146">
            {isOrderEmpty ? (
              <p className="py-10 text-center text-sm text-textsecondary">
                No items added yet
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {orderLines.map(({ product, quantity }) => (
                  <li
                    key={product.id}
                    className="flex items-center justify-between gap-4 rounded-md bg-secaccent px-5 py-4.5"
                  >
                    <p className="text-sm">{product.name}</p>

                    <div className="flex shrink-0 items-center gap-6">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Increase ${product.name} quantity`}
                          disabled={quantity >= product.stock}
                          onClick={() => setQuantity(product, quantity + 1)}
                          className="flex size-5.5 items-center justify-center rounded-full bg-secaccent text-accent cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Plus size={14} />
                        </button>
                        <span className="min-w-6 text-center text-xs">
                          x{quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Decrease ${product.name} quantity`}
                          onClick={() => setQuantity(product, quantity - 1)}
                          className="flex size-5.5 items-center justify-center rounded-full bg-secaccent text-accent cursor-pointer"
                        >
                          <Minus size={14} />
                        </button>
                      </div>

                      <p className="min-w-24 text-right font-medium text-accent">
                        {formatPrice(product.price * quantity)}
                      </p>

                      <button
                        type="button"
                        aria-label={`Remove ${product.name} from order list`}
                        onClick={() => removeFromOrder(product.id)}
                        className="text-warning cursor-pointer"
                      >
                        <X size={20} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between border-y-2 border-stroke px-4 py-9">
            <p className="text-xl">Total</p>
            <p className="text-xl font-bold text-accent">
              <span className="sr-only">Order total: </span>
              <data value={total}>{formatPrice(total)}</data>
            </p>
          </div>

          <div className="flex justify-center gap-10 mt-10">
            <button
              type="button"
              disabled={isOrderEmpty}
              className="w-45 rounded-lg bg-secaccent py-3 text-xl font-medium text-accent cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              disabled={isOrderEmpty}
              onClick={checkout}
              className="w-45 rounded-lg bg-accent py-3 text-xl font-medium text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              Checkout
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default Transaction;
