import type { Metadata } from "next";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { ProductDetailView } from "@/components/catalog/ProductDetailView";
import { ReviewForm } from "@/components/catalog/ReviewForm";
import { JsonLd } from "@/components/seo/JsonLd";
import { getSiteConfig } from "@/lib/site-config/get-site-config";
import { Link } from "@/i18n/navigation";

interface ProductPageProps {
  params: Promise<{ slug: string; locale: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug, locale } = await params;
  const [product, config] = await Promise.all([
    prisma.product.findUnique({
      where: { slug, isActive: true },
      select: {
        name: true,
        description: true,
        metaTitle: true,
        metaDescription: true,
        images: {
          orderBy: { order: "asc" },
          select: { url: true, alt: true, isPrimary: true },
        },
      },
    }),
    getSiteConfig(),
  ]);

  if (!product) {
    return { title: `Producto no encontrado — ${config.appName}` };
  }

  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/$/, "");
  const primaryImage =
    product.images.find((i) => i.isPrimary) ?? product.images[0];
  const title = product.metaTitle || `${product.name} — ${config.appName}`;
  const description =
    product.metaDescription || product.description.slice(0, 160);

  return {
    title,
    description,
    alternates: {
      canonical: `${baseUrl}/${locale}/producto/${slug}`,
      languages: {
        es: `${baseUrl}/es/producto/${slug}`,
        en: `${baseUrl}/en/producto/${slug}`,
      },
    },
    openGraph: {
      title,
      description,
      ...(primaryImage && {
        images: [{ url: primaryImage.url, alt: primaryImage.alt || product.name }],
      }),
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const session = await auth();
  const isCustomer = session?.user?.role === "CUSTOMER";

  const product = await prisma.product.findUnique({
    where: { slug, isActive: true },
    select: {
      id: true,
      name: true,
      description: true,
      price: true,
      promoPrice: true,
      stock: true,
      averageRating: true,
      totalReviews: true,
      categoryId: true,
      sku: true,
      type: true,
      time: true,
      category: {
        select: { name: true }
      },
      images: {
        orderBy: { order: "asc" },
        select: { id: true, url: true, alt: true, isPrimary: true }
      },
      reviews: {
        where: { status: "APPROVED" },
        orderBy: { createdAt: "desc" },
        select: { id: true, rating: true, comment: true, createdAt: true }
      },
    } as any,
  }) as any;

  if (!product) {
    notFound();
  }

  const effectivePrice =
    product.promoPrice && product.promoPrice > 0 && product.promoPrice < product.price
      ? product.promoPrice
      : product.price;
  const primaryImg =
    product.images?.find((i: { isPrimary: boolean }) => i.isPrimary) ??
    product.images?.[0];

  const productJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": product.type === "SERVICE" ? "Course" : "Product",
    name: product.name,
    description: product.description,
    sku: product.sku,
    ...(primaryImg && { image: primaryImg.url }),
    offers: {
      "@type": "Offer",
      price: effectivePrice,
      priceCurrency: "USD",
      availability:
        product.type === "SERVICE" || product.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
    },
    ...(product.totalReviews > 0 && {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: product.averageRating,
        reviewCount: product.totalReviews,
      },
    }),
  };

  return (
    <div className="container mx-auto px-4 py-12 md:py-20 lg:px-8">
      <JsonLd data={productJsonLd} />
      <ProductDetailView product={product} />

      {/* Adding ReviewForm separately if it needs specific server-side logic or context */}
      <section className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-12">
        <div className="lg:col-start-3">
           {isCustomer ? (
             <ReviewForm productId={product.id} />
           ) : (
             <div className="bg-neutral-50 dark:bg-neutral-900/50 rounded-[2.5rem] p-10 border border-neutral-100 dark:border-neutral-800 text-center space-y-4 shadow-xl shadow-blue-500/5">
                <h3 className="text-xl font-black tracking-tight">Comparte tu opinión</h3>
                <p className="text-sm text-neutral-500 italic">Inicia sesión con tu cuenta premium para dejar una reseña sobre este producto.</p>
                <Link href="/login" className="inline-block mt-4 text-blue-600 font-bold underline underline-offset-4">
                  Ir a Iniciar Sesión
                </Link>
             </div>
           )}
        </div>
      </section>
    </div>
  );
}
