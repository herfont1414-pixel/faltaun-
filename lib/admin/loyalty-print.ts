import { getPool } from "@/lib/admin/db";
import { listRewards } from "@/lib/admin/loyalty";
import { stampsToNext } from "@/lib/admin/loyalty-rewards";
import { INSTAGRAM_HANDLE } from "@/lib/brand";
import { EscPosBuilder, charsFor, wrapWords } from "@/lib/admin/escpos";
import { escapeHtml, wrap } from "@/lib/admin/print-templates";
import type { PrintConfig } from "@/lib/admin/types";

// Papeles del canje de un premio de fidelidad:
//  - "comanda": para la cocina, como una comanda común, con el producto del premio y el
//    aviso de que va SIN CARGO;
//  - "ticket": un ticket lindo para el cliente ("¡Ganaste tu premio!"), para pegar en la
//    bolsa o la caja del pedido.
export type RewardDoc = "comanda" | "ticket";

export interface RewardPrintData {
  grantId: string;
  customerName: string | null;
  rewardName: string;
  // Lo que prepara la cocina: el producto entregado o, si no se indicó, el nombre del premio.
  item: string;
  milestone: number;
  stamps: number;
  next: { rewardName: string; remaining: number } | null;
  at: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getRewardPrintData(grantId: string): Promise<RewardPrintData> {
  if (!UUID.test(grantId)) throw new Error("Ese premio no existe");
  const pool = getPool();
  const { rows } = await pool.query(
    `select g.id, g.phone, g.milestone, g.redeemed_at, g.created_at, g.delivered_product_name,
            r.name as reward_name, p.name as reward_product_name, a.name as customer_name, a.stamps
     from gestion_loyalty_grants g
     join gestion_loyalty_rewards r on r.id = g.reward_id
     left join gestion_products p on p.id = r.product_id
     left join gestion_loyalty_accounts a on a.phone = g.phone
     where g.id = $1`,
    [grantId]
  );
  const g = rows[0];
  if (!g) throw new Error("Ese premio no existe");
  const stamps = Number(g.stamps ?? 0);
  const rules = (await listRewards()).filter((r) => r.active);
  const next = stampsToNext(rules, stamps);
  return {
    grantId: String(g.id),
    customerName: g.customer_name ?? null,
    rewardName: g.reward_name,
    item: g.delivered_product_name || g.reward_product_name || g.reward_name,
    milestone: Number(g.milestone),
    stamps,
    next: next ? { rewardName: next.rule.name, remaining: next.remaining } : null,
    at: String(g.redeemed_at ?? g.created_at ?? new Date().toISOString()),
  };
}

const firstName = (name: string | null) => (name ? name.trim().split(/\s+/)[0] : "");
const when = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

// ---------- Impresora térmica (ESC/POS) ----------

export function renderRewardEscPos(doc: RewardDoc, data: RewardPrintData, config: PrintConfig): Buffer {
  const width = charsFor(config.paperWidthMm);
  const doubleWidth = config.paperWidthMm === 58 ? 15 : 24;
  const b = new EscPosBuilder().init();

  if (doc === "comanda") {
    // Igual que una comanda común: letra doble para lo que hay que preparar, sin negrita.
    b.align("center").size(2, 2).line("PREMIO");
    b.size(1, 2).line("** SIN CARGO **").size(1, 1).align("left");
    b.line(when(data.at));
    if (data.customerName) b.line(`Cliente: ${data.customerName}`);
    b.line(`Madero Club: ${data.milestone} sellos`);
    b.hr(width);
    b.size(2, 2);
    for (const l of wrapWords(`1 ${data.item.toUpperCase()}`, doubleWidth, "  ")) b.line(l);
    b.size(1, 1);
    b.cut();
    return b.build();
  }

  // Ticket para el cliente.
  const name = firstName(data.customerName);
  b.align("center");
  if (config.headerText) b.size(2, 1).line(config.headerText).size(1, 1);
  b.line("* * *  MADERO CLUB  * * *");
  b.feed(1);
  b.size(2, 2);
  for (const l of wrapWords("FELICITACIONES!", doubleWidth)) b.line(l);
  if (name) for (const l of wrapWords(name.toUpperCase(), doubleWidth)) b.line(l);
  b.size(1, 1).feed(1);
  b.line("Ganaste tu premio:");
  b.size(2, 2);
  for (const l of wrapWords(data.rewardName.toUpperCase(), doubleWidth)) b.line(l);
  b.size(1, 1).feed(1);
  b.line(`Juntaste ${data.milestone} sellos. Bien ahi!`);
  b.hr(width);
  if (data.next) {
    const plural = data.next.remaining === 1 ? "" : "s";
    b.line(`Te falta${data.next.remaining === 1 ? "" : "n"} ${data.next.remaining} sello${plural} para:`);
    for (const l of wrapWords(data.next.rewardName, width)) b.line(l);
    b.feed(1);
  }
  b.line("Gracias por elegirnos!");
  b.feed(1);
  b.line(`Instagram: @${INSTAGRAM_HANDLE}`);
  b.line(when(data.at));
  b.cut();
  return b.build();
}

// ---------- Navegador (cuando no hay impresión directa) ----------

export function renderRewardHtml(doc: RewardDoc, data: RewardPrintData, config: PrintConfig): string {
  if (doc === "comanda") {
    return wrap(
      config,
      `<div class="center comanda-origin" style="font-size:26px">PREMIO</div>
       <div class="center bold body-text">** SIN CARGO **</div>
       <div class="body-text">${escapeHtml(when(data.at))}</div>
       ${data.customerName ? `<div class="body-text">Cliente: ${escapeHtml(data.customerName)}</div>` : ""}
       <div class="body-text">Madero Club: ${data.milestone} sellos</div>
       <hr />
       <div class="comanda-item" style="font-size:22px">1 ${escapeHtml(data.item.toUpperCase())}</div>`
    );
  }
  const name = firstName(data.customerName);
  const next = data.next
    ? `<div class="center body-text">Te falta${data.next.remaining === 1 ? "" : "n"} ${data.next.remaining} sello${data.next.remaining === 1 ? "" : "s"} para: <b>${escapeHtml(data.next.rewardName)}</b></div>`
    : "";
  return wrap(
    config,
    `${config.headerText ? `<div class="center bold header-text">${escapeHtml(config.headerText)}</div>` : ""}
     <div class="center body-text">★ MADERO CLUB ★</div>
     <div class="center bold" style="font-size:26px;margin-top:10px">¡FELICITACIONES${name ? `,<br>${escapeHtml(name.toUpperCase())}` : ""}!</div>
     <div class="center body-text" style="margin-top:8px">Ganaste tu premio:</div>
     <div class="center bold" style="font-size:24px">${escapeHtml(data.rewardName.toUpperCase())}</div>
     <div class="center body-text" style="margin-top:6px">Juntaste ${data.milestone} sellos. ¡Bien ahí!</div>
     <hr />
     ${next}
     <div class="center body-text">¡Gracias por elegirnos!</div>
     <div class="center footer-text" style="margin-top:6px">Instagram: @${escapeHtml(INSTAGRAM_HANDLE)}</div>
     <div class="center footer-text">${escapeHtml(when(data.at))}</div>`
  );
}
