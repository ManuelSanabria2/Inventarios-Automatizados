import AxeBuilder from "@axe-core/playwright";
import { read, utils, write } from "xlsx";
import {
  test,
  expect,
  chromium,
  type Locator,
  type Page,
} from "@playwright/test";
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
const uploads = new Map<string, { bytes: Buffer; mime: string }>();
const signingLifetimes: number[] = [];
const rpc: Record<string, string[]> = {
  catalog_existing_codes: ["p_codes"],
  import_catalog: ["p_rows"],
  stock_import_materials: ["p_codes"],
  import_stock_batch: [
    "p_import_id",
    "p_reference",
    "p_file_hash",
    "p_plan_hash",
    "p_batch",
    "p_total",
    "p_items",
  ],
  transfer_stock: ["p_technician_id"],
  assign_material: [
    "p_technician_id",
    "p_installation_id",
    "p_items",
    "p_reason",
    "p_reference",
  ],
  register_uploaded_sheet: [
    "p_id",
    "p_technician",
    "p_filename",
    "p_mime",
    "p_size",
    "p_hash",
    "p_allow_duplicate",
    "p_installation",
    "p_date",
  ],
  replace_uploaded_sheet: [
    "p_previous",
    "p_version",
    "p_id",
    "p_filename",
    "p_mime",
    "p_size",
    "p_hash",
    "p_allow_duplicate",
  ],
  start_sheet_extraction: ["p_id", "p_model"],
  sheet_matching_context: ["p_id", "p_started_at", "p_texts", "p_codes"],
  finish_sheet_extraction: ["p_id", "p_started_at", "p_result"],
  dashboard_summary: [],
  take_import_slot: ["p_scope"],
  report_data: ["p_kind", "p_filter", "p_from", "p_to"],
  low_stock_catalog: ["p_search"],
  sheet_activity: ["p_watched"],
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
  res.setHeader("Access-Control-Allow-Origin", "http://127.0.0.1:3348");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "apikey,authorization,content-type,x-upsert"
  );
  res.setHeader("Access-Control-Allow-Methods", "POST,GET,OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  async function readBody() {
    const parts: Buffer[] = [];
    for await (const part of req) parts.push(Buffer.from(part));
    return Buffer.concat(parts);
  }
  const json = (value: unknown, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(value));
  };
  try {
    if (name === "token" && url.searchParams.get("grant_type") === "password") {
      const input = JSON.parse((await readBody()).toString());
      if (input.email !== user.email || input.password !== "Prueba-local-73")
        return json({ error_code: "invalid_credentials" }, 400);
      return json({
        access_token: "test.jwt.local",
        refresh_token: "test",
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    }
    if (
      req.method === "POST" &&
      url.pathname.startsWith("/storage/v1/object/sign/")
    ) {
      const { expiresIn } = JSON.parse((await readBody()).toString());
      signingLifetimes.push(expiresIn);
      if (expiresIn !== 300) return json({ error: "EXPIRES_IN" }, 400);
    }
    if (url.pathname === "/storage/v1/object/sign/sheet-files") return json([]);
    const key = url.pathname.split("/sheet-files/")[1];
    if (key && url.pathname.startsWith("/storage/v1/object/")) {
      if (
        req.method === "POST" &&
        url.pathname.startsWith("/storage/v1/object/sheet-files/")
      ) {
        if (uploads.has(key)) return json({ error: "Duplicate" }, 409);
        const bytes = await readBody();
        await db.query(
          "insert into storage.objects(bucket_id,name) values('sheet-files',$1)",
          [key]
        );
        uploads.set(key, { bytes, mime: req.headers["content-type"]! });
        return json({ Key: key });
      }
      const file = uploads.get(key);
      if (file) {
        if (url.pathname.includes("/info/"))
          return json({
            size: file.bytes.length,
            contentType: file.mime,
            metadata: { size: file.bytes.length, mimetype: file.mime },
          });
        if (req.method === "POST" && url.pathname.includes("/sign/"))
          return json({
            signedURL: "/object/sign/sheet-files/" + key + "?token=test",
          });
        res.writeHead(200, { "content-type": file.mime });
        res.end(file.bytes);
        return;
      }
    }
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
    if (name === "materials" || name === "warehouses") {
      const { rows } = await db.query(
        "select * from public." + name + " order by id limit $1 offset $2",
        [
          Number(url.searchParams.get("limit") || 500),
          Number(url.searchParams.get("offset") || 0),
        ]
      );
      return json(rows);
    }
    if (
      [
        "sheet_consumption_summary",
        "org_settings",
        "organizations",
        "stock_imports",
        "installation_activity",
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
      if (name === "sheets" && url.searchParams.has("file_hash")) {
        const { rows } = await db.query(
          "select id from sheets where file_hash=$1 and id<>$2 order by created_at limit 1",
          [
            url.searchParams.get("file_hash")?.slice(3),
            url.searchParams.get("id")?.slice(4),
          ]
        );
        return json(rows);
      }
      if (name === "sheet_overview" && !url.searchParams.has("id")) {
        const states = url.searchParams.get("status")?.slice(4, -1).split(",");
        const { rows } = await db.query<{ item: unknown }>(
          "select to_jsonb(s) item from sheet_overview s" +
            (states ? " where status=any($1::text[])" : "") +
            " order by created_at desc",
          states ? [states] : []
        );
        res.setHeader(
          "content-range",
          "0-" + Math.max(0, rows.length - 1) + "/" + rows.length
        );
        return json(rows.map((r) => r.item));
      }
      const key = url.searchParams.get(field)?.slice(3);
      const { rows } = await db.query(
        "select * from public." + name + (key ? " where " + field + "=$1" : ""),
        key ? [key] : []
      );
      return json(
        req.headers.accept?.includes("vnd.pgrst.object") ? rows[0] : rows
      );
    }
    if (!Object.hasOwn(rpc, name)) {
      console.warn("Ruta de prueba pendiente", name);
      return json([], 404);
    }
    if (name === "save_sheet_review" && rejectSave) {
      rejectSave = false;
      return json({ message: "OFFLINE" }, 400);
    }
    const params = JSON.parse((await readBody()).toString());
    const args = rpc[name]!;
    const values = args.map((key) => {
      const value = params[key] ?? null;
      if (["p_codes", "p_texts", "p_watched"].includes(key)) return value;
      return value !== null && typeof value === "object"
        ? JSON.stringify(value)
        : value;
    });
    const fn =
      "public." +
      name +
      "(" +
      args.map((_, i) => "$" + (i + 1)).join(",") +
      ")";
    if (name === "low_stock_catalog") {
      const { rows } = await db.query(
        "select * from " + fn + " order by code",
        values
      );
      res.setHeader(
        "content-range",
        "0-" + Math.max(0, rows.length - 1) + "/" + rows.length
      );
      return json(rows);
    }
    const table = [
      "transfer_stock",
      "stock_import_materials",
      "start_sheet_extraction",
    ].includes(name);
    if (name === "finish_sheet_extraction")
      await new Promise((resolve) => setTimeout(resolve, 1800));
    const { rows } = await db.query<{ result: unknown }>(
      table
        ? "select coalesce(jsonb_agg(x),'[]'::jsonb) as result from " +
            fn +
            " x"
        : "select " + fn + " as result",
      values
    );
    const result = rows[0]?.result;
    return json(
      table &&
        Array.isArray(result) &&
        req.headers.accept?.includes("vnd.pgrst.object")
        ? result[0]
        : result
    );
  } catch (error) {
    return json(
      {
        message: error instanceof Error ? error.message : "ERROR",
        details:
          error instanceof Error && "detail" in error ? error.detail : null,
      },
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
  await setSession(page, baseURL!);
});
async function setSession(page: Page, baseURL: string) {
  const session = {
    access_token: "test.jwt.local",
    refresh_token: "test",
    expires_at: Date.now() / 1000 + 3600,
    token_type: "bearer",
    user,
  };
  await page.context().addCookies([
    {
      url: baseURL,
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
}
test("cabeceras de seguridad y visor de PDF con firma corta", async ({
  page,
}) => {
  const violations: string[] = [];
  await page.exposeFunction("recordViolation", (directive: string) =>
    violations.push(directive)
  );
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      if (
        "recordViolation" in window &&
        typeof window.recordViolation === "function"
      )
        window.recordViolation(e.effectiveDirective);
    });
  });
  const first = await page.goto("/dashboard");
  const policy = first!.headers()["content-security-policy"]!;
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain("http://127.0.0.1:54590");
  const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  const response = await page.goto(path);
  const headers = response!.headers();
  expect(headers["content-security-policy"]).not.toContain(
    "'nonce-" + nonce + "'"
  );
  expect(headers["permissions-policy"]).toContain("camera=(self)");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-frame-options"]).toBe("DENY");
  if (process.env.DASHBOARD_PRODUCTION === "1")
    expect(headers["content-security-policy"]).not.toContain("'unsafe-eval'");
  await expect(page.getByRole("img", { name: "Página 1" })).toHaveCSS(
    "opacity",
    "1",
    { timeout: 20000 }
  );
  expect(signingLifetimes).toContain(300);
  expect(violations).toEqual([]);
});
test(
  "dependencia, borrador, reconocimiento, confirmación única y anulación",
  { tag: "@ambos" },
  async ({ page, isMobile }, info) => {
    const width = page.viewportSize()!.width;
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
      .toBe(width);
    await page.screenshot({ path: info.outputPath("revision.png") });
    if (isMobile) await page.getByRole("button", { name: "Ocultar" }).click();
    await expect(saved).toHaveAttribute("aria-live", "polite");
    await page.getByLabel("Material", { exact: true }).click();
    await page
      .getByRole("combobox", { name: "Buscar código o nombre" })
      .fill("T01");
    const option = page.getByRole("option", { name: /Te de gas/ });
    await expect(option).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Material", { exact: true })).toBeFocused();
    await expect(page.getByText("1 error", { exact: true })).toBeVisible();
    await expect(confirm).toBeDisabled();
    await expect(page.getByText(/La hoja suma 3 und/)).toBeVisible();
    await page.getByLabel("Cantidad", { exact: true }).fill("2");
    await expect(page.getByText("0 errores")).toBeVisible();
    await page.getByRole("button", { name: /Agregar Manguera/ }).click();
    await expect(
      page.getByLabel("Cantidad", { exact: true }).last()
    ).toHaveValue("1");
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
    await expect(
      page.getByText("1 advertencia", { exact: true })
    ).toBeVisible();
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
    await checkAccess(page);
    const second = await page.context().newPage();
    await second.goto(path);
    await second.getByRole("checkbox", { name: /Entiendo/ }).check();
    await second
      .getByRole("checkbox", { name: /Autorizo dejar saldo/ })
      .check();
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
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(width);
    await page.screenshot({ path: info.outputPath("consumo.png") });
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
    await expectOnce(page.getByText(/Solo lectura/));
    await expect(confirm).toHaveCount(0);
    await page.goto("/sheets/" + id);
    const voidButton = page.getByRole("button", { name: "Anular hoja" });
    const dialog = page.getByRole("dialog");
    const close = dialog.getByRole("button", { name: "Cerrar", exact: true });
    // El botón se ve antes de que React lo active. Reintentar hasta que responda.
    await expect(async () => {
      if (!(await dialog.isVisible())) {
        await voidButton.focus();
        await page.keyboard.press("Enter");
      }
      await expect(close).toBeFocused({ timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await page.keyboard.press("Shift+Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Anular hoja" })
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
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
    await page.screenshot({ path: info.outputPath("anulacion.png") });
    await page.goto(path);
    await expectOnce(page.getByText(/Solo lectura/));
    await expect(confirm).toHaveCount(0);
  }
);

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
  await expectOnce(page.getByText(/Solo lectura/));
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

test("instalación y aviso sin conexión, sin guardar datos", async ({
  page,
  playwright,
  baseURL,
}) => {
  // Sin sesión: el navegador descarga estos archivos antes de que alguien entre.
  const guest = await playwright.request.newContext({ baseURL });
  for (const file of ["/sw.js", "/offline.html", "/manifest.json"])
    expect((await guest.get(file, { maxRedirects: 0 })).status(), file).toBe(
      200
    );
  const manifest = await (await guest.get("/manifest.json")).json();
  await guest.dispose();

  await page.goto("/sheets?tab=all");
  await expectOnce(page.getByText("hoja.pdf"));
  const icons: { src: string; sizes: string }[] = manifest.icons;
  expect(
    await page.evaluate(
      (list) =>
        Promise.all(
          list.map(async ({ src }) => {
            const image = new Image();
            image.src = src;
            await image.decode();
            return image.naturalWidth + "x" + image.naturalHeight;
          })
        ),
      icons
    )
  ).toEqual(icons.map((icon) => icon.sizes));

  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.reload();
  await expectOnce(page.getByText("hoja.pdf"));
  const cached = () =>
    page.evaluate(async () => {
      const paths: string[] = [];
      for (const key of await caches.keys())
        for (const request of await (await caches.open(key)).keys())
          paths.push(new URL(request.url).pathname);
      return paths;
    });
  expect(await cached()).toEqual(["/offline.html"]);

  await page.context().setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Sin conexión" })
  ).toBeVisible();
  await expect(page.getByText("hoja.pdf")).toHaveCount(0);
  await checkAccess(page);
  await page.context().setOffline(false);
  await page.getByRole("link", { name: "Intentar de nuevo" }).click();
  await expectOnce(page.getByText("hoja.pdf"));
  expect(new URL(page.url()).pathname).toBe("/sheets");
  expect(await cached()).toEqual(["/offline.html"]);
});

function workbook(name: string, rows: (string | number)[][]) {
  const book = utils.book_new();
  utils.book_append_sheet(book, utils.aoa_to_sheet(rows), "Datos");
  return {
    name,
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(write(book, { bookType: "xlsx", type: "array" })),
  };
}
// Durante la carga puede existir un instante una copia oculta del contenido.
// Contar solo lo visible la ignora y sigue detectando duplicados reales.
async function expectOnce(locator: Locator) {
  await expect(locator.filter({ visible: true })).toHaveCount(1);
}
async function visit(page: Page, route: string) {
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith("/api/sheets/activity") && r.ok(),
      { timeout: 45000 }
    ),
    page.goto(route, { waitUntil: "load" }),
  ]);
}

async function checkAccess(page: Page) {
  const small = await page
    .locator("button:visible, a[href]:visible, [role=option]:visible")
    .evaluateAll((nodes) =>
      nodes
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.width < 43.99 || rect.height < 43.99;
        })
        .map((el) => el.getAttribute("aria-label") || el.textContent)
    );
  expect(small).toEqual([]);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    violations
      .filter((v) => v.impact === "critical" || v.impact === "serious")
      .map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])
  ).toEqual([]);
}

test(
  "ingreso parcial, filtro de errores y asignación sin saldo suficiente",
  { tag: "@ambos" },
  async ({ page }) => {
    await visit(page, "/inventory/import");
    await page.locator('input[name="reference"]').fill("Remisión mixta");
    await page.locator("input[type=file]:enabled").setInputFiles(
      workbook("mixto.xlsx", [
        ["Código", "Cantidad"],
        ["M01", "2,5"],
        ["SIN-ALTA", 5],
        ["T01", 0],
      ])
    );
    await expect(
      page.getByText("Se omitirán 2 filas con errores.")
    ).toBeVisible();
    await expect(page.getByText(/SIN-ALTA no existe/)).toBeVisible();
    await expect(page.getByText(/cantidad debe ser mayor/)).toBeVisible();
    const filter = page.getByLabel("Solo errores");
    await filter.check();
    await expect(
      page.getByText("Manguera 1/2", { exact: true })
    ).not.toBeVisible();
    await filter.uncheck();
    await expect(
      page.getByText("Manguera 1/2", { exact: true }).filter({ visible: true })
    ).toBeVisible();
    await checkAccess(page);
    await page.getByRole("button", { name: "Importar", exact: true }).click();
    await expect(page.getByText("Ingreso registrado")).toBeVisible();
    expect(
      (
        await db.query(
          "select material_id,quantity from inventory_movements where movement_type='stock_in' and reference like 'Remisión mixta%'"
        )
      ).rows
    ).toEqual([{ material_id: hose, quantity: "2.500" }]);
    await visit(page, "/inventory/assign");
    const technician = page.getByLabel(/^Técnico/);
    await technician.focus();
    await page.keyboard.press("ArrowDown");
    const search = page.getByRole("combobox").filter({ visible: true });
    await expect(search).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(technician).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(technician).toContainText("Ana Gómez");
    await page.getByLabel("Buscar material").fill("M01");
    await page.getByRole("button", { name: "Agregar", exact: true }).click();
    const amount = page.getByLabel("Cantidad de M01");
    await amount.fill("3");
    const next = page.getByRole("button", { name: "Revisar asignación" });
    await expect(next).toBeDisabled();
    await expect(page.getByText(/Solo hay 2,5 m/)).toBeVisible();
    await amount.fill("2");
    await next.click();
    const confirm = page.getByRole("button", { name: "Confirmar asignación" });
    await expect(confirm).toBeVisible();
    // Otro operador utiliza parte del saldo entre la revisión y el envío.
    await db.query(
      "select public.adjust_stock((select id from warehouses where kind='main'),$1,-2,'Corrección simultánea')",
      [hose]
    );
    await confirm.click();
    await expect(
      page.getByText(/Saldo insuficiente para M01.*0,5 m/)
    ).toBeVisible();
    await expect(next).toBeDisabled();
    await checkAccess(page);
    expect(
      (
        await db.query(
          "select 1 from inventory_movements where movement_type like 'transfer_%' and material_id=$1",
          [hose]
        )
      ).rows
    ).toEqual([]);
  }
);
test("recorrido completo con extracción fija y saldo verificado", async ({
  page,
}) => {
  test.setTimeout(210000);
  page.setDefaultNavigationTimeout(45000);
  page.setDefaultTimeout(12000);
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(user.email);
  await page.locator('input[name="password"]').fill("Prueba-local-73");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
  await visit(page, "/materials/import");
  await page.locator("input[type=file]:enabled").setInputFiles(
    workbook("catalogo.xlsx", [
      ["Código", "Nombre", "Unidad"],
      ["G73", "Manguera de gas", "m"],
    ])
  );
  await page
    .getByRole("button", { name: "Importar", exact: true })
    .click({ timeout: 12000 });
  await expect(page.getByText("Importación finalizada")).toBeVisible();
  await visit(page, "/inventory/import");
  await expect(page.locator("input[type=file]")).toBeEnabled();
  await page.locator('input[name="reference"]').fill("Remisión 73");
  await page.locator("input[type=file]:enabled").setInputFiles(
    workbook("ingreso.xlsx", [
      ["Código", "Cantidad"],
      ["G73", 10],
    ])
  );
  await page
    .getByRole("button", { name: "Importar", exact: true })
    .click({ timeout: 12000 });
  await expect(page.getByText("Ingreso registrado")).toBeVisible();
  async function pickTech() {
    await page.getByLabel(/^Técnico/).click({ timeout: 9500 });
    await page.getByRole("option", { name: /Ana Gómez/ }).click();
  }
  await visit(page, "/inventory/assign");
  await pickTech();
  await page.getByLabel("Buscar material").fill("G73");
  await page
    .getByRole("button", { name: "Agregar", exact: true })
    .click({ timeout: 9000 });
  await page.getByLabel("Cantidad de G73").fill("6");
  await page.getByRole("button", { name: "Revisar asignación" }).click();
  await page.getByRole("button", { name: "Confirmar asignación" }).click();
  await expect(page.getByText("Asignación registrada")).toBeVisible();
  await visit(page, "/sheets/new");
  await pickTech();
  await page
    .locator("input[multiple]")
    .setInputFiles("eval/examples/hoja-1.pdf");
  await page
    .getByRole("button", { name: "Subir 1 hoja" })
    .click({ timeout: 15000 });
  const open = page.getByRole("link", { name: /Hoja lista para revisar/ });
  await expect(open).toBeVisible({ timeout: 20000 });
  const readyCount = (
    await db.query<{ n: number }>(
      "select count(*)::int n from sheets where status='ready_for_review'"
    )
  ).rows[0]!.n;
  await expect(
    page
      .getByRole("navigation", { name: "Navegación inferior" })
      .getByLabel(/por revisar/)
  ).toHaveText(String(readyCount));
  await expect(
    page.getByRole("link", { name: /Por revisar.*hoja-1[.]pdf/ })
  ).toBeVisible();
  await page.screenshot({ path: "test-results/hoja-lista.png" });
  await open.click();
  await expect(page.getByText(/La foto parece borrosa/)).toBeVisible();
  await expect(page.getByLabel("Material", { exact: true })).toContainText(
    "G73"
  );
  await page.getByLabel("Cantidad", { exact: true }).fill("3");
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Confirmar consumo" })
    .click({ timeout: 8000 });
  await page.getByRole("button", { name: "Sí, confirmar" }).click();
  await expect(page.getByText("Consumo confirmado")).toBeVisible();
  await expect(page.getByText("3 m", { exact: true })).toHaveCount(2);
  await expect(
    page
      .getByRole("navigation", { name: "Navegación inferior" })
      .getByLabel(/por revisar/)
  ).toHaveText(String(readyCount - 1));
  await page.goto("/technicians/" + tech);
  await expect(page.getByText("G73 · Manguera de gas")).toBeVisible();
  await expect(page.getByText("3 m", { exact: true })).toBeVisible();
  expect(
    (
      await db.query(
        "select w.kind,b.balance::int balance from stock_balances b join warehouses w on w.id=b.warehouse_id join materials m on m.id=b.material_id where m.code='G73' order by w.kind"
      )
    ).rows
  ).toEqual([
    { kind: "main", balance: 4 },
    { kind: "technician", balance: 3 },
  ]);
});

test("recupera una hoja sin líneas y reemplaza una lectura fallida tras un corte", async ({
  page,
}) => {
  test.setTimeout(100000);
  await page.goto("/sheets/" + nextId + "/review");
  await expect(page.getByText(/No se encontraron ítems/)).toBeVisible();
  await page.getByRole("button", { name: "Agregar línea" }).first().click();
  await page.getByLabel("Cantidad", { exact: true }).fill("1,5");
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Cantidad", { exact: true })).toHaveValue("1,5");
  const previous = crypto.randomUUID();
  await db.query(
    "insert into sheets(id,org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status,extraction_error) values($1,$2,$3,'fallida.pdf','fallida.pdf','application/pdf',2,'fallida','failed','Se agotó la cuota de lectura. Intenta más tarde.')",
    [previous, org, tech]
  );
  await page.goto("/sheets/" + previous);
  await expect(page.getByText(/Se agotó la cuota/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Reintentar", exact: true })
  ).toBeVisible();
  let interrupted = false;
  await page.route(
    "**/storage/v1/object/sheet-files/**/original.pdf",
    async (route) => {
      if (route.request().method() === "POST" && !interrupted) {
        interrupted = true;
        await route.abort("internetdisconnected");
      } else await route.continue();
    }
  );
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Volver a subir" }).click();
  await (await chooser).setFiles("eval/examples/hoja-2.pdf");
  await expect(page.getByText(/Reintentando la subida/)).toBeVisible();
  expect(interrupted).toBe(true);
  expect(
    (await db.query("select status from sheets where id=$1", [previous])).rows
  ).toEqual([{ status: "failed" }]);
  const link = page.getByRole("link", { name: /Hoja lista para revisar/ });
  await expect(link).toBeVisible({ timeout: 20000 });
  const { rows } = await db.query<{ status: string; replaced_by: string }>(
    "select status,replaced_by from sheets where id=$1",
    [previous]
  );
  expect(rows[0]?.status).toBe("discarded");
  await expect(link).toHaveAttribute(
    "href",
    "/sheets/" + rows[0]?.replaced_by + "/review"
  );
  expect(
    (
      await db.query(
        "select id from sheets where original_filename='hoja-2.pdf'"
      )
    ).rows
  ).toHaveLength(1);
});

async function withReportCompany(
  page: Page,
  baseURL: string,
  run: () => Promise<void>
) {
  const previous = { userId: user.id, org };
  try {
    user.id = crypto.randomUUID();
    await db.exec(`begin; reset role;
      insert into auth.users(id) values ('${user.id}');
      set local role authenticated;
      set local request.jwt.claim.sub='${user.id}';`);
    org = (
      await db.query<{ id: string }>(
        "select public.bootstrap_organization('Taller de prueba','Ana') id"
      )
    ).rows[0]!.id;

    await setSession(page, baseURL!);
    await run();
  } finally {
    await db.exec("rollback");
    user.id = previous.userId;
    org = previous.org;
  }
}

test("panel móvil con 5000 movimientos", async ({ page, baseURL }) => {
  await withReportCompany(page, baseURL!, async () => {
    await page.goto("/dashboard");
    await expect(
      page.getByRole("link", { name: /Empieza importando tu catálogo/ })
    ).toHaveAttribute("href", "/materials/import");
    await db.exec(readFileSync("e2e/dashboard.sql", "utf8"));
    expect(
      (await db.query("select count(*)::int as total from inventory_movements"))
        .rows
    ).toEqual([{ total: 5000 }]);
    const recent = page
      .getByRole("list", { name: "Últimos movimientos" })
      .getByRole("listitem");
    const popular = page
      .getByRole("list", { name: "Consumo por material" })
      .getByRole("listitem");
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      await page.goto("/dashboard", { waitUntil: "commit" });
      await recent.nth(9).waitFor({ state: "visible" });
      times.push(await page.evaluate(() => Math.round(performance.now())));
    }
    console.log("Inicio a 360 px con 5000 movimientos (ms)", times);
    if (process.env.DASHBOARD_PRODUCTION === "1")
      expect(Math.max(...times)).toBeLessThan(2000);
    await expect(recent).toHaveCount(10);
    await expect(
      recent.first().getByRole("link", { name: /Ver hoja/ })
    ).toHaveAttribute("href", /^\/sheets\/[a-f0-9-]+$/);
    await expect(popular).toHaveCount(5);
    await expect(popular.first()).toContainText("Manguera de gas");
    await expect(popular.first()).toContainText(/4[.]?500 m/);
    const pending = page.getByRole("navigation", { name: "Pendientes" });
    for (const [name, url] of [
      ["2 Hojas por revisar", "/sheets?tab=review"],
      ["1 Hojas con error", "/sheets?tab=failed"],
      ["3 Materiales con stock bajo", "/inventory?low=1"],
      [
        "1 Técnicos con saldo negativo",
        "/inventory?tab=technicians&negative=1",
      ],
    ] as const) {
      await expect(pending.getByRole("link", { name })).toHaveAttribute(
        "href",
        url
      );
    }
    await expect(
      page
        .getByRole("navigation", { name: "Accesos rápidos" })
        .getByRole("link")
    ).toHaveCount(3);
    await page.screenshot({
      path: "test-results/dashboard-movil.png",
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(360);
    await pending.getByRole("link", { name: /stock bajo/ }).click();
    await expect(page.getByText("3 materiales", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /^Cinta de teflón/ })
    ).toBeVisible();
    await page.goto("/inventory?tab=technicians&negative=1");
    await expectOnce(page.getByText("Carolina Pérez", { exact: true }));
    await expect(page.getByText("Pedro Ruiz")).toHaveCount(0);
  });
});

test("cinco reportes con paginación y exportación completa a 360 px", async ({
  page,
  baseURL,
}) => {
  await withReportCompany(page, baseURL!, async () => {
    await db.exec(readFileSync("e2e/dashboard.sql", "utf8"));
    await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith("/api/sheets/activity") && r.ok()
      ),
      page.goto("/reports"),
    ]);
    const main = page.getByRole("main");
    const exportButton = page.getByRole("button", { name: "Exportar a Excel" });
    const selector = main.getByLabel("Reporte", { exact: true });
    await expect(
      main.getByText("10 filas · 450 hojas incluidas")
    ).toBeVisible();
    for (const [kind, title, count, numberColumn] of [
      ["installation", "Consumo por instalación", 10, "E"],
      ["technician", "Consumo por técnico", 10, "F"],
      ["material", "Consumo por material", 10, "F"],
      ["inventory", "Estado de inventario", 1500, "E"],
      ["sheets", "Hojas", 453, "F"],
    ] as const) {
      if (kind !== "installation") await selector.selectOption(kind);
      await expect(
        page.getByRole("heading", { name: title, exact: true })
      ).toBeVisible();
      await expect(exportButton).toBeEnabled();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBe(360);
      if (kind === "inventory") {
        await page
          .getByRole("button", { name: "Siguiente", exact: true })
          .click();
        await expect(main.getByText("Página 2 de 75")).toBeVisible();
      }
      if (kind === "technician")
        await page.screenshot({ path: "test-results/reportes-movil.png" });
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        exportButton.click(),
      ]);
      const path = "test-results/report-" + kind + ".xlsx";
      await download.saveAs(path);
      const book = read(readFileSync(path), { cellNF: true });
      const sheet = book.Sheets.Datos!;
      expect(utils.sheet_to_json(sheet)).toHaveLength(count);
      expect(sheet[numberColumn + "2"].t).toBe("n");
      if (kind === "sheets") expect(sheet.B2.z).toBe("dd/mm/yyyy");
      if (kind === "installation") {
        expect(sheet.E2.v).toBe(4500);
        expect(book.Sheets.Resumen!.B6.v).toBe(450);
      }
    }
    await selector.selectOption("technician");
    await expect(
      page.getByRole("heading", { name: "Consumo por técnico", exact: true })
    ).toBeVisible();
    const filtersButton = main.getByRole("button", { name: /^Filtros/ });
    await filtersButton.click();
    await main.getByText("Todos los técnicos", { exact: true }).click();
    await page.getByRole("option", { name: /Pedro Ruiz/ }).click();
    await expect(exportButton).toBeDisabled();
    await page.getByRole("button", { name: "Aplicar filtros" }).click();
    await expect(
      main.getByText("Sin resultados", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Quitar filtros" }).click();
    await expect(exportButton).toBeEnabled();
    await filtersButton.click();
    await main.getByLabel("Desde").fill("2025-02-02");
    await main.getByLabel("Hasta").fill("2025-02-01");
    await expect(
      page.getByRole("button", { name: "Aplicar filtros" })
    ).toBeDisabled();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.getByRole("table")).toBeVisible();
  });
});

if (process.env.AUDIT_MOBILE === "1") {
  test("Lighthouse móvil en pantallas reales de la aplicación", async ({
    baseURL,
  }, info) => {
    test.setTimeout(240000);
    const { default: lighthouse } = await import("lighthouse");
    const { writeFileSync } = await import("node:fs");
    const port = 9333;
    const context = await chromium.launchPersistentContext("", {
      channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
      args: [
        "--remote-debugging-port=" + port,
        "--remote-debugging-address=127.0.0.1",
      ],
    });
    try {
      const page = context.pages()[0]!;
      for (const [name, route] of [
        ["login", "/login"],
        ["panel", "/dashboard"],
        ["ingreso", "/inventory/import"],
        ["asignacion", "/inventory/assign"],
        ["revision", path],
      ] as const) {
        if (name !== "login") await setSession(page, baseURL!);
        const result = await lighthouse(baseURL! + route, {
          port,
          onlyCategories: ["accessibility"],
          output: "html",
          disableStorageReset: true,
          formFactor: "mobile",
          logLevel: "error",
        });
        if (!result) throw Error("No se obtuvo un informe");
        writeFileSync(info.outputPath(name + ".html"), String(result.report));
        const { lhr } = result;
        expect(new URL(lhr.finalDisplayedUrl).pathname).toBe(route);
        const score = (lhr.categories.accessibility!.score ?? 0) * 100;
        const failures = Object.values(lhr.audits)
          .filter((a) => a.score === 0 || a.errorMessage)
          .map((a) => a.id);
        console.log(name, score, failures);
        expect.soft(score).toBeGreaterThanOrEqual(90);
        expect.soft(failures).toEqual([]);
      }
    } finally {
      await context.close();
    }
  });
}
