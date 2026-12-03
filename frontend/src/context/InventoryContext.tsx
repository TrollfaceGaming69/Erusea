import { createContext, useContext, useState, type ReactNode } from "react";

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

type NewCategoryInput = Omit<CategoryItem, "id">;
type NewProductInput = Omit<ProductItem, "id">;

type InventoryContextValue = {
  categories: CategoryItem[];
  products: ProductItem[];
  addCategory: (category: NewCategoryInput) => void;
  updateCategory: (id: number, updated: NewCategoryInput) => void;
  addProduct: (product: NewProductInput) => void;
  updateProduct: (id: number, updated: NewProductInput) => void;
};

const initialCategories: CategoryItem[] = [];

const initialProducts: ProductItem[] = [];

const InventoryContext = createContext<InventoryContextValue | null>(null);

export const InventoryProvider = ({ children }: { children: ReactNode }) => {
  const [categories, setCategories] =
    useState<CategoryItem[]>(initialCategories);
  const [products, setProducts] = useState<ProductItem[]>(initialProducts);

  const addCategory = (category: NewCategoryInput) => {
    setCategories((prev) => [
      ...prev,
      {
        ...category,
        id: prev.length > 0 ? Math.max(...prev.map((c) => c.id)) + 1 : 1,
      },
    ]);
  };

  const updateCategory = (id: number, updated: NewCategoryInput) => {
    setCategories((prev) =>
      prev.map((cat) => (cat.id === id ? { ...updated, id } : cat))
    );
  };

  const addProduct = (product: NewProductInput) => {
    setProducts((prev) => [
      ...prev,
      {
        ...product,
        id: prev.length > 0 ? Math.max(...prev.map((p) => p.id)) + 1 : 1,
      },
    ]);
  };

  const updateProduct = (id: number, updated: NewProductInput) => {
    setProducts((prev) =>
      prev.map((prod) => (prod.id === id ? { ...updated, id } : prod))
    );
  };

  return (
    <InventoryContext.Provider
      value={{
        categories,
        products,
        addCategory,
        updateCategory,
        addProduct,
        updateProduct,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
};

export const useInventory = () => {
  const context = useContext(InventoryContext);
  if (!context) {
    throw new Error("useInventory must be used within an InventoryProvider");
  }
  return context;
};
