import { useState } from "react";
import { Search } from "lucide-react";
import { Link } from "react-router-dom";
import { useInventory, type CategoryItem } from "../context/InventoryContext";
import AddCategory from "../components/overlays/AddCategory";

const Inventory = () => {
  const { categories, products } = useInventory();
  const [searchQuery, setSearchQuery] = useState("");
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(
    null
  );

  const filteredCategories = categories.filter((category) =>
    category.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="mt-10 h-fit w-full">
      <div className="flex justify-between">
        <h1 className="font-medium text-xl">Add or manage inventory</h1>

        <div className="flex justify-between gap-3">
          <div className="flex flex-col bg-secaccent rounded-xl px-3.5 py-2">
            <h1 className="text-accent text-xl">{categories.length}</h1>
            <p className="text-textsecondary text-xs">categories</p>
          </div>

          <div className="flex flex-col bg-[#F3F4F6] rounded-xl px-3.5 py-2">
            <h1 className="text-textprimary text-xl">{products.length}</h1>
            <p className="text-textsecondary text-xs">product types</p>
          </div>
        </div>
      </div>

      <div className="flex gap-2 px-3 py-3 bg-containerbg rounded-xl border-stroke border mt-5 mb-10 items-center">
        <Search className="text-textsecondary" size={16} />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="search category"
          className="w-full bg-transparent text-[16px] fhd:text-sm outline-none placeholder:text-textsecondary"
        />
      </div>

      <p className="text-textsecondary text-[16px] fhd:text-sm">
        List of your categories
      </p>
      <div className="flex flex-col gap-4 my-2">
        {filteredCategories.map((category) => {
          const categoryProducts = products.filter(
            (p) => p.categoryId === category.id
          );
          const totalInventory = categoryProducts.reduce(
            (sum, p) => sum + p.stock,
            0
          );

          return (
            <Link
              key={category.id}
              to="/category"
              state={{ categoryId: category.id }}
              aria-label={`Open ${category.name} category`}
              className="bg-containerbg rounded-xl border border-stroke flex gap-10 px-6 py-4"
            >
              <div className="flex justify-between gap-2 items-center">
                <img
                  src={category.image || "/frontend/public/sunday pf.png"}
                  alt=""
                  className="w-14 h-14 border object-cover"
                />
                <p className="text-[16px]">{category.name}</p>
              </div>

              <div className="flex gap-6 border-l-2 border-stroke px-4 w-full">
                <div className="flex flex-col gap-1">
                  <h1 className="text-[18px]">{categoryProducts.length}</h1>
                  <p className="text-xs text-textsecondary">Product types</p>
                </div>

                <div className="flex flex-col gap-1">
                  <h1 className="text-[18px]">{totalInventory}</h1>
                  <p className="text-xs text-textsecondary">Total inventory</p>
                </div>
              </div>

              <button
                type="button"
                aria-label={`Edit ${category.name} category`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setEditingCategory(category);
                  setIsAddCategoryOpen(true);
                }}
                className="self-center py-2 px-6 text-sm text-white rounded-md bg-accent cursor-pointer"
              >
                Edit
              </button>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setEditingCategory(null);
            setIsAddCategoryOpen(true);
          }}
          className="flex justify-center bg-secaccent border-accent border-2 border-dashed py-5 rounded-xl cursor-pointer w-full"
        >
          <span className="text-[16px] text-accent font-medium">
            Add new category +
          </span>
        </button>
      </div>

      {isAddCategoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => {
            setIsAddCategoryOpen(false);
            setEditingCategory(null);
          }}
        >
          <div
            aria-modal="true"
            className="max-h-full max-w-full overflow-auto"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <AddCategory
              onClose={() => {
                setIsAddCategoryOpen(false);
                setEditingCategory(null);
              }}
              categoryToEdit={editingCategory}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
