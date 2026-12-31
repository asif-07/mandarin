import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { launchBrowser } from "@/lib/pdf/browser";
import { buildVisaPackPdf, buildVisaPackZip, checkVisaPack, collectAssets, DEFAULT_OPTIONS, loadVisaPackGroup, type PackOptions } from "@/lib/visa/shanghai-pack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/groups/:id/visa-pack?format=zip|pdf&ticket=per_applicant|group&hotel=per_applicant|group[&force=1]
 * The Shanghai group visa pack: as a ZIP with numbered folders, or as one
 * merged PDF in the same order. Blocking problems stop the download unless
 * force=1.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getCurrentProfile())) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const q = request.nextUrl.searchParams;
  const format = q.get("format") === "pdf" ? "pdf" : "zip";
  const options: PackOptions = { ticket: q.get("ticket") === "group" ? "group" : DEFAULT_OPTIONS.ticket, hotel: q.get("hotel") === "per_applicant" ? "per_applicant" : DEFAULT_OPTIONS.hotel };
  const supabase = await createClient();
  const data = await loadVisaPackGroup(supabase, id);
  if (!data) return NextResponse.json({ error: "Group not found" }, { status: 404 });
  const errors = checkVisaPack(data).filter((c) => c.level === "error");
  if (errors.length && q.get("force") !== "1") {
    return NextResponse.json({ error: `The pack is not complete: ${errors.map((e) => e.text).join("; ")}` }, { status: 400 });
  }
  let browser;
  try {
    browser = await launchBrowser();
    const assets = await collectAssets(supabase, data, options, browser);
    const built = format === "pdf" ? await buildVisaPackPdf(data, assets) : await buildVisaPackZip(data, assets);
    return new NextResponse(Buffer.from(built.bytes), {
      headers: {
        "content-type": format === "pdf" ? "application/pdf" : "application/zip",
        "content-disposition": `attachment; filename="${built.fileName}"`,
        "cache-control": "no-store",
        "x-pack-warnings": encodeURIComponent(built.warnings.join(" | ")).slice(0, 2000),
      },
    });
  } catch (e) {
    console.error("visa pack failed", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not build the visa pack" }, { status: 500 });
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
