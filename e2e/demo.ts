// Demo local: la app con una base PostgreSQL en memoria y la sesión ya iniciada.
// Ejecutar `npm run demo` y abrir http://127.0.0.1:54591. No usa Supabase ni Gemini.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createTestDatabase } from "../scripts/test-database";

const APP = "http://127.0.0.1:3349";
const API_PORT = 54591;
const user = {
  id: crypto.randomUUID(),
  email: "demo@example.invalid",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
};
const session = {
  access_token: "test.jwt.local",
  refresh_token: "test",
  expires_in: 315360000,
  expires_at: Math.floor(Date.now() / 1000) + 315360000,
  token_type: "bearer",
  user,
};
const cookie =
  "sb-127-auth-token=base64-" +
  Buffer.from(JSON.stringify(session)).toString("base64url");
const originalPdf = readFileSync("eval/examples/hoja-1.pdf");
const uploads = new Map<string, { bytes: Buffer; mime: string }>();

let db: Awaited<ReturnType<typeof createTestDatabase>>;
async function prepareDatabase() {
  db = await createTestDatabase();
  await db.exec(`insert into auth.users(id) values ('${user.id}');
  set role authenticated; set request.jwt.claim.sub='${user.id}';
  select public.bootstrap_organization('Taller de prueba','Ana');`);
  await db.exec(readFileSync("e2e/dashboard.sql", "utf8"));
  await db.exec(readFileSync("e2e/demo.sql", "utf8"));
  await db.exec("set role authenticated");
}

const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const column = (name: string) => {
  if (!/^[a-z_]+$/.test(name)) throw new Error("Columna no válida: " + name);
  return '"' + name + '"';
};
const operators: Record<string, string> = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};

function where(query: URLSearchParams) {
  const parts: string[] = [];
  for (const [key, raw] of query) {
    if (["select", "order", "limit", "offset", "columns"].includes(key))
      continue;
    const dot = raw.indexOf(".");
    const operator = raw.slice(0, dot);
    const value = raw.slice(dot + 1);
    if (operator === "in")
      parts.push(
        column(key) +
          " in (" +
          value
            .slice(1, -1)
            .split(",")
            .map((item) => literal(item.replace(/^"|"$/g, "")))
            .join(",") +
          ")"
      );
    else if (operator === "is" && /^(null|true|false)$/.test(value))
      parts.push(column(key) + " is " + value);
    else if (operators[operator])
      parts.push(column(key) + operators[operator] + literal(value));
    else throw new Error("Filtro no simulado: " + key + "=" + raw);
  }
  return parts.length ? " where " + parts.join(" and ") : "";
}

async function list(source: string, query: URLSearchParams) {
  const filter = where(query);
  const order = query
    .get("order")
    ?.split(",")
    .map((item) => {
      const [name, direction] = item.split(".");
      return column(name!) + (direction === "desc" ? " desc" : "");
    })
    .join(",");
  const offset = Number(query.get("offset") || 0);
  const { rows } = await db.query<{ item: unknown }>(
    `select to_jsonb(x) item from (select * from ${source} t${filter}` +
      (order ? " order by " + order : "") +
      ` limit ${Number(query.get("limit") || 1000)} offset ${offset}) x`
  );
  const total = await db.query<{ n: number }>(
    `select count(*)::int n from ${source} t${filter}`
  );
  return {
    items: rows.map((row) => row.item),
    range:
      (rows.length ? offset + "-" + (offset + rows.length - 1) : "*") +
      "/" +
      total.rows[0]!.n,
  };
}

async function write(
  table: string,
  method: string,
  query: URLSearchParams,
  body: string
) {
  const target = "public." + column(table);
  let sql = "delete from " + target + where(query);
  if (method !== "DELETE") {
    const names = Object.keys(JSON.parse(body)).map(column).join(",");
    const values = `select ${names} from jsonb_populate_record(null::${target},${literal(body)}::jsonb)`;
    sql =
      method === "POST"
        ? `insert into ${target}(${names}) ${values}`
        : `update ${target} set (${names})=(${values})` + where(query);
  }
  const { rows } = await db.query(sql + " returning *");
  return rows;
}

async function call(name: string, input: Record<string, unknown>) {
  const { rows } = await db.query<{
    names: string[] | null;
    types: string[];
    many: boolean;
    record: boolean;
  }>(
    `select proargnames names, proretset many, t.typtype='c' record,
       array(select format_type(a,null) from unnest(proargtypes) a) types
     from pg_proc p join pg_type t on t.oid=prorettype
     where pronamespace='public'::regnamespace and proname=$1`,
    [name]
  );
  const definition = rows[0];
  if (!definition) throw new Error("Función desconocida: " + name);
  const args = Object.entries(input).map(([key, value]) => {
    const type = definition.types[definition.names!.indexOf(key)]!;
    if (value === null) return `${column(key)}=>null`;
    const text = type.endsWith("[]")
      ? "array[" + (value as string[]).map(literal).join(",") + "]"
      : literal(typeof value === "object" ? JSON.stringify(value) : `${value}`);
    return `${column(key)}=>${text}::${type}`;
  });
  return {
    source: `public.${column(name)}(${args.join(",")})`,
    table: definition.many || definition.record,
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url!, "http://127.0.0.1");
  const name = url.pathname.split("/").pop()!;
  res.setHeader("Access-Control-Allow-Origin", APP);
  res.setHeader(
    "Access-Control-Allow-Headers",
    "apikey,authorization,content-type,x-upsert,x-client-info"
  );
  res.setHeader("Access-Control-Allow-Methods", "POST,GET,OPTIONS");
  const json = (value: unknown, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(value ?? null));
  };
  try {
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    if (url.pathname === "/")
      // Las cookies se comparten entre puertos del mismo equipo.
      return res
        .writeHead(302, {
          location: APP + "/dashboard",
          "set-cookie": cookie + "; Path=/; SameSite=Lax",
        })
        .end();
    const parts: Buffer[] = [];
    for await (const part of req) parts.push(Buffer.from(part));
    const body = Buffer.concat(parts);

    if (url.pathname.startsWith("/auth/v1/")) {
      if (name === "logout") return res.writeHead(204).end();
      return json(name === "user" ? user : session);
    }
    if (url.pathname.startsWith("/storage/v1/object/")) {
      if (url.pathname.endsWith("/sign/sheet-files")) return json([]);
      const key = url.pathname.split("/sheet-files/")[1]!;
      if (req.method === "POST" && url.pathname.includes("/sign/"))
        return json({
          signedURL: "/object/sign/sheet-files/" + key + "?token=test",
        });
      if (req.method === "POST") {
        await db.query(
          "insert into storage.objects(bucket_id,name) values('sheet-files',$1)",
          [key]
        );
        uploads.set(key, { bytes: body, mime: req.headers["content-type"]! });
        return json({ Key: key });
      }
      const file = uploads.get(key) ?? {
        bytes: originalPdf,
        mime: "application/pdf",
      };
      if (url.pathname.includes("/info/"))
        return json({
          size: file.bytes.length,
          contentType: file.mime,
          metadata: { size: file.bytes.length, mimetype: file.mime },
        });
      return res.writeHead(200, { "content-type": file.mime }).end(file.bytes);
    }

    let items: unknown[];
    if (url.pathname.includes("/rpc/")) {
      const { source, table } = await call(
        name,
        JSON.parse(body.toString() || "{}")
      );
      if (!table) {
        const { rows } = await db.query<{ result: unknown }>(
          `select to_jsonb(${source}) result`
        );
        return json(rows[0]?.result);
      }
      // Una sola ejecución: algunas de estas funciones también escriben.
      const { rows } = await db.query<{ item: unknown }>(
        `select to_jsonb(x) item from ${source} x`
      );
      const order = url.searchParams.get("order")?.split(".")[0];
      const all = rows.map((row) => row.item as Record<string, unknown>);
      if (order)
        all.sort((a, b) => (String(a[order]) < String(b[order]) ? -1 : 1));
      const start = Number(url.searchParams.get("offset") || 0);
      items = all.slice(
        start,
        start + Number(url.searchParams.get("limit") || 1000)
      );
      res.setHeader(
        "content-range",
        (items.length ? start + "-" + (start + items.length - 1) : "*") +
          "/" +
          all.length
      );
    } else if (req.method === "GET") {
      const result = await list("public." + column(name), url.searchParams);
      items = result.items;
      res.setHeader("content-range", result.range);
    } else
      items = await write(name, req.method!, url.searchParams, body.toString());

    if (!req.headers.accept?.includes("vnd.pgrst.object")) return json(items);
    if (items.length === 1) return json(items[0]);
    return json({ code: "PGRST116", message: "Sin resultado único" }, 406);
  } catch (error) {
    const detail = error as Error & {
      code?: string;
      detail?: string;
      hint?: string;
    };
    console.warn("Demo:", req.method, url.pathname, detail.message);
    return json(
      {
        code: detail.code ?? null,
        message: detail.message,
        details: detail.detail ?? null,
        hint: detail.hint ?? null,
      },
      400
    );
  }
});

async function main() {
  await prepareDatabase();
  server.listen(API_PORT, "127.0.0.1");
  const app = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--hostname",
      "127.0.0.1",
      "--port",
      new URL(APP).port,
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + API_PORT,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-public-test",
        GEMINI_API_KEY: "local-test-only",
        INVENTORY_TEST_EXTRACTION: "playwright",
        SITE_URL: APP,
        NEXT_TELEMETRY_DISABLED: "1",
      },
    }
  );
  app.on("exit", (code) => process.exit(code ?? 0));
  process.on("exit", () => app.kill());
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.on(signal, () => process.exit(0));
  console.log(`Demo lista. Abrir http://127.0.0.1:${API_PORT}`);
}
void main();
