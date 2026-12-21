"use client";
import Form from "next/form";
import Link from "next/link";
import { useState } from "react";
import {
  Button,
  Combobox,
  Input,
  Select,
  type ComboboxOption,
} from "@/components/ui";
import { movementNames, type HistoryFilters } from "@/lib/domain/inventory";

type Choices = Record<
  "technician" | "material" | "installation",
  ComboboxOption[]
>;
export function HistoryForm({
  filters,
  choices,
}: {
  filters: HistoryFilters;
  choices: Choices;
}) {
  const [values, setValues] = useState(filters);
  const invalid = Boolean(values.from && values.to && values.from > values.to);
  return (
    <Form
      action="/inventory/movements"
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
    >
      {(
        [
          ["material", "Material", "Todos los materiales"],
          ["technician", "Técnico", "Todos los técnicos"],
          ["installation", "Instalación", "Todas las instalaciones"],
        ] as const
      ).map(([field, label, placeholder]) => (
        <div className="min-w-0" key={field}>
          <Combobox
            label={label}
            value={values[field]}
            placeholder={placeholder}
            searchPlaceholder={"Buscar " + label.toLowerCase()}
            options={choices[field]}
            onChange={(value) => setValues({ ...values, [field]: value })}
          />
          <input type="hidden" name={field} value={values[field]} />
        </div>
      ))}
      <Select
        name="type"
        label="Tipo de movimiento"
        value={values.type}
        onChange={(e) => setValues({ ...values, type: e.target.value })}
        options={[
          { value: "", label: "Todos los tipos" },
          ...Object.entries(movementNames).map(([value, label]) => ({
            value,
            label,
          })),
        ]}
      />
      <Input
        label="Desde"
        type="date"
        name="from"
        value={values.from}
        onChange={(event) => setValues({ ...values, from: event.target.value })}
      />
      <Input
        label="Hasta"
        type="date"
        name="to"
        value={values.to}
        onChange={(event) => setValues({ ...values, to: event.target.value })}
        error={
          invalid
            ? "La fecha final debe ser igual o posterior a la inicial."
            : undefined
        }
      />
      <div className="col-span-full flex flex-wrap items-center justify-end gap-4">
        <Link
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary"
          href="/inventory/movements"
          onClick={() =>
            setValues({
              material: "",
              technician: "",
              installation: "",
              type: "",
              from: "",
              to: "",
            })
          }
        >
          Limpiar filtros
        </Link>
        <Button type="submit" disabled={invalid}>
          Aplicar filtros
        </Button>
      </div>
    </Form>
  );
}
