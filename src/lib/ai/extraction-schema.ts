import { Type, type Schema } from "@google/genai";
import { z } from "zod";

const legibility = ["clear", "partial", "illegible"] as const;
const nullableText = z.string().nullable();
export const extractionSchema = z.strictObject({
  header: z.strictObject({
    technician_name: nullableText,
    installation_reference: nullableText,
    date_text: nullableText,
    notes: nullableText,
  }),
  lines: z.array(
    z.strictObject({
      page: z.int().positive(),
      row: z.int().positive(),
      description: z.string(),
      quantity_text: z.string(),
      quantity: z.number().nullable(),
      unit: nullableText,
      confidence: z.number().min(0).max(1),
      legibility: z.enum(legibility),
    })
  ),
  sheet_quality: z.strictObject({
    blurry: z.boolean(),
    cropped: z.boolean(),
    rotated: z.boolean(),
    comments: nullableText,
  }),
});
export type Extraction = z.infer<typeof extractionSchema>;

function object<T>(properties: Record<keyof T & string, Schema>): Schema {
  return { type: Type.OBJECT, properties, required: Object.keys(properties) };
}
const text = { type: Type.STRING, nullable: true };
const index = { type: Type.INTEGER, minimum: 1 };
export const responseSchema = object<Extraction>({
  header: object<Extraction["header"]>({
    technician_name: text,
    installation_reference: text,
    date_text: text,
    notes: text,
  }),
  lines: {
    type: Type.ARRAY,
    items: object<Extraction["lines"][number]>({
      page: index,
      row: index,
      description: { type: Type.STRING },
      quantity_text: { type: Type.STRING },
      quantity: { type: Type.NUMBER, nullable: true },
      unit: text,
      confidence: { type: Type.NUMBER, minimum: 0, maximum: 1 },
      legibility: { type: Type.STRING, enum: [...legibility] },
    }),
  },
  sheet_quality: object<Extraction["sheet_quality"]>({
    blurry: { type: Type.BOOLEAN },
    cropped: { type: Type.BOOLEAN },
    rotated: { type: Type.BOOLEAN },
    comments: text,
  }),
});
