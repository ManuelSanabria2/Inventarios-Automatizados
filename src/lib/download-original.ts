import { createHash } from "node:crypto";
import {
  bucket,
  checkSignature,
  sheetPath,
  storedType,
} from "@/lib/domain/sheet-files";
import type { createClient } from "@/lib/supabase/server";
type Db = Awaited<ReturnType<typeof createClient>>;
export async function downloadOriginal(
  db: Db,
  orgId: string,
  id: string,
  item: {
    mime_type: string;
    storage_path: string;
    file_size: number;
    file_hash: string;
  },
  maxMb: number
) {
  const mimeType = storedType.parse(item.mime_type);
  if (
    item.storage_path !== sheetPath(orgId, id, mimeType) ||
    item.file_size < 1 ||
    item.file_size > maxMb * 1024 * 1024
  )
    throw new Error("INVALID_FILE");
  const { data, error } = await db.storage.from(bucket).download(
    item.storage_path,
    {},
    {
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    }
  );
  if (
    error ||
    !data ||
    data.size !== item.file_size ||
    data.type.split(";")[0] !== mimeType
  )
    throw new Error("INVALID_FILE");
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (
    !checkSignature(bytes, mimeType) ||
    createHash("sha256").update(bytes).digest("hex") !== item.file_hash
  )
    throw new Error("INVALID_FILE");
  return { bytes, mimeType };
}
