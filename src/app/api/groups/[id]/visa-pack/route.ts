import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { buildVisaPackZip, checkVisaPack, loadVisaPackGroup } from "@/lib/visa/shanghai-pack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/groups/:id/visa-pack[?force=1] — the Shanghai group visa pack as
 * a ZIP: numbered folders for passport (PDF, data page only), photo (JPG
 * 30–80 KB), air ticket, hotel voucher and itinerary, plus the applicants
 * list. Blocking problems stop the download unless force=1.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getCurrentProfile())) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const supabase = await createClient();
  const data = await loadVisaPackGroup(supabase, id);
  if (!data) return NextResponse.json({ error: "Group not found" }, { status: 404 });
  const errors = checkVisaPack(data).filter((c) => c.level === "error");
  if (errors.length && request.nextUrl.searchParams.get("force") !== "1") {
    return NextResponse.json({ error: `The pack is not complete: ${errors.map((e) => e.text).join("; ")}` }, { status: 400 });
  }
  try {
    const built = await buildVisaPackZip(supabase, data);
    return new NextResponse(Buffer.from(built.bytes), {
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${built.fileName}"`,
        "cache-control": "no-store",
        "x-pack-warnings": encodeURIComponent(built.warnings.join(" | ")).slice(0, 2000),
      },
    });
  } catch (e) {
    console.error("visa pack failed", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not build the visa pack" }, { status: 500 });
  }
}
