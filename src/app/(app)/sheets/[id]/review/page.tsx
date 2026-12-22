import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getTechnicians, getInstallations } from "@/lib/team";
import { getSheetReview } from "../actions";
import { reviewInputs, originalUrl } from "./actions";
import { ReviewEditor } from "./review-editor";

type Props = { params: Promise<{ id: string }> };
async function Review({ params }: Props) {
  const { id } = await params;
  const result = await getSheetReview(id);
  if (!result.ok) {
    if (result.error.code === "REVIEW_FAILED")
      throw new Error(result.error.message);
    notFound();
  }
  const { sheet, materials } = result.data;
  const editable = sheet.status === "ready_for_review";
  const [url, technicians, installations, context] = await Promise.all([
    originalUrl(id),
    editable ? getTechnicians() : [],
    editable ? getInstallations() : [],
    editable ? reviewInputs({ id, header: sheet, catalog: true }) : null,
  ]);
  if (context && !context.ok) throw new Error(context.error);
  return (
    <ReviewEditor
      key={id}
      review={result.data}
      url={url}
      technicians={technicians}
      installations={installations}
      catalog={
        context?.materials ??
        materials.map((m) => ({
          ...m,
          limit: null,
          category: null,
          max_reasonable_qty: null,
        }))
      }
      inputs={{
        balances: context?.balances ?? {},
        existingSheets: context?.existingSheets ?? [],
      }}
    />
  );
}

export default function ReviewPage(props: Props) {
  return (
    <Suspense
      fallback={
        <main role="status" className="p-6">
          Abriendo la revisión…
        </main>
      }
    >
      <Review {...props} />
    </Suspense>
  );
}
