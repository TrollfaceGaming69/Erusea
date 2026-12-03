import { useState, useRef, useEffect } from "react";
import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";
import { useInventory, type ProductItem } from "../../context/InventoryContext";

type AddProductProps = {
  onClose: () => void;
  defaultCategoryId?: number;
  productToEdit?: ProductItem | null;
};

type ProductErrors = {
  name?: string;
  category?: string;
  price?: string;
  unit?: string;
};

const AddProduct = ({
  onClose,
  defaultCategoryId,
  productToEdit,
}: AddProductProps) => {
  const { categories, addProduct, updateProduct } = useInventory();
  const isEditMode = Boolean(productToEdit);
  const [name, setName] = useState(productToEdit?.name ?? "");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    productToEdit?.categoryId ?? defaultCategoryId ?? null
  );
  const [price, setPrice] = useState(
    productToEdit ? String(productToEdit.price) : ""
  );
  const [unit, setUnit] = useState(productToEdit?.unit ?? "");
  const [stock, setStock] = useState(
    productToEdit ? String(productToEdit.stock) : "0"
  );
  const [description, setDescription] = useState(
    productToEdit?.description ?? ""
  );
  const [image, setImage] = useState(productToEdit?.image ?? "");
  const [fileName, setFileName] = useState("");
  const [errors, setErrors] = useState<ProductErrors>({});

  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedCategory = categories.find(
    (c) => c.id === selectedCategoryId
  );

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsCategoryOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImage(URL.createObjectURL(file));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: ProductErrors = {};

    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();
    const numericPrice = Number(price.replace(/[^0-9.]/g, ""));

    if (!trimmedName) {
      newErrors.name = "Product name is required";
    }
    if (!selectedCategoryId) {
      newErrors.category = "Please select a category";
    }
    if (!price.trim() || Number.isNaN(numericPrice) || numericPrice <= 0) {
      newErrors.price = "Please enter a valid price";
    }
    if (!trimmedUnit) {
      newErrors.unit = "Unit is required";
    }

    if (Object.keys(newErrors).length > 0 || !selectedCategoryId) {
      setErrors(newErrors);
      return;
    }

    const payload = {
      name: trimmedName,
      categoryId: selectedCategoryId,
      price: numericPrice,
      unit: trimmedUnit,
      stock: Math.max(0, parseInt(stock || "0", 10) || 0),
      image,
      description: description.trim(),
    };

    if (productToEdit) {
      updateProduct(productToEdit.id, payload);
    } else {
      addProduct(payload);
    }

    onClose();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-containerbg rounded-3xl w-285.5"
    >
      <div className="flex gap-4 items-center px-10 py-6 border-b border-stroke">
        <button
          aria-label="Close add product overlay"
          onClick={onClose}
          type="button"
          className="cursor-pointer"
        >
          <ArrowLeft size={52} />
        </button>
        <h1 className="font-medium text-[32px]">
          {isEditMode ? "Edit Product" : "Add Product"}
        </h1>
      </div>

      <div className="mx-11.75 mt-10 flex flex-col gap-7.5 border-b border-stroke mb-10 pb-10">
        <div className="grid grid-cols-2 gap-8">
          <div className="flex flex-col gap-2">
            <label htmlFor="product-name" className="">
              Name<span className="text-warning">*</span>
            </label>
            <input
              id="product-name"
              type="text"
              placeholder="Product name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) {
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }
              }}
              className={`border rounded-xl py-3 px-2 ${
                errors.name ? "border-warning" : "border-stroke"
              }`}
            />
            {errors.name && (
              <p className="text-sm text-warning">{errors.name}</p>
            )}
          </div>

          <div className="flex flex-col gap-2 relative" ref={dropdownRef}>
            <p className="">
              Category<span className="text-warning">*</span>
            </p>
            <button
              type="button"
              className={`border rounded-xl py-3 px-2 flex justify-between items-center cursor-pointer text-left ${
                errors.category ? "border-warning" : "border-stroke"
              }`}
              onClick={() => setIsCategoryOpen(!isCategoryOpen)}
            >
              <span
                className={`text-[16px] capitalize ${
                  selectedCategory ? "text-textprimary" : "text-textsecondary"
                }`}
              >
                {selectedCategory ? selectedCategory.name : "Select a category"}
              </span>
              <ChevronDown
                className={`transition-transform duration-200 ${
                  isCategoryOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {errors.category && (
              <p className="text-sm text-warning">{errors.category}</p>
            )}

            {isCategoryOpen && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-containerbg border border-stroke rounded-xl shadow-lg z-10 overflow-hidden max-h-60 overflow-y-auto">
                {categories.map((category) => (
                  <div
                    key={category.id}
                    onClick={() => {
                      setSelectedCategoryId(category.id);
                      setIsCategoryOpen(false);
                      if (errors.category) {
                        setErrors((prev) => ({ ...prev, category: undefined }));
                      }
                    }}
                    className={`px-4 py-3 text-[16px] capitalize cursor-pointer hover:bg-secaccent transition-colors ${
                      selectedCategoryId === category.id
                        ? "bg-secaccent text-accent font-medium"
                        : ""
                    }`}
                  >
                    {category.name}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="product-price" className="">
              Price<span className="text-warning">*</span>
            </label>
            <input
              id="product-price"
              type="text"
              placeholder="Rp."
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                if (errors.price) {
                  setErrors((prev) => ({ ...prev, price: undefined }));
                }
              }}
              className={`border rounded-xl py-3 px-2 ${
                errors.price ? "border-warning" : "border-stroke"
              }`}
            />
            {errors.price && (
              <p className="text-sm text-warning">{errors.price}</p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="product-unit" className="">
              Unit<span className="text-warning">*</span>
            </label>
            <input
              id="product-unit"
              type="text"
              placeholder="e.g., kg, piece, liter. gr."
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value);
                if (errors.unit) {
                  setErrors((prev) => ({ ...prev, unit: undefined }));
                }
              }}
              className={`border rounded-xl py-3 px-2 ${
                errors.unit ? "border-warning" : "border-stroke"
              }`}
            />
            {errors.unit && (
              <p className="text-sm text-warning">{errors.unit}</p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="product-stock" className="">
              Stock
            </label>
            <div className="border border-stroke rounded-xl flex items-center justify-between px-2">
              <input
                id="product-stock"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={stock}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/[^0-9]/g, "");
                  setStock(digitsOnly);
                }}
                className="w-full py-3 outline-none bg-transparent"
              />
              <div className="flex flex-col">
                <button
                  type="button"
                  aria-label="Increase stock"
                  onClick={() =>
                    setStock(String((parseInt(stock || "0", 10) || 0) + 1))
                  }
                  className="cursor-pointer text-textsecondary hover:text-textprimary leading-none"
                >
                  <ChevronUp size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Decrease stock"
                  onClick={() =>
                    setStock(
                      String(Math.max(0, (parseInt(stock || "0", 10) || 0) - 1))
                    )
                  }
                  className="cursor-pointer text-textsecondary hover:text-textprimary leading-none"
                >
                  <ChevronDown size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-[16px]">Product Image</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="flex justify-start px-5 py-2 border border-stroke rounded-xl">
            <div className="flex justify-between gap-4 items-center">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bg-accent rounded-xl text-white py-2 px-6 cursor-pointer"
              >
                <span className="font-medium text-[16px]">Choose file</span>
              </button>
              <p className="text-[16px] text-textsecondary">
                {fileName || "No file chosen"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="product-description" className="">
            Description
          </label>
          <textarea
            id="product-description"
            placeholder="product description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="border border-stroke rounded-xl py-3 px-2"
          />
        </div>
      </div>

      <div className="flex justify-end px-11.75 pb-10">
        <button
          type="submit"
          className="font-medium text-xl bg-accent rounded-xl px-8 py-4 text-white cursor-pointer"
        >
          {isEditMode ? "Save Changes" : "Add Product"}
        </button>
      </div>
    </form>
  );
};

export default AddProduct;
