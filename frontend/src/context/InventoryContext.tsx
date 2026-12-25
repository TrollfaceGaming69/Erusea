import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as api from "../lib/api";
import type { ApiCategory, ApiProduct } from "../lib/api";

export type CategoryItem = {
  id: number;
  name: string;
  unit: string;
  image: string;
  description: string;
};

export type ProductItem = {
  id: number;
  name: string;
  categoryId: number;
  price: number;
  unit: string;
  stock: number;
  image: string;
  description: string;
};

/**
 * What the category and product overlays save. "imageFile" uploads a new
 * image and "removeImage" clears the current one; leaving both out keeps it.
 */
type ImageChange = {
  imageFile?: File | null;
  removeImage?: boolean;
};

export type CategoryFormInput = Omit<CategoryItem, "id" | "image"> & ImageChange;
export type ProductFormInput = Omit<ProductItem, "id" | "image"> & ImageChange;

/** Where the inventory is in loading from the API. */
type LoadStatus = "idle" | "loading" | "loaded" | "error";

type InventoryContextValue = {
  categories: CategoryItem[];
  products: ProductItem[];
  /** True until the first load finishes, so pages can show skeletons. */
  isLoading: boolean;
  /** The message to show when the inventory couldn't be loaded. */
  loadError: string | null;
  /** Admins always can; employees need the Manage Inventory permission. */
  canManageInventory: boolean;
  ensureLoaded: () => void;
  retryLoad: () => void;
  reset: () => void;
  /** Each of these saves through the API and throws an ApiError when it fails. */
  addCategory: (category: CategoryFormInput) => Promise<CategoryItem>;
  updateCategory: (id: number, updated: CategoryFormInput) => Promise<CategoryItem>;
  deleteCategory: (id: number) => Promise<void>;
  addProduct: (product: ProductFormInput) => Promise<ProductItem>;
  updateProduct: (id: number, updated: ProductFormInput) => Promise<ProductItem>;
  deleteProduct: (id: number) => Promise<void>;
  /** Lowers product stock in memory after a completed sale. */
  applySale: (items: { productId: number; quantity: number }[]) => void;
};

const MANAGE_INVENTORY = "Manage Inventory";

const isEmployee = () => sessionStorage.getItem("role") === "user";

const toCategoryItem = (category: ApiCategory): CategoryItem => ({
  id: category.id,
  name: category.category_name,
  unit: category.unit,
  image: category.img_url ?? "",
  description: category.desc ?? "",
});

const toProductItem = (product: ApiProduct): ProductItem => ({
  id: product.id,
  name: product.product_name,
  categoryId: Number(product.id_cat),
  price: product.price,
  unit: product.measurement_unit,
  stock: product.stock,
  image: product.img_url ?? "",
  description: product.desc ?? "",
});

// An empty description is saved as no description
const toApiDescription = (description: string) => description.trim() || null;

const toApiImage = ({ imageFile, removeImage }: ImageChange) => ({
  image: imageFile ?? undefined,
  remove_image: removeImage ? true : undefined,
});

const toApiCategory = (category: CategoryFormInput): api.CategoryInput => ({
  category_name: category.name,
  unit: category.unit,
  desc: toApiDescription(category.description),
  ...toApiImage(category),
});

const toApiProduct = (product: ProductFormInput): api.ProductInput => ({
  id_cat: product.categoryId,
  product_name: product.name,
  price: product.price,
  stock: product.stock,
  measurement_unit: product.unit,
  desc: toApiDescription(product.description),
  ...toApiImage(product),
});

// The API lists both by name, so new and renamed items take the same place
const byName = <T extends { name: string }>(items: T[]) =>
  [...items].sort((a, b) => a.name.localeCompare(b.name));

const replaceById = <T extends { id: number; name: string }>(items: T[], item: T) =>
  byName(items.some((existing) => existing.id === item.id)
    ? items.map((existing) => (existing.id === item.id ? item : existing))
    : [...items, item]);

const InventoryContext = createContext<InventoryContextValue | null>(null);

/**
 * Holds the store's categories and products, loaded from the API the first
 * time a page uses them. Every change is saved through the API first, and
 * the page updates from the API's answer.
 */
export const InventoryProvider = ({ children }: { children: ReactNode }) => {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [status, setStatus] = useState<LoadStatus>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [canManageInventory, setCanManageInventory] = useState(false);
  const statusRef = useRef<LoadStatus>("idle");
  // Bumped by reset(), so a load that finishes after logout is ignored
  const generationRef = useRef(0);

  const updateStatus = useCallback((next: LoadStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const load = useCallback(async () => {
    const generation = generationRef.current;
    updateStatus("loading");
    setLoadError(null);

    try {
      const [apiCategories, apiProducts, me] = await Promise.all([
        api.fetchCategories(),
        api.fetchProducts(),
        isEmployee() ? api.fetchMe() : Promise.resolve(null),
      ]);
      if (generation !== generationRef.current) return;

      setCategories(apiCategories.map(toCategoryItem));
      setProducts(apiProducts.map(toProductItem));
      setCanManageInventory(me === null || me.permissions.includes(MANAGE_INVENTORY));
      updateStatus("loaded");
    } catch (error) {
      if (generation !== generationRef.current) return;

      setLoadError(
        error instanceof api.ApiError ? error.message : "Couldn't load the inventory. Please try again."
      );
      updateStatus("error");
    }
  }, [updateStatus]);

  // Loads once; a page opened after a failed load tries again
  const ensureLoaded = useCallback(() => {
    if (statusRef.current === "idle" || statusRef.current === "error") {
      void load();
    }
  }, [load]);

  const retryLoad = useCallback(() => {
    if (statusRef.current !== "loading") void load();
  }, [load]);

  // Forget the inventory when someone logs out or another account logs in
  const reset = useCallback(() => {
    generationRef.current += 1;
    setCategories([]);
    setProducts([]);
    setCanManageInventory(false);
    setLoadError(null);
    updateStatus("idle");
  }, [updateStatus]);

  const addCategory = async (category: CategoryFormInput) => {
    const saved = toCategoryItem(await api.createCategory(toApiCategory(category)));
    setCategories((prev) => replaceById(prev, saved));
    return saved;
  };

  const updateCategory = async (id: number, updated: CategoryFormInput) => {
    const saved = toCategoryItem(await api.updateCategory(id, toApiCategory(updated)));
    setCategories((prev) => replaceById(prev, saved));
    return saved;
  };

  // Deleting a category also deletes its products, like the database does.
  const deleteCategory = async (id: number) => {
    await api.deleteCategory(id);
    setCategories((prev) => prev.filter((cat) => cat.id !== id));
    setProducts((prev) => prev.filter((prod) => prod.categoryId !== id));
  };

  const addProduct = async (product: ProductFormInput) => {
    const saved = toProductItem(await api.createProduct(toApiProduct(product)));
    setProducts((prev) => replaceById(prev, saved));
    return saved;
  };

  const updateProduct = async (id: number, updated: ProductFormInput) => {
    const saved = toProductItem(await api.updateProduct(id, toApiProduct(updated)));
    setProducts((prev) => replaceById(prev, saved));
    return saved;
  };

  const deleteProduct = async (id: number) => {
    await api.deleteProduct(id);
    setProducts((prev) => prev.filter((prod) => prod.id !== id));
  };

  const applySale = useCallback((items: { productId: number; quantity: number }[]) => {
    const soldById = new Map<number, number>();
    for (const item of items) {
      soldById.set(item.productId, (soldById.get(item.productId) ?? 0) + item.quantity);
    }
    setProducts((prev) =>
      prev.map((prod) => {
        const sold = soldById.get(prod.id);
        return sold ? { ...prod, stock: Math.max(0, prod.stock - sold) } : prod;
      })
    );
  }, []);

  return (
    <InventoryContext.Provider
      value={{
        categories,
        products,
        isLoading: status === "idle" || status === "loading",
        loadError: status === "error" ? loadError : null,
        canManageInventory: !isEmployee() || canManageInventory,
        ensureLoaded,
        retryLoad,
        reset,
        addCategory,
        updateCategory,
        deleteCategory,
        addProduct,
        updateProduct,
        deleteProduct,
        applySale,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
};

const useInventoryContext = () => {
  const context = useContext(InventoryContext);
  if (!context) {
    throw new Error("useInventory must be used within an InventoryProvider");
  }
  return context;
};

/** The store's inventory. Loads it from the API the first time it's used. */
export const useInventory = () => {
  const context = useInventoryContext();
  const { ensureLoaded } = context;

  useEffect(() => {
    ensureLoaded();
  }, [ensureLoaded]);

  return context;
};

/**
 * Clears the loaded inventory, without loading it. Used when logging in or
 * out, so the next account never sees the previous account's store.
 */
export const useResetInventory = () => useInventoryContext().reset;
