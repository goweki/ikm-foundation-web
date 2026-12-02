import ApplicationGate from "@/components/layouts/application-gate";
import FormLayout from "../_components/formLayout";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const pageName = "grant";

export default function GrantApply() {
  return (
    <FormLayout page={pageName}>
      <ApplicationGate page={pageName} />
    </FormLayout>
  );
}
