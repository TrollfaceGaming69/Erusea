import { ArrowLeft, Search, SquarePen } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AddProduct from "../components/overlays/AddProduct";
import { useInventory, type ProductItem } from "../context/InventoryContext";

const formatPrice = (price: number) => `Rp ${price.toLocaleString("id-ID")}`;

const ProductCard = ({
  product,
  onEdit,
}: {
  product: ProductItem;
  onEdit: (product: ProductItem) => void;
}) => (
  <div className="flex flex-col gap-4 bg-containerbg p-2 rounded-xl border border-stroke w-fit">
    <img
      src={product.image || undefined}
      alt={product.name}
      className="w-43.5 h-30 object-cover"
    />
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
        {product.stock} in stock
      </p>
    </div>

    <button
      type="button"
      aria-label={`Edit ${product.name}`}
      onClick={() => onEdit(product)}
      className="bg-accent py-2 text-white rounded-md flex justify-center items-center gap-1 cursor-pointer"
    >
      <SquarePen size={12} />
      <span className="text-sm">Edit</span>
    </button>
  </div>
);

const Category = () => {
  const { categories, products } = useInventory();
  const location = useLocation();
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState("");

  const stateCategoryId = (location.state as { categoryId?: number } | null)
    ?.categoryId;
  const currentCategory =
    categories.find((c) => c.id === stateCategoryId) ?? categories[0];

  const categoryTitle = currentCategory
    ? currentCategory.name.charAt(0).toUpperCase() +
      currentCategory.name.slice(1)
    : "Category";

  const categoryProducts = products.filter(
    (product) =>
      product.categoryId === currentCategory?.id &&
      product.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const totalStocks = categoryProducts.reduce((sum, p) => sum + p.stock, 0);
  const outOfStock = categoryProducts.filter((p) => p.stock === 0);
  const almostOutOfStock = categoryProducts.filter(
    (p) => p.stock > 0 && p.stock <= 5
  );
  const inStock = categoryProducts.filter((p) => p.stock > 5);

  return (
    <div className="mt-5 h-fit w-full">
      <div className="flex flex-col gap-10 mb-20">
        <Link
          to="/inventory"
          aria-label="Back to inventory"
          className="w-fit cursor-pointer"
        >
          <ArrowLeft size={52} />
        </Link>
        <h1 className="font-bold text-[40px]">{categoryTitle}</h1>
      </div>

      <div className="flex justify-between">
        <h1 className="font-medium text-xl">Add or manage products</h1>
        <div className="flex justify-between gap-3">
          <div className="flex flex-col bg-secaccent rounded-xl px-3.5 py-2">
            <h1 className="text-accent text-xl">{categoryProducts.length}</h1>
            <p className="text-textsecondary text-xs">product types</p>
          </div>

          <div className="flex flex-col bg-[#F3F4F6] rounded-xl px-3.5 py-2">
            <h1 className="text-textprimary text-xl">{totalStocks}</h1>
            <p className="text-textsecondary text-xs">total stocks</p>
          </div>
        </div>
      </div>

      <div className="flex gap-2 px-3 py-3 bg-containerbg rounded-xl border-stroke border mt-5 mb-10 items-center">
        <Search className="text-textsecondary" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="search product"
          className="w-full bg-transparent text-[16px] fhd:text-sm outline-none placeholder:text-textsecondary"
        />
      </div>

      <button
        className="bg-accent text-white font-medium text-xl rounded-[10px] px-10 py-4 my-12 cursor-pointer"
        onClick={() => {
          setEditingProduct(null);
          setIsAddProductOpen(true);
        }}
        type="button"
      >
        Add new product
      </button>

      {isAddProductOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => {
            setIsAddProductOpen(false);
            setEditingProduct(null);
          }}
        >
          <div
            aria-modal="true"
            className="max-h-full max-w-full overflow-auto"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <AddProduct
              onClose={() => {
                setIsAddProductOpen(false);
                setEditingProduct(null);
              }}
              defaultCategoryId={currentCategory?.id}
              productToEdit={editingProduct}
            />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-11.5 mt-20">
        {categoryProducts.length === 0 ? (
          <p className="text-textsecondary text-[16px] text-center">
            the products will be displayed here
          </p>
        ) : (
          <>
            {outOfStock.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-warning">Out of stock</p>
                <div className="grid grid-cols-6 gap-2">
                  {outOfStock.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onEdit={(p) => {
                        setEditingProduct(p);
                        setIsAddProductOpen(true);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {almostOutOfStock.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-alert">Almost out of stock</p>
                <div className="grid grid-cols-6 gap-2">
                  {almostOutOfStock.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onEdit={(p) => {
                        setEditingProduct(p);
                        setIsAddProductOpen(true);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {inStock.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-primarygreen">in stock</p>
                <div className="grid grid-cols-6 gap-2">
                  {inStock.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onEdit={(p) => {
                        setEditingProduct(p);
                        setIsAddProductOpen(true);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Category;
