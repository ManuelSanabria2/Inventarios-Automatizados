"use client";
import { useId, useState, useTransition } from "react";
import {
  Button,
  Input,
  Sheet,
  Select,
  NumberInput,
  useToast,
} from "@/components/ui";
import { units, materialSchema, type Material } from "@/lib/domain/materials";
import { saveMaterial } from "./actions";

export function MaterialEditor({
  material,
  categories,
}: {
  material?: Material;
  categories: string[];
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [custom, setCustom] = useState(false);
  const formId = useId();
  const { toast } = useToast();
  const customUnit = material && !units.includes(material.unit);
  const label = material ? "Editar" : "Nuevo material";
  return (
    <>
      <Button
        variant={material ? "outline" : "primary"}
        onClick={() => {
          setError("");
          setCustom(!!customUnit);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <Sheet
        title={material ? "Editar material" : "Nuevo material"}
        open={open}
        onOpenChange={(v) => {
          if (!pending) setOpen(v);
        }}
        footer={
          <>
            {error && (
              <p className="w-full text-sm text-error" role="alert">
                {error}
              </p>
            )}
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              form={formId}
              type="submit"
              loading={pending}
              loadingText="Guardando…"
            >
              Guardar
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const parsed = materialSchema.safeParse(Object.fromEntries(data));
            if (!parsed.success) {
              const issue = parsed.error.issues[0];
              setError(issue?.message ?? "Revisa los datos.");
              const input = e.currentTarget.elements.namedItem(
                String(issue?.path[0])
              );
              if (input instanceof HTMLElement) input.focus();
              return;
            }
            setError("");
            start(async () => {
              const res = await saveMaterial(material?.id ?? null, data);
              if (!res.ok) {
                setError(res.error.message);
                return;
              }
              setOpen(false);
              toast({
                title: material ? "Material actualizado" : "Material creado",
                variant: "ok",
              });
            });
          }}
        >
          <fieldset disabled={pending} className="space-y-4 min-w-0">
            <Input
              name="code"
              label="Código"
              required
              defaultValue={material?.code}
              placeholder="Ej. PVC-012"
            />
            <Input
              name="name"
              label="Nombre del material"
              required
              defaultValue={material?.name}
              placeholder="Ej. Codo PVC 1/2 pulgada"
            />
            <Select
              label="Unidad de medida"
              required
              name={custom ? undefined : "unit"}
              options={[
                ...units.map((value) => ({ value, label: value })),
                { value: "custom", label: "Otra unidad…" },
              ]}
              defaultValue={customUnit ? "custom" : (material?.unit ?? "und")}
              onChange={(e) => setCustom(e.target.value === "custom")}
            />
            {custom && (
              <Input
                name="unit"
                label="Otra unidad"
                placeholder="Ej. tramo"
                required
                defaultValue={customUnit ? material?.unit : ""}
              />
            )}
            <Input
              name="category"
              label="Categoría"
              list={formId + "-categories"}
              defaultValue={material?.category ?? ""}
              placeholder="Busca o escribe una categoría"
            />
            <datalist id={formId + "-categories"}>
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <NumberInput
              label="Stock mínimo"
              name="min_stock"
              defaultValue={material?.min_stock ?? ""}
              placeholder="Opcional"
              hint="Cantidad que quieres mantener en la bodega."
            />
            <NumberInput
              label="Cantidad máxima razonable"
              name="max_reasonable_qty"
              defaultValue={material?.max_reasonable_qty ?? ""}
              placeholder="Opcional"
              hint="Cantidad máxima que esperas ver en una hoja."
            />
          </fieldset>
        </form>
      </Sheet>
    </>
  );
}
