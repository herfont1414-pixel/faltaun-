import { NextRequest, NextResponse } from "next/server";
import { getDbMode, getPool, isDbConfigured } from "@/lib/admin/db";
import { ensureSeeded } from "@/lib/admin/seed";
import { recordAudit, requireUser } from "@/lib/admin/auth";
import { backupDir, backupNow, getBackupStatus, getExtraDir, latestBackupAt, setExtraDir, suggestExtraDirs } from "@/lib/admin/backup";

export const dynamic = "force-dynamic";

// Copias de seguridad de la base de la PC (solo administrador): estado, carpeta extra fuera de
// la PC (pendrive / Google Drive / OneDrive) y "Hacer copia ahora".
async function guard(request: NextRequest) {
  if (!isDbConfigured() || getDbMode() !== "sqlite") {
    return { error: NextResponse.json({ error: "Las copias se hacen solo en la PC de la caja." }, { status: 400 }) };
  }
  await ensureSeeded();
  const user = await requireUser(request, ["admin"]);
  if (!user) return { error: NextResponse.json({ error: "No autorizado" }, { status: 401 }) };
  return { user };
}

async function payload() {
  const status = getBackupStatus();
  const extraDir = await getExtraDir(getPool());
  return {
    dir: backupDir(),
    lastAt: (await latestBackupAt()) ?? status.lastAt,
    lastError: status.lastError,
    extraDir,
    extraLastAt: extraDir ? ((await latestBackupAt(extraDir)) ?? status.extraLastAt ?? null) : null,
    extraError: status.extraError,
    suggestions: suggestExtraDirs(),
  };
}

export async function GET(request: NextRequest) {
  const g = await guard(request);
  if (g.error) return g.error;
  return NextResponse.json(await payload());
}

export async function POST(request: NextRequest) {
  const g = await guard(request);
  if (g.error) return g.error;
  try {
    const result = await backupNow(getPool());
    if (!result) throw new Error("No se pudo hacer la copia");
    if (result.extraError) throw new Error(`La copia en la PC salió bien, pero no en la carpeta extra: ${result.extraError}`);
    return NextResponse.json({ ...(await payload()), ok: true, extra: result.extra });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo hacer la copia" }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  const g = await guard(request);
  if (g.error) return g.error;
  const body = (await request.json().catch(() => ({}))) as { extraDir?: string | null };
  try {
    const before = await getExtraDir(getPool());
    const dir = await setExtraDir(getPool(), typeof body.extraDir === "string" ? body.extraDir : null);
    await recordAudit({ userId: g.user!.id, action: "config_change", entity: "backup_extra_dir", oldValue: before, newValue: dir });
    return NextResponse.json(await payload());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo guardar" }, { status: 400 });
  }
}
