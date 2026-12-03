import { useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useInventory, type CategoryItem } from "../../context/InventoryContext";

type AddCategoryProps = {
  onClose: () => void;
  categoryToEdit?: CategoryItem | null;
};

type CategoryErrors = {
  name?: string;
  unit?: string;
};

const AddCategory = ({ onClose, categoryToEdit }: AddCategoryProps) => {
  const { categories, addCategory, updateCategory } = useInventory();
  const isEditMode = Boolean(categoryToEdit);
  const [name, setName] = useState(categoryToEdit?.name ?? "");
  const [unit, setUnit] = useState(categoryToEdit?.unit ?? "");
  const [description, setDescription] = useState(
    categoryToEdit?.description ?? ""
  );
  const [image, setImage] = useState(categoryToEdit?.image ?? "");
  const [fileName, setFileName] = useState("");
  const [errors, setErrors] = useState<CategoryErrors>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImage(URL.createObjectURL(file));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: CategoryErrors = {};

    const trimmedName = name.trim();
    const trimmedUnit = unit.trim();

    if (!trimmedName) {
      newErrors.name = "Category name is required";
    } else if (
      categories.some(
        (cat) =>
          cat.id !== categoryToEdit?.id &&
          cat.name.toLowerCase() === trimmedName.toLowerCase()
      )
    ) {
      newErrors.name = "Category already exists";
    }

    if (!trimmedUnit) {
      newErrors.unit = "Unit is required";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const payload = {
      name: trimmedName,
      unit: trimmedUnit,
      image: image || "/frontend/public/sunday pf.png",
      description: description.trim(),
    };

    if (categoryToEdit) {
      updateCategory(categoryToEdit.id, payload);
    } else {
      addCategory(payload);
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
          aria-label="Close add category overlay"
          onClick={onClose}
          type="button"
          className="cursor-pointer"
        >
          <ArrowLeft size={52} />
        </button>
        <h1 className="font-medium text-[32px]">
          {isEditMode ? "Edit Category" : "Add Category"}
        </h1>
      </div>

      <div className="mx-11.75 mt-10 flex flex-col gap-7.5 border-b border-stroke mb-10 pb-10">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <label htmlFor="category-name" className="">
              Name<span className="text-warning">*</span>
            </label>
            <input
              id="category-name"
              type="text"
              placeholder="Category name"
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

          <div className="flex flex-col gap-2">
            <label htmlFor="category-unit" className="">
              Unit<span className="text-warning">*</span>
            </label>
            <input
              id="category-unit"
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
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-[16px]">Category Image</p>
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
          <label htmlFor="category-description" className="">
            Description
          </label>
          <textarea
            id="category-description"
            placeholder="Category description......"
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
          {isEditMode ? "Save Changes" : "Add Category"}
        </button>
      </div>
    </form>
  );
};

export default AddCategory;
