"use client";

import { MessageCircle, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonClass } from "../ui/button";

function record(kind: "whatsapp" | "phone", businessId: string, productId?: string) {
  try {
    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, businessId, productId }),
      keepalive: true,
    });
  } catch {
    // Tracking must never block contact.
  }
}

/** Direct contact links. Clicks are recorded as real analytics events for the business. */
export function ContactButtons({ businessId, productId, whatsapp, phone, productTitle }: { businessId: string; productId?: string; whatsapp: string | null; phone: string | null; productTitle?: string }) {
  const t = useTranslations("product");
  if (!whatsapp && !phone) return null;
  const waText = productTitle ? encodeURIComponent(t("whatsappPrefill", { title: productTitle })) : "";
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {whatsapp ? (
        <a
          href={`https://wa.me/${whatsapp.replace(/\D/g, "")}${waText ? `?text=${waText}` : ""}`}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={() => record("whatsapp", businessId, productId)}
          className={buttonClass("secondary", "md", "w-full")}
        >
          <MessageCircle className="h-4 w-4 text-leaf-700" aria-hidden />
          WhatsApp
        </a>
      ) : null}
      {phone ? (
        <a href={`tel:${phone}`} onClick={() => record("phone", businessId, productId)} className={buttonClass("secondary", "md", "w-full")}>
          <Phone className="h-4 w-4" aria-hidden />
          <span dir="ltr">{t("call")}</span>
        </a>
      ) : null}
    </div>
  );
}
