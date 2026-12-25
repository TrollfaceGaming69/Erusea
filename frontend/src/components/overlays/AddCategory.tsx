import { useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useInventory, type CategoryItem } from "../../context/InventoryContext";
import { toFormErrors } from "../../lib/formErrors";
import {
  ACCEPTED_IMAGE_TYPES,
  IMAGE_HINT,
  prepareImageForUpload,
  validateImageFile,
} from "../../lib/image";
import ConfirmDelete from "./ConfirmDelete";

type AddCategoryProps = {
  onClose: () => void;
  categoryToEdit?: CategoryItem | null;
};

type CategoryErrors = {
  name?: string;
  unit?: string;
  description?: string;
  image?: string;
};

// Where the API's field errors are shown in this form
const API_FIELDS = {
  category_name: "name",
  unit: "unit",
  desc: "description",
  image: "image",
} as const;

// Warns that the category's products are deleted with it.
const deleteCategoryMessage = (name: string, productCount: number) => {
  const productsNote =
    productCount === 0
      ? ""
      : ` Its ${productCount} ${productCount === 1 ? "product" : "products"} will be deleted too.`;
  return `"${name}" will be deleted.${productsNote} This can't be undone.`;
};

const AddCategory = ({ onClose, categoryToEdit }: AddCategoryProps) => {
  const { categories, products, addCategory, updateCategory, deleteCategory } =
    useInventory();
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const isEditMode = Boolean(categoryToEdit);
  const [name, setName] = useState(categoryToEdit?.name ?? "");
  const [unit, setUnit] = useState(categoryToEdit?.unit ?? "");
  const [description, setDescription] = useState(
    categoryToEdit?.description ?? ""
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [errors, setErrors] = useState<CategoryErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // A file that's too big or not an image is rejected right away, and the
  // previously chosen file stays
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const imageError = validateImageFile(file);
    setErrors((prev) => ({ ...prev, image: imageError ?? undefined }));
    if (imageError) return;

    setFileName(file.name);
    setImageFile(file);
    setRemoveImage(false);
  };

  const confirmDelete = async (id: number) => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteCategory(id);
      onClose();
    } catch (error) {
      setDeleteError(toFormErrors(error, {}).formError);
      setIsDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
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

    setErrors({});
    setFormError(null);
    setIsSaving(true);

    try {
      const payload = {
        name: trimmedName,
        unit: trimmedUnit,
        description: description.trim(),
        imageFile: imageFile && (await prepareImageForUpload(imageFile)),
        ...(removeImage ? { removeImage: true } : {}),
      };

      if (categoryToEdit) {
        await updateCategory(categoryToEdit.id, payload);
      } else {
        await addCategory(payload);
      }
      onClose();
    } catch (error) {
      // The overlay stays open so nothing typed is lost
      const { fieldErrors, formError: message } = toFormErrors(error, API_FIELDS);
      setErrors(fieldErrors);
      setFormError(message);
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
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
            accept={ACCEPTED_IMAGE_TYPES}
            aria-label="Category image file"
            onChange={handleFileChange}
            className="hidden"
          />
          <div
            className={`flex justify-start px-5 py-2 border rounded-xl ${
              errors.image ? "border-warning" : "border-stroke"
            }`}
          >
            <div className="flex justify-between gap-4 items-center">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bg-accent rounded-xl text-white py-2 px-6 cursor-pointer"
              >
                <span className="font-medium text-[16px]">Choose file</span>
              </button>
              <p className="text-[16px] text-textsecondary">
                {removeImage
                  ? "The image will be removed"
                  : fileName ||
                    (categoryToEdit?.image ? "Keeping the current image" : "No file chosen")}
              </p>
              {categoryToEdit?.image && !imageFile && (
                <button
                  type="button"
                  onClick={() => setRemoveImage((prev) => !prev)}
                  className="text-sm text-warning cursor-pointer underline"
                >
                  {removeImage ? "Undo" : "Remove image"}
                </button>
              )}
            </div>
          </div>
          <p className="text-sm text-textsecondary">{IMAGE_HINT}</p>
          {errors.image && (
            <p className="text-sm text-warning">{errors.image}</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="category-description" className="">
            Description
          </label>
          <textarea
            id="category-description"
            placeholder="Category description......"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errors.description) {
                setErrors((prev) => ({ ...prev, description: undefined }));
              }
            }}
            className={`border rounded-xl py-3 px-2 ${
              errors.description ? "border-warning" : "border-stroke"
            }`}
          />
          {errors.description && (
            <p className="text-sm text-warning">{errors.description}</p>
          )}
        </div>
      </div>

      {formError && (
        <p
          role="alert"
          className="mx-11.75 mb-6 rounded-xl bg-secwarning px-4 py-3 text-sm text-warning"
        >
          {formError}
        </p>
      )}

      <div className="flex justify-end gap-4 px-11.75 pb-10">
        <button
          type="submit"
          disabled={isSaving}
          className="font-medium text-xl bg-accent rounded-xl px-8 py-4 text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSaving ? "Saving…" : isEditMode ? "Save Changes" : "Add Category"}
        </button>
        {isEditMode && (
          <button
            type="button"
            disabled={isSaving}
            onClick={() => {
              setDeleteError(null);
              setIsConfirmDeleteOpen(true);
            }}
            className="font-medium text-xl bg-warning rounded-xl px-8 py-4 text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            Delete Category
          </button>
        )}
      </div>

      {categoryToEdit && isConfirmDeleteOpen && (
        <ConfirmDelete
          title="Delete category?"
          message={deleteCategoryMessage(
            categoryToEdit.name,
            products.filter((p) => p.categoryId === categoryToEdit.id).length
          )}
          isDeleting={isDeleting}
          error={deleteError}
          onCancel={() => setIsConfirmDeleteOpen(false)}
          onConfirm={() => void confirmDelete(categoryToEdit.id)}
        />
      )}
    </form>
  );
};

export default AddCategory;