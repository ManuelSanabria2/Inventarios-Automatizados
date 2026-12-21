"use client";
import { Combobox, type ComboboxProps } from "@/components/ui";
import {
  technicianOptions,
  installationOptions,
  type Technician,
  type Installation,
} from "@/lib/domain/team";

type SelectProps = Omit<ComboboxProps, "options">;
export function TechnicianSelect({
  technicians,
  ...props
}: SelectProps & { technicians: readonly Technician[] }) {
  return (
    <Combobox
      label="Técnico"
      placeholder="Selecciona un técnico"
      searchPlaceholder="Buscar nombre o teléfono"
      emptyMessage="No hay técnicos disponibles con esos datos."
      {...props}
      options={technicianOptions(technicians)}
    />
  );
}
export function InstallationSelect({
  installations,
  ...props
}: SelectProps & { installations: readonly Installation[] }) {
  return (
    <Combobox
      label="Instalación"
      placeholder="Selecciona una instalación"
      searchPlaceholder="Buscar código, obra o dirección"
      emptyMessage="No hay instalaciones abiertas con esos datos."
      {...props}
      options={installationOptions(installations)}
    />
  );
}
