import { NextRequest, NextResponse } from "next/server";
import { verifyWhatsAppSignature } from "@/lib/security/whatsapp-signature";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  // Este token debe coincidir con el configurado en Meta For Developers
  const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === "subscribe" && VERIFY_TOKEN && token === VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  } else {
    return new NextResponse("Forbidden", { status: 403 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const appSecret = process.env.WHATSAPP_APP_SECRET;

    if (appSecret) {
      const signature = req.headers.get("x-hub-signature-256");
      const isValid = verifyWhatsAppSignature(rawBody, signature, appSecret);
      if (!isValid) {
        console.warn("[WEBHOOK_INVALID_SIGNATURE] Rejected unsigned or invalid WhatsApp webhook");
        return new NextResponse("Unauthorized", { status: 401 });
      }
    } else if (process.env.NODE_ENV === "production") {
      console.error("[WHATSAPP_WEBHOOK_CONFIG_ERROR] WHATSAPP_APP_SECRET is not set in production");
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const body = JSON.parse(rawBody);
    
    // Aquí procesamos los acuses de recibo (status) o mensajes entrantes
    if (body.object) {
      if (
        body.entry &&
        body.entry[0].changes &&
        body.entry[0].changes[0] &&
        body.entry[0].changes[0].value.statuses
      ) {
        const status = body.entry[0].changes[0].value.statuses[0];
        console.log(`[WHATSAPP_STATUS] Msg ID: ${status.id} is now ${status.status}`);
      }
      return new NextResponse("EVENT_RECEIVED", { status: 200 });
    } else {
      return new NextResponse("Not Found", { status: 404 });
    }
  } catch (error) {
    console.error("[WHATSAPP_WEBHOOK_ERROR]", error);
    return new NextResponse("Server Error", { status: 500 });
  }
}
