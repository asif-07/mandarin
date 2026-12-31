import { redirect } from "next/navigation";

/** The visa pack moved to its own section. */
export default async function VisaPackRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/shanghai-visa/${id}`);
}
