import { Banknote, CreditCard } from "lucide-react";

export type TransactionMethod = "cash" | "debit";

export const methodMeta: Record<
  TransactionMethod,
  {
    label: string;
    Icon: typeof Banknote;
    badgeClass: string;
    menuIconClass: string;
  }
> = {
  cash: {
    label: "Cash",
    Icon: Banknote,
    badgeClass: "bg-secgreen text-primarygreen",
    menuIconClass: "text-primarygreen",
  },
  debit: {
    label: "Debit",
    Icon: CreditCard,
    badgeClass: "bg-accent/10 text-accent",
    menuIconClass: "text-accent",
  },
};
