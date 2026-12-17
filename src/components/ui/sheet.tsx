"use client";

import type { ReactNode } from "react";
import { ModalShell } from "./modal-base";

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function Sheet(props: SheetProps) {
  return <ModalShell variant="sheet" {...props} />;
}
