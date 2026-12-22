import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createTestDatabase } from "../scripts/test-database";

const user = {
  id: crypto.randomUUID(),
  email: "prueba@example.invalid",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
};
const id = crypto.randomUUID(),
  tech = crypto.randomUUID(),
  hose = crypto.randomUUID(),
  tee = crypto.randomUUID();
const nextId = crypto.randomUUID();
const path = "/sheets/" + id + "/review";
let db: Awaited<ReturnType<typeof createTestDatabase>>;
let org: string;
let rejectSave = false;
let photo: Buffer;
const pdf = readFileSync("eval/examples/hoja-1.pdf");
const rpc: Record<string, string[]> = {
  sheet_review_context: ["p_id"],
  review_inputs: ["p_id", "p_header", "p_catalog"],
  save_sheet_review: ["p_id", "p_version", "p_request", "p_draft", "p_discard"],
  confirm_sheet: [
    "p_sheet_id",
    "p_lines",
    "p_force_negative",
    "p_validation_snapshot",
  ],
  void_sheet: ["p_sheet_id", "p_reason"],
};

// Simula solo el transporte de Supabase. Las lecturas, escrituras y políticas se ejecutan en PostgreSQL.
const server = createServer(async (req, res) => {
  const url = new URL(req.url!, "http://127.0.0.1");
  const name = url.pathname.split("/").pop()!;
  const json = (value: unknown, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(value));
  };
  try {
    if (url.pathname === "/storage/v1/object/sign/original.pdf") {
      res.writeHead(200, {
        "content-type": "application/pdf",
        "access-control-allow-origin": "*",
      });
      res.end(pdf);
      return;
    }
    if (url.pathname === "/storage/v1/object/sign/original.jpg") {
      res.writeHead(200, {
        "content-type": "image/jpeg",
        "access-control-allow-origin": "*",
      });
      res.end(photo);
      return;
    }
    if (url.pathname.startsWith("/storage/v1/object/sign/"))
      return json({ signedURL: "/object/sign/" + name + "?token=test" });
    if (name === "user") return json(user);
    if (name === "current_org_id") return json(org);
    if (name === "profiles")
      return json([
        { id: user.id, org_id: org, full_name: "Ana", role: "owner" },
      ]);
    if (
      name === "sheets" &&
      url.searchParams.get("status") === "eq.ready_for_review"
    ) {
      const { rows } = await db.query(
        "select id from sheets where status='ready_for_review' order by created_at,id limit 1"
      );
      return json(rows);
    }
    if (
      [
        "sheet_consumption_summary",
        "org_settings",
        "technician_overview",
        "installations",
        "sheets",
        "movement_history",
        "sheet_overview",
      ].includes(name)
    ) {
      const field =
        name === "movement_history" || name === "sheet_consumption_summary"
          ? "sheet_id"
          : "id";
      const key = url.searchParams.get(field)?.slice(3);
      const { rows } = await db.query(
        "select * from public." + name + (key ? " where " + field + "=$1" : ""),
        key ? [key] : []
      );
      return json(
        req.headers.accept?.includes("vnd.pgrst.object") ? rows[0] : rows
      );
    }
    if (!Object.hasOwn(rpc, name)) return json([], 404);
    if (name === "save_sheet_review" && rejectSave) {
      rejectSave = false;
      return json({ message: "OFFLINE" }, 400);
    }
    let body = "";
    for await (const part of req) body += part;
    const params = JSON.parse(body);
    const args = rpc[name]!;
    const values = args.map((key) =>
      typeof params[key] === "object"
        ? JSON.stringify(params[key])
        : params[key]
    );
    const { rows } = await db.query<{ result: unknown }>(
      "select public." +
        name +
        "(" +
        args.map((_, i) => "$" + (i + 1)).join(",") +
        ") as result",
      values
    );
    return json(rows[0]?.result);
  } catch (error) {
    return json(
      { message: error instanceof Error ? error.message : "ERROR" },
      400
    );
  }
});

test.beforeAll(async () => {
  db = await createTestDatabase();
  await db.exec(
    "insert into auth.users(id) values ('" +
      user.id +
      "');set role authenticated;set request.jwt.claim.sub='" +
      user.id +
      "';"
  );
  org = (
    await db.query<{ id: string }>(
      "select public.bootstrap_organization('Taller demo','Ana') id"
    )
  ).rows[0]!.id;
  await db.exec(`
 insert into technicians(org_id,id,full_name) values('${org}','${tech}','Ana Gómez');
 insert into materials(org_id,id,code,name,unit) values
 ('${org}','${hose}','M01','Manguera 1/2','m'),('${org}','${tee}','T01','Te de gas','und');
 select public.adjust_stock((select id from warehouses where technician_id='${tech}'),'${hose}',4,'Carga inicial');
 select public.adjust_stock((select id from warehouses where technician_id='${tech}'),'${tee}',2,'Carga inicial');
 insert into material_rules(org_id,name,trigger_material_id,required_material_id,mode,value,severity)
 values('${org}','Te con manguera','${tee}','${hose}','min_fixed',1,'warning');
 insert into sheets(id,org_id,technician_id,sheet_date,storage_path,original_filename,mime_type,file_size,file_hash,status,header_extracted)
 values('${id}','${org}','${tech}','2026-12-19','${org}/${id}/original.pdf','hoja.pdf','application/pdf',1,'foto','ready_for_review',
 '{"technician_name":"Ana","installation_reference":null,"date_text":"19 dic"}');
 insert into sheets(id,org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
 values('${nextId}','${org}','${tech}','${org}/${nextId}/original.pdf','otra.pdf','application/pdf',1,'foto2','ready_for_review');
 insert into sheet_lines(sheet_id,org_id,line_no,raw_text,raw_quantity_text,quantity,unit,status,material_id,candidates)
 values('${id}','${org}',1,'T de gas','3',3,'m','ok','${hose}','[{"materialId":"${hose}"},{"materialId":"${tee}"}]');
 `);
  await new Promise<void>((resolve) =>
    server.listen(54590, "127.0.0.1", resolve)
  );
});
test.afterAll(async () => {
  server.close();
  await db?.close();
});
test.beforeEach(async ({ page, baseURL }) => {
  const session = {
    access_token: "test.jwt.local",
    refresh_token: "test",
    expires_at: Date.now() / 1000 + 3600,
    token_type: "bearer",
    user,
  };
  await page.context().addCookies([
    {
      url: baseURL!,
      name: "sb-127-auth-token",
      value:
        "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
    },
  ]);
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.append(style);
    });
  });
});
test("revisar a 360 px, recuperar el borrador y confirmar una sola vez", async ({
  page,
}) => {
  await page.goto(path);
  const saved = page.getByText("Guardado", { exact: true });
  const confirm = page.getByRole("button", { name: "Confirmar consumo" });
  await expect(saved).toBeVisible();
  await expect(page.getByLabel("Página del PDF")).toBeVisible();
  await expect(page.getByRole("img", { name: "Página 1" })).toHaveCSS(
    "opacity",
    "1"
  );
  await expect(page.getByText("0 errores")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(360);
  await page.screenshot({ path: "test-results/revision-movil.png" });
  await page.getByRole("button", { name: "Ocultar" }).click();
  await page.getByLabel("Material", { exact: true }).click();
  await page
    .getByRole("searchbox", { name: "Buscar código o nombre" })
    .fill("T01");
  await page.getByRole("option", { name: /Te de gas/ }).click();
  await expect(page.getByText("1 error", { exact: true })).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByText(/La hoja suma 3 und/)).toBeVisible();
  await page.getByLabel("Cantidad", { exact: true }).fill("2");
  await expect(page.getByText("0 errores")).toBeVisible();
  await page.getByRole("button", { name: /Agregar Manguera/ }).click();
  await expect(page.getByLabel("Cantidad", { exact: true }).last()).toHaveValue(
    "1"
  );
  await expect(page.getByText("0 advertencias")).toBeVisible();
  await page.getByRole("button", { name: "Marcar revisada" }).first().click();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(page.getByText("Revisada", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("Material", { exact: true }).first()
  ).toContainText("Te de gas");
  await expect(
    page.getByLabel("Cantidad", { exact: true }).first()
  ).toHaveValue("2");
  await page
    .getByRole("button", { name: "Eliminar", exact: true })
    .last()
    .click();
  await expect(page.getByText("1 advertencia", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Restaurar línea" }).click();
  await expect(saved).toBeVisible();
  rejectSave = true;
  await page.getByLabel("Cantidad", { exact: true }).last().fill("");
  await expect(confirm).toBeDisabled();
  await page.getByRole("button", { name: "Reintentar", exact: true }).click();
  await expect(saved).toBeVisible();
  await page.getByLabel("Cantidad", { exact: true }).last().fill("5");
  await expect(page.getByText("1 error", { exact: true })).toBeVisible();
  await expect(saved).toBeVisible();
  await expect(confirm).toBeDisabled();
  await page.getByRole("checkbox", { name: /Entiendo/ }).check();
  await expect(confirm).toBeDisabled();
  await page.getByRole("checkbox", { name: /Autorizo dejar saldo/ }).check();
  await expect(confirm).toBeEnabled();
  await page.setViewportSize({ width: 1200, height: 850 });
  await page.screenshot({ path: "test-results/revision-escritorio.png" });
  await page.setViewportSize({ width: 360, height: 800 });
  const second = await page.context().newPage();
  await second.goto(path);
  await second.getByRole("checkbox", { name: /Entiendo/ }).check();
  await second.getByRole("checkbox", { name: /Autorizo dejar saldo/ }).check();
  await second.getByRole("button", { name: "Confirmar consumo" }).click();
  await confirm.click();
  await page.getByRole("button", { name: "Sí, confirmar" }).click();
  await page.waitForURL("**/sheets/" + id);
  await expect(page.getByText("Consumo confirmado")).toBeVisible();
  await second.getByRole("button", { name: "Sí, confirmar" }).click();
  await expect(
    second.getByText("Esta hoja ya estaba confirmada")
  ).toBeVisible();
  await second.close();
  await expect(page.getByText("-1 m", { exact: true })).toBeVisible();
  await expect(page.getByText("0 und", { exact: true })).toBeVisible();
  await expect(page.getByText(/La hoja suma 5 m/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Siguiente hoja por revisar" })
  ).toHaveAttribute("href", "/sheets/" + nextId + "/review");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360
  );
  await page.screenshot({ path: "test-results/consumo-movil.png" });
  await page.getByRole("link", { name: "Ver movimientos" }).click();
  await expect(page.locator("#movimientos")).toBeInViewport();
  expect(
    (await db.query("select alias,source,material_id from material_aliases"))
      .rows
  ).toEqual([{ alias: "t de gas", source: "learned", material_id: tee }]);
  expect(
    (await db.query("select status from sheets where id=$1", [id])).rows
  ).toEqual([{ status: "confirmed" }]);
  expect(
    (
      await db.query(
        "select count(*)::int n from inventory_movements where movement_type='consumption'"
      )
    ).rows
  ).toEqual([{ n: 2 }]);
  await page.goto(path);
  await expect(page.getByText(/Solo lectura/)).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await page.goto("/sheets/" + id);
  await page.getByRole("button", { name: "Anular hoja" }).click();
  const revoke = page.getByRole("button", { name: "Sí, anular" });
  await expect(revoke).toBeDisabled();
  await page.getByLabel("Motivo de anulación").fill("Hoja repetida");
  await expect(revoke).toBeDisabled();
  await page.getByLabel("Escribe ANULAR para confirmar").fill("ANULAR");
  await revoke.click();
  await expect(
    page.getByText(/Motivo de anulación · Hoja repetida/)
  ).toBeVisible();
  await expect(page.getByText(/La hoja suma 5 m/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Anular hoja" })).toHaveCount(
    0
  );
  await expect(page.getByText(/Anulación ·/)).toHaveCount(2);
  expect(
    (
      await db.query(
        "select code,balance from sheet_consumption_summary where sheet_id=$1 order by code",
        [id]
      )
    ).rows
  ).toEqual([
    { code: "M01", balance: "4.000" },
    { code: "T01", balance: "2.000" },
  ]);
  await page.screenshot({ path: "test-results/anulacion-movil.png" });
  await page.goto(path);
  await expect(page.getByText(/Solo lectura/)).toBeVisible();
  await expect(confirm).toHaveCount(0);
});

test("foto, zoom, edición manual con teclado y descarte sin consumo", async ({
  page,
}) => {
  const imageId = crypto.randomUUID();
  const route = "/sheets/" + imageId + "/review";
  photo = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 300, 150);
      ctx.fillStyle = "black";
      ctx.fillText("Manguera 1/2", 30, 50);
      return canvas.toDataURL("image/jpeg").split(",")[1]!;
    }),
    "base64"
  );
  await db.exec(`insert into sheets(id,org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
 values('${imageId}','${org}','${tech}','${org}/${imageId}/original.jpg','hoja.jpg','image/jpeg',1,'prueba-foto','ready_for_review')`);
  await page.goto(route);
  const canvas = page.getByRole("img", { name: "Foto original" });
  await expect(canvas).toHaveCSS("opacity", "1");
  await page.touchscreen.tap(175, 125);
  await page.touchscreen.tap(175, 125);
  await expect(page.getByRole("button", { name: "Alejar" })).toBeEnabled();
  await page.getByRole("button", { name: "Girar a la derecha" }).click();
  await expect(canvas).toHaveAttribute("style", /rotate\(90deg\)/);
  const gestures = await page.context().newCDPSession(page);
  await gestures.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: 150, y: 150, id: 1 },
      { x: 210, y: 150, id: 2 },
    ],
  });
  await gestures.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: 110, y: 150, id: 1 },
      { x: 250, y: 150, id: 2 },
    ],
  });
  await gestures.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.getByRole("button", { name: "Alejar" })).toBeEnabled();
  await gestures.detach();
  const other = await page.context().newPage();
  await other.goto(route);
  await expect(other.getByText("Guardado", { exact: true })).toBeVisible();
  await page.getByText("Editar encabezado y comparar").click();
  await page.getByLabel("Fecha de la hoja").fill("2026-12-01");
  await page.getByRole("button", { name: "Agregar línea" }).first().click();
  await page.getByRole("button", { name: "Sin resolver" }).click();
  await page.setViewportSize({ width: 360, height: 420 });
  const quantity = page.getByLabel("Cantidad", { exact: true });
  await quantity.fill("1,25");
  await expect(quantity).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Confirmar consumo" })
  ).toBeDisabled();
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.reload();
  await page.getByText("Editar encabezado y comparar").click();
  await expect(page.getByLabel("Fecha de la hoja")).toHaveValue("2026-12-01");
  await expect(quantity).toHaveValue("1,25");
  await other.getByRole("button", { name: "Agregar línea" }).first().click();
  await expect(
    other.getByRole("button", { name: "Recargar", exact: true })
  ).toBeVisible();
  await other.close();
  await page.getByRole("button", { name: "Descartar hoja" }).click();
  await page.getByRole("button", { name: "Sí, descartar" }).click();
  await page.waitForURL("**/sheets/" + imageId);
  await page.goto(route);
  await expect(page.getByText(/Solo lectura/)).toBeVisible();
  await expect(quantity).toHaveCount(0);
  expect(
    (await db.query("select status from sheets where id=$1", [imageId])).rows
  ).toEqual([{ status: "discarded" }]);
  expect(
    (
      await db.query("select * from inventory_movements where sheet_id=$1", [
        imageId,
      ])
    ).rows
  ).toHaveLength(0);
});
