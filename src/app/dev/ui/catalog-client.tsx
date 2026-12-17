"use client";

import { useState } from "react";
import {
  AppShell,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Combobox,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  NumberInput,
  ResponsiveList,
  Select,
  Sheet,
  Skeleton,
  Textarea,
  ToastBanner,
  useToast,
  type ComboboxOption,
  type ResponsiveColumn,
} from "@/components/ui";
import { SearchIcon } from "@/components/ui/icons";

interface SampleItem {
  id: string;
  material: string;
  technician: string;
  quantity: string;
  status: "ok" | "warning" | "error";
  statusLabel: string;
}

const SAMPLE_ITEMS: readonly SampleItem[] = [
  {
    id: "1",
    material: 'Tubo PVC presión 1/2" x 6 m',
    technician: "Carlos Ramírez",
    quantity: "12 und",
    status: "ok",
    statusLabel: "Disponible",
  },
  {
    id: "2",
    material: 'Manguera polietileno 3/4" calibre 60',
    technician: "Andrés Mejía",
    quantity: "4.5 m",
    status: "warning",
    statusLabel: "Stock bajo",
  },
  {
    id: "3",
    material: 'Tee PVC 1/2" roscada',
    technician: "Jorge Castaño",
    quantity: "0 und",
    status: "error",
    statusLabel: "Sin saldo",
  },
];

const MATERIAL_OPTIONS: readonly ComboboxOption[] = [
  {
    value: "tubo-12",
    label: 'Tubo PVC presión 1/2"',
    hint: "Código MAT-001 · und",
  },
  {
    value: "manguera-34",
    label: 'Manguera polietileno 3/4"',
    hint: "Código MAT-014 · m",
  },
  {
    value: "tee-12",
    label: 'Tee PVC 1/2" roscada',
    hint: "Código MAT-022 · und",
  },
  {
    value: "codo-90",
    label: 'Codo 90° PVC 1/2"',
    hint: "Código MAT-031 · und",
  },
];

const LIST_COLUMNS: readonly ResponsiveColumn<SampleItem>[] = [
  {
    id: "material",
    header: "Material",
    primary: true,
    cell: (item) => item.material,
  },
  {
    id: "technician",
    header: "Técnico",
    cell: (item) => item.technician,
  },
  {
    id: "quantity",
    header: "Saldo",
    align: "right",
    cell: (item) => item.quantity,
  },
  {
    id: "status",
    header: "Estado",
    cell: (item) => <Badge variant={item.status}>{item.statusLabel}</Badge>,
  },
];

type ListMode = "data" | "loading" | "empty" | "error";

export function UiCatalogClient() {
  const { toast } = useToast();

  const [materialValue, setMaterialValue] = useState("tubo-12");
  const [selectValue, setSelectValue] = useState("principal");
  const [quantityValue, setQuantityValue] = useState("12.5");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmDangerOpen, setConfirmDangerOpen] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [listMode, setListMode] = useState<ListMode>("data");

  const handleConfirmDemo = () => {
    setConfirmLoading(true);
    window.setTimeout(() => {
      setConfirmLoading(false);
      setConfirmOpen(false);
      setConfirmDangerOpen(false);
      toast({
        variant: "ok",
        title: "Acción confirmada",
        description: "La operación de ejemplo finalizó correctamente.",
      });
    }, 600);
  };

  return (
    <AppShell
      title="Catálogo de componentes"
      subtitle="Solo visible en desarrollo y pruebas (NODE_ENV !== production)"
      activeHref="/"
      actions={
        <Button
          size="sm"
          onClick={() =>
            toast({
              variant: "ok",
              title: "Catálogo listo",
              description: "Todos los componentes base cargaron correctamente.",
            })
          }
        >
          Probar aviso
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Botones */}
        <Card>
          <CardHeader>
            <CardTitle>Botones (Button)</CardTitle>
            <CardDescription>
              Variantes, tamaños y estado de carga con área táctil mínima de 44
              px.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <Button variant="primary">Primario</Button>
              <Button variant="secondary">Secundario</Button>
              <Button variant="outline">Contorno</Button>
              <Button variant="ghost">Sutil</Button>
              <Button variant="danger">Eliminar</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button size="sm">Pequeño</Button>
              <Button size="md">Mediano</Button>
              <Button size="lg">Grande</Button>
              <Button loading loadingText="Guardando...">
                Guardar
              </Button>
              <Button disabled>Deshabilitado</Button>
            </div>
          </CardContent>
        </Card>

        {/* Campos de formulario */}
        <Card>
          <CardHeader>
            <CardTitle>Entradas de formulario</CardTitle>
            <CardDescription>
              Texto, búsqueda, cantidades decimales, selector, combobox y área
              de texto.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Nombre del técnico"
              placeholder="Ej. Carlos Ramírez"
              hint="Usa el nombre completo tal como aparece en la hoja."
              required
            />
            <Input
              label="Buscar material"
              type="search"
              leadingIcon={<SearchIcon />}
              placeholder="Código o nombre..."
            />
            <Input
              label="Código con error"
              defaultValue="MAT"
              error="El código debe tener al menos 5 caracteres."
            />
            <Input
              label="Campo deshabilitado"
              defaultValue="Bodega principal"
              disabled
            />
            <NumberInput
              label="Cantidad usada"
              unit="m"
              value={quantityValue}
              onChange={(event) => setQuantityValue(event.target.value)}
              hint="Teclado decimal en celular."
            />
            <NumberInput
              label="Cantidad entera con error"
              allowDecimal={false}
              unit="und"
              defaultValue="0"
              error="La cantidad debe ser mayor a cero."
            />
            <Select
              label="Bodega de origen"
              value={selectValue}
              onChange={(event) => setSelectValue(event.target.value)}
              placeholder="Selecciona una bodega"
              options={[
                { value: "principal", label: "Bodega principal" },
                { value: "carlos", label: "Carlos Ramírez" },
                { value: "andres", label: "Andrés Mejía" },
                { value: "inactiva", label: "Bodega cerrada", disabled: true },
              ]}
            />
            <Select
              label="Selector con error"
              defaultValue=""
              placeholder="Selecciona una opción"
              options={[{ value: "a", label: "Opción A" }]}
              error="Debes elegir una instalación."
            />
            <Combobox
              label="Material (Combobox con búsqueda)"
              options={MATERIAL_OPTIONS}
              value={materialValue}
              onChange={setMaterialValue}
              searchPlaceholder="Buscar por código o nombre..."
              hint="Puedes buscar y limpiar la selección."
            />
            <Combobox
              label="Combobox con error"
              options={MATERIAL_OPTIONS}
              value=""
              onChange={() => undefined}
              error="Debes asociar un material del catálogo."
            />
            <Textarea
              label="Observaciones de la hoja"
              placeholder="Anota novedades o tachones visibles..."
              hint="Opcional, máximo 500 caracteres."
              wrapperClassName="md:col-span-2"
            />
            <Textarea
              label="Motivo de anulación"
              defaultValue=""
              error="Escribe el motivo antes de anular la hoja."
              wrapperClassName="md:col-span-2"
            />
          </CardContent>
        </Card>

        {/* Badges y Card */}
        <Card>
          <CardHeader>
            <CardTitle>Etiquetas de estado (Badge) y tarjetas</CardTitle>
            <CardDescription>
              Siempre combinan color, ícono y texto para accesibilidad.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <Badge variant="ok">Confirmada</Badge>
              <Badge variant="warning">Requiere revisión</Badge>
              <Badge variant="error">Cantidad inválida</Badge>
              <Badge variant="neutral">Borrador</Badge>
            </div>
          </CardContent>
          <CardFooter>
            <Button variant="outline" size="sm">
              Acción secundaria
            </Button>
            <Button size="sm">Acción principal</Button>
          </CardFooter>
        </Card>

        {/* Modales y Panel inferior */}
        <Card>
          <CardHeader>
            <CardTitle>
              Diálogos y panel inferior (Dialog, Sheet, ConfirmDialog)
            </CardTitle>
            <CardDescription>
              En pantallas angostas Sheet se abre desde abajo respetando el área
              segura.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5">
            <Button variant="outline" onClick={() => setDialogOpen(true)}>
              Abrir diálogo
            </Button>
            <Button variant="outline" onClick={() => setSheetOpen(true)}>
              Abrir panel inferior (Sheet)
            </Button>
            <Button onClick={() => setConfirmOpen(true)}>
              Confirmar acción
            </Button>
            <Button variant="danger" onClick={() => setConfirmDangerOpen(true)}>
              Confirmar anulación
            </Button>
          </CardContent>
        </Card>

        {/* Notificaciones Toast */}
        <Card>
          <CardHeader>
            <CardTitle>Notificaciones (Toast)</CardTitle>
            <CardDescription>
              Vista estática de variantes y disparo en vivo sobre la barra
              inferior.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  toast({
                    variant: "ok",
                    title: "Hoja confirmada",
                    description: "Se descontaron 3 materiales del técnico.",
                  })
                }
              >
                Toast éxito
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  toast({
                    variant: "warning",
                    title: "Revisión sugerida",
                    description: "Una línea tiene baja confianza de lectura.",
                  })
                }
              >
                Toast advertencia
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  toast({
                    variant: "error",
                    title: "Error al guardar",
                    description: "Verifica tu conexión e inténtalo de nuevo.",
                  })
                }
              >
                Toast error
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 pt-2 md:grid-cols-2">
              <ToastBanner
                variant="ok"
                title="Ingreso registrado"
                description="Se sumaron 40 unidades a bodega principal."
              />
              <ToastBanner
                variant="warning"
                title="Material dependiente"
                description="Falta registrar manguera de 3/4 en la hoja."
              />
              <ToastBanner
                variant="error"
                title="Saldo insuficiente"
                description="El técnico solo tiene 2 unidades disponibles."
              />
              <ToastBanner
                variant="neutral"
                title="Borrador guardado"
                description="Los cambios de revisión quedaron respaldados."
              />
            </div>
          </CardContent>
        </Card>

        {/* Estados de carga, vacío y error */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Skeleton</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-11 w-full" />
            </CardContent>
          </Card>

          <EmptyState
            title="Sin hojas pendientes"
            description="Sube la foto o PDF de una hoja manuscrita para comenzar."
            action={<Button size="sm">Subir hoja</Button>}
          />

          <ErrorState
            message="No pudimos consultar el inventario en este momento."
            onRetry={() =>
              toast({
                variant: "neutral",
                title: "Reintentando...",
                description: "Se lanzó nuevamente la consulta de ejemplo.",
              })
            }
          />
        </div>

        {/* Lista responsiva */}
        <Card>
          <CardHeader>
            <CardTitle>Lista responsiva (ResponsiveList)</CardTitle>
            <CardDescription>
              Tarjetas en celular (360 px) y tabla en tableta/escritorio. Cambia
              el estado para probar carga, vacío y error.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={listMode === "data" ? "primary" : "outline"}
                onClick={() => setListMode("data")}
              >
                Con datos
              </Button>
              <Button
                size="sm"
                variant={listMode === "loading" ? "primary" : "outline"}
                onClick={() => setListMode("loading")}
              >
                Cargando
              </Button>
              <Button
                size="sm"
                variant={listMode === "empty" ? "primary" : "outline"}
                onClick={() => setListMode("empty")}
              >
                Vacío
              </Button>
              <Button
                size="sm"
                variant={listMode === "error" ? "primary" : "outline"}
                onClick={() => setListMode("error")}
              >
                Error
              </Button>
            </div>

            <ResponsiveList
              items={listMode === "empty" ? [] : SAMPLE_ITEMS}
              columns={LIST_COLUMNS}
              getKey={(item) => item.id}
              loading={listMode === "loading"}
              error={
                listMode === "error"
                  ? "Se perdió la conexión al cargar los saldos."
                  : null
              }
              onRetry={() => setListMode("data")}
              emptyTitle="No hay materiales asignados"
              emptyDescription="Importa el catálogo o asigna material a un técnico."
              emptyAction={
                <Button size="sm" onClick={() => setListMode("data")}>
                  Restaurar ejemplos
                </Button>
              }
              onRowClick={(item) =>
                toast({
                  variant: "neutral",
                  title: item.material,
                  description: `${item.technician} · ${item.quantity}`,
                })
              }
            />
          </CardContent>
        </Card>
      </div>

      {/* Overlays interactivos */}
      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Detalle de ejemplo"
        description="Diálogo centrado adaptable a pantallas de 360 px."
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cerrar
            </Button>
            <Button onClick={() => setDialogOpen(false)}>Entendido</Button>
          </>
        }
      >
        <p className="text-sm text-foreground-muted">
          Este diálogo bloquea el scroll del fondo, soporta la tecla Escape y
          mantiene botones táctiles amplios.
        </p>
      </Dialog>

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Asignar material"
        description="Panel inferior en móvil y modal centrado en escritorio."
        footer={
          <>
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => setSheetOpen(false)}>Guardar</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Combobox
            label="Material"
            options={MATERIAL_OPTIONS}
            value={materialValue}
            onChange={setMaterialValue}
          />
          <NumberInput
            label="Cantidad"
            unit="und"
            value={quantityValue}
            onChange={(event) => setQuantityValue(event.target.value)}
          />
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirmar hoja de consumo"
        description="Se registrarán los movimientos de consumo en el libro del técnico."
        confirmLabel="Confirmar hoja"
        loading={confirmLoading}
        onConfirm={handleConfirmDemo}
      />

      <ConfirmDialog
        open={confirmDangerOpen}
        onOpenChange={setConfirmDangerOpen}
        title="Anular hoja confirmada"
        description="Se crearán movimientos de reversión y la hoja quedará marcada como anulada."
        confirmLabel="Anular hoja"
        variant="danger"
        loading={confirmLoading}
        onConfirm={handleConfirmDemo}
      />
    </AppShell>
  );
}
