import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import RelatedPropertyVideos from "@/components/RelatedPropertyVideos";
import {
  MapPin,
  CheckCircle2,
  MessageCircle,
  Phone,
  ArrowLeft,
  ShieldCheck,
  Building2,
  Video,
  HelpCircle,
} from "lucide-react";
import {
  getSaleSchemeBySlugOrId,
  type SaleSchemeFaq,
} from "@/lib/sale-schemes-store";
import {
  SITE_NAME,
  SITE_URL,
  BUSINESS_ADDRESS,
  BUSINESS_MAPS_URL,
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_E164,
  absoluteUrl,
  buildWhatsAppUrl,
} from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const scheme = await getSaleSchemeBySlugOrId(slug);

  if (!scheme) {
    return {
      title: "Nagpur Property & Flat Scheme | Property Clinic",
      description: "Explore verified properties, flats & residential schemes in Nagpur.",
    };
  }

  const title =
    scheme.seoTitle ||
    `${scheme.title} in ${scheme.locality} — ${scheme.priceLabel} | Property Clinic`;
  const description =
    scheme.seoDescription ||
    `${scheme.title} (${scheme.config}) in ${scheme.locality}. ${scheme.status}. Starting at ${scheme.priceLabel}. Contact Property Clinic Nagpur (${BUSINESS_PHONE_DISPLAY}) on WhatsApp.`;
  const canonicalUrl = absoluteUrl(`/schemes/${scheme.slug}`);
  const primaryImage = scheme.images[0] || scheme.image;

  return {
    title,
    description,
    keywords: [
      scheme.title,
      `${scheme.title} Nagpur`,
      `${scheme.category} in ${scheme.locality}`,
      `Property for sale in ${scheme.locality}`,
      "Property Clinic Nagpur",
      scheme.config,
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: `${SITE_NAME} Nagpur`,
      locale: "en_IN",
      type: "article",
      images: primaryImage
        ? [{ url: primaryImage, width: 1200, height: 630, alt: scheme.title }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: primaryImage ? [primaryImage] : undefined,
    },
  };
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "").trim();
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (u.hostname.includes("youtube.com")) {
      const id = u.searchParams.get("v");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

export default async function SaleSchemeLandingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const scheme = await getSaleSchemeBySlugOrId(slug);
  if (!scheme) {
    notFound();
  }

  const faqs: SaleSchemeFaq[] =
    scheme.aeoFaqs && scheme.aeoFaqs.length > 0
      ? scheme.aeoFaqs
      : [
          {
            q: `What is the starting price and configuration of ${scheme.title}?`,
            a: `${scheme.title} offers ${scheme.config} starting at ${scheme.priceLabel} (${scheme.status}) in ${scheme.locality}.`,
          },
          {
            q: `Where is ${scheme.title} located in Nagpur?`,
            a: scheme.address
              ? `${scheme.title} is located at ${scheme.address}.`
              : `${scheme.title} is located in ${scheme.locality}.`,
          },
          {
            q: `How do I enquire or book a site visit for ${scheme.title}?`,
            a: `You can message Property Clinic Nagpur directly on WhatsApp (${BUSINESS_PHONE_DISPLAY}) or visit our office at ${BUSINESS_ADDRESS}.`,
          },
        ];

  const pageUrl = absoluteUrl(`/schemes/${scheme.slug}`);
  const waHref = buildWhatsAppUrl(
    `Hello Property Clinic Nagpur, I am interested in "${scheme.title}" (${scheme.locality} — ${scheme.config}, ${scheme.priceLabel}). Please share brochure, floor plan & site visit details.`
  );
  const ytEmbed = scheme.videoUrl ? getYouTubeEmbedUrl(scheme.videoUrl) : null;

  // Combined SEO + AEO + GEO Structured Data (JSON-LD)
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "RealEstateListing",
        "@id": `${pageUrl}#listing`,
        name: scheme.title,
        url: pageUrl,
        description:
          scheme.seoDescription ||
          scheme.description ||
          `${scheme.title} (${scheme.config}) in ${scheme.locality} — ${scheme.priceLabel}.`,
        image: scheme.images.length > 0 ? scheme.images : [scheme.image],
        category: scheme.category,
        address: {
          "@type": "PostalAddress",
          streetAddress: scheme.address || scheme.locality,
          addressLocality: "Nagpur",
          addressRegion: "Maharashtra",
          postalCode: "440022",
          addressCountry: "IN",
        },
        offers: {
          "@type": "Offer",
          priceCurrency: "INR",
          description: scheme.priceLabel,
          availability: "https://schema.org/InStock",
          seller: {
            "@type": "RealEstateAgent",
            name: SITE_NAME,
            telephone: BUSINESS_PHONE_E164,
            url: SITE_URL,
          },
        },
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          {
            "@type": "ListItem",
            position: 2,
            name: "Nagpur Property & Flat Schemes",
            item: `${SITE_URL}/#schemes`,
          },
          { "@type": "ListItem", position: 3, name: scheme.title, item: pageUrl },
        ],
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#F5FAFB] text-[#262A2B] pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb Bar */}
      <div className="bg-white border-b border-[#CCE2E5]">
        <div className="max-w-content mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-[#616D6E] font-semibold truncate">
            <Link href="/" className="hover:text-[#51A7B0] transition">
              Home
            </Link>
            <span>/</span>
            <Link href="/#schemes" className="hover:text-[#51A7B0] transition">
              Nagpur Schemes
            </Link>
            <span>/</span>
            <span className="text-[#262A2B] font-extrabold truncate">{scheme.title}</span>
          </div>
          <Link
            href="/#schemes"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#2B6E76] hover:text-[#51A7B0] flex-shrink-0"
          >
            <ArrowLeft size={14} /> All Schemes
          </Link>
        </div>
      </div>

      <div className="max-w-content mx-auto px-4 sm:px-6 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Main Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Header */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-[#343434] text-white text-[11px] font-black uppercase tracking-wider">
                {scheme.category}
              </span>
              <span className="px-3 py-1 rounded-full bg-[#51A7B0] text-white text-[11px] font-black uppercase tracking-wider">
                {scheme.status}
              </span>
              {scheme.reraId && (
                <span className="px-3 py-1 rounded-full bg-[#EAF6F7] text-[#2B6E76] border border-[#B8DCE0] text-[11px] font-extrabold">
                  {scheme.reraId}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-[#262A2B] leading-tight">
              {scheme.title}
            </h1>

            <p className="text-sm font-bold text-[#51A7B0] flex items-center gap-1.5">
              <MapPin size={15} />
              <span>{scheme.address || scheme.locality}</span>
            </p>
          </div>

          {/* Photo Gallery */}
          <div className="space-y-3">
            <div className="rounded-3xl overflow-hidden border-2 border-[#CCE2E5] bg-white shadow-sm">
              <img
                src={scheme.images[0] || scheme.image}
                alt={`${scheme.title} in ${scheme.locality}`}
                className="w-full h-72 sm:h-[420px] object-cover"
              />
            </div>

            {scheme.images.length > 1 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {scheme.images.slice(1).map((imgUrl, idx) => (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className="rounded-2xl overflow-hidden border border-[#CCE2E5] bg-white h-24 sm:h-28"
                  >
                    <img
                      src={imgUrl}
                      alt={`${scheme.title} view ${idx + 2}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Property Video Section (if uploaded or YouTube linked) */}
          {scheme.videoUrl && (
            <div className="card-heritage p-5 space-y-3">
              <h2 className="text-base font-black text-[#262A2B] flex items-center gap-2">
                <Video size={18} className="text-[#51A7B0]" />
                Property Walkthrough Video
              </h2>
              {ytEmbed ? (
                <div className="aspect-video rounded-2xl overflow-hidden border border-[#CCE2E5]">
                  <iframe
                    src={ytEmbed}
                    title={`${scheme.title} Video`}
                    className="w-full h-full"
                    allowFullScreen
                  />
                </div>
              ) : (
                <video
                  src={scheme.videoUrl}
                  controls
                  preload="metadata"
                  className="w-full rounded-2xl border border-[#CCE2E5] max-h-96 bg-black"
                />
              )}
            </div>
          )}

          <Suspense fallback={null}>
            <RelatedPropertyVideos
              category={scheme.category}
              locality={scheme.locality}
              walkthroughId={ytEmbed?.split("/").pop()}
            />
          </Suspense>

          {/* Overview & Highlights */}
          <div className="card-heritage p-6 space-y-4">
            <h2 className="text-lg font-black text-[#262A2B] flex items-center gap-2">
              <Building2 size={18} className="text-[#51A7B0]" />
              Property Overview
            </h2>
            <p className="text-sm text-[#485051] leading-relaxed">
              {scheme.description ||
                `${scheme.title} offers ${scheme.config} in ${scheme.locality}. Contact Property Clinic Nagpur for verified layout plans, RERA/NMRDA documentation, bank loan options, and site visit scheduling.`}
            </p>

            {scheme.highlights.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {scheme.highlights.map((h) => (
                  <span
                    key={h}
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-[#EFF7F8] text-[#2B6E76] border border-[#CCE2E5]"
                  >
                    <CheckCircle2 size={13} className="text-[#51A7B0]" />
                    {h}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* AEO + GEO Key Facts Summary Table */}
          <div className="card-heritage p-6 space-y-4">
            <h2 className="text-lg font-black text-[#262A2B] flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#51A7B0]" />
              Quick Facts &amp; Nagpur Location Summary
            </h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="p-3 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5]">
                <dt className="text-[11px] font-bold uppercase text-[#616D6E]">Project / Property</dt>
                <dd className="font-extrabold text-[#262A2B] mt-0.5">{scheme.title}</dd>
              </div>
              <div className="p-3 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5]">
                <dt className="text-[11px] font-bold uppercase text-[#616D6E]">Locality (Nagpur)</dt>
                <dd className="font-extrabold text-[#262A2B] mt-0.5">{scheme.locality}</dd>
              </div>
              <div className="p-3 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5]">
                <dt className="text-[11px] font-bold uppercase text-[#616D6E]">Configuration &amp; Area</dt>
                <dd className="font-extrabold text-[#262A2B] mt-0.5">{scheme.config}</dd>
              </div>
              <div className="p-3 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5]">
                <dt className="text-[11px] font-bold uppercase text-[#616D6E]">Starting Price</dt>
                <dd className="font-extrabold text-[#2B6E76] mt-0.5">{scheme.priceLabel}</dd>
              </div>
              <div className="p-3 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5]">
                <dt className="text-[11px] font-bold uppercase text-[#616D6E]">Status</dt>
                <dd className="font-extrabold text-[#262A2B] mt-0.5">{scheme.status}</dd>
              </div>
              <div className="p-3 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5]">
                <dt className="text-[11px] font-bold uppercase text-[#616D6E]">Approval / RERA</dt>
                <dd className="font-extrabold text-[#262A2B] mt-0.5">
                  {scheme.reraId || "Verified Documentation"}
                </dd>
              </div>
            </dl>

            {scheme.geoHighlights && (
              <div className="p-4 rounded-2xl bg-[#EAF6F7] border border-[#B8DCE0] text-xs sm:text-sm text-[#2B6E76] leading-relaxed font-medium">
                <strong>Nagpur Neighborhood &amp; Connectivity:</strong> {scheme.geoHighlights}
              </div>
            )}
          </div>

          {/* AEO Frequently Asked Questions */}
          <div className="card-heritage p-6 space-y-4">
            <h2 className="text-lg font-black text-[#262A2B] flex items-center gap-2">
              <HelpCircle size={18} className="text-[#51A7B0]" />
              Frequently Asked Questions
            </h2>
            <div className="space-y-3">
              {faqs.map((item) => (
                <div
                  key={item.q}
                  className="p-4 rounded-2xl bg-[#F5FAFB] border border-[#CCE2E5] space-y-1.5"
                >
                  <h3 className="font-extrabold text-sm text-[#262A2B]">{item.q}</h3>
                  <p className="text-xs sm:text-sm text-[#485051] leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Sidebar CTA */}
        <aside className="lg:col-span-4">
          <div className="card-heritage p-6 space-y-5 sticky top-24 border-2 border-[#CCE2E5]">
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-[#51A7B0]">
                Starting Price
              </p>
              <p className="text-2xl font-black text-[#262A2B] mt-0.5">{scheme.priceLabel}</p>
              <p className="text-xs font-bold text-[#485051] mt-1">{scheme.config}</p>
            </div>

            <div className="space-y-2.5">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-terracotta w-full py-3.5 text-sm font-black rounded-2xl shadow-md"
              >
                <MessageCircle size={18} />
                <span>Enquire on WhatsApp</span>
              </a>

              <a
                href={`tel:${BUSINESS_PHONE_E164}`}
                className="btn-royal-green w-full py-3.5 text-sm font-black rounded-2xl"
              >
                <Phone size={17} className="text-[#7AC6CE]" />
                <span>Call {BUSINESS_PHONE_DISPLAY}</span>
              </a>
            </div>

            <div className="pt-3 border-t border-[#E2EFF1] text-xs text-[#485051] space-y-1.5">
              <p className="font-black text-[#262A2B]">{SITE_NAME} Nagpur</p>
              <a href={BUSINESS_MAPS_URL} target="_blank" rel="noopener noreferrer" className="leading-relaxed hover:underline">{BUSINESS_ADDRESS}</a>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
