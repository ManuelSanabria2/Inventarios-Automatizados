"use client";

import type { ReactNode } from "react";
import { ModalShell } from "./modal-base";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function Dialog(props: DialogProps) {
  return <ModalShell variant="dialog" {...props} />;
}
