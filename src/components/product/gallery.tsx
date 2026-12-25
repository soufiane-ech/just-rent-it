"use client";

import { ImageOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { mediaSrcSet, mediaUrl, PRODUCT_IMAGE_WIDTHS } from "@/lib/media";

export type GalleryImage = { key: string; alt: string | null; width: number; height: number };

export function Gallery({ images, title }: { images: GalleryImage[]; title: string }) {
  const t = useTranslations("product");
  const [index, setIndex] = useState(0);
  const current = images[index];
  if (!current) {
    return (
      <div className="grid aspect-[4/3] place-items-center rounded-lg bg-sand-200 text-text-subtle">
        <ImageOff className="h-10 w-10" aria-hidden />
        <span className="sr-only">{t("noImage")}</span>
      </div>
    );
  }
  return (
    <div>
      <div className="overflow-hidden rounded-lg bg-sand-200">
        { }
        <img
          src={mediaUrl(current.key, 960)}
          srcSet={mediaSrcSet(current.key, PRODUCT_IMAGE_WIDTHS)}
          sizes="(min-width: 1024px) 60vw, 100vw"
          alt={current.alt ?? title}
          width={current.width}
          height={current.height}
          fetchPriority="high"
          className="aspect-[4/3] w-full object-contain"
        />
      </div>
      {images.length > 1 ? (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label={t("photos")}>
          {images.map((img, i) => (
            <li key={img.key} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-current={i === index ? "true" : undefined}
                aria-label={t("showPhoto", { n: i + 1, total: images.length })}
                className={cn("block overflow-hidden rounded-md border-2", i === index ? "border-ink-700" : "border-transparent opacity-80 hover:opacity-100")}
              >
                { }
                <img src={mediaUrl(img.key, 480)} alt="" className="h-16 w-20 object-cover" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
