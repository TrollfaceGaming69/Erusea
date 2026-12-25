import { useInventory } from "../context/InventoryContext";

// Shown in place of the inventory when it couldn't be loaded, with a way to try again.
const InventoryLoadError = () => {
  const { loadError, retryLoad } = useInventory();

  if (!loadError) return null;

  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-4 rounded-xl bg-secwarning px-4 py-3 my-4"
    >
      <p className="text-warning text-sm">{loadError}</p>
      <button
        type="button"
        onClick={retryLoad}
        className="shrink-0 rounded-md bg-warning px-4 py-1.5 text-sm text-white cursor-pointer"
      >
        Try again
      </button>
    </div>
  );
};

export default InventoryLoadError;
