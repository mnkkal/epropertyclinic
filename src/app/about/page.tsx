import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Compass,
  Eye,
  Handshake,
  Home,
  Landmark,
  MapPin,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";

export const metadata: Metadata = {
  title: "About Us – Eproperty Clinic | Your Trusted Partner in Real Estate",
  description:
    "Eproperty Clinic is a real estate consultancy across Mumbai, Pune, and Nagpur helping individuals, families, and investors make confident property decisions.",
  openGraph: {
    title: "About Us – Eproperty Clinic",
    description:
      "Finding the Right Property. Building the Right Future. Learn about Eproperty Clinic, our founder Lochan MeerA, and our leadership team.",
  },
};

const WHAT_WE_DO = [
  {
    title: "Residential Properties",
    description: "Helping you find homes that match your lifestyle and budget.",
    icon: Home,
  },
  {
    title: "Commercial Properties",
    description: "Connecting businesses and investors with the right commercial opportunities.",
    icon: Building2,
  },
  {
    title: "Premium Plots & Land",
    description: "Identifying promising land investment opportunities.",
    icon: MapPin,
  },
  {
    title: "Property Resale",
    description: "Assisting buyers and sellers with smooth and transparent resale transactions.",
    icon: Landmark,
  },
  {
    title: "Real Estate Investment",
    description: "Helping investors explore opportunities with the right market insights.",
    icon: TrendingUp,
  },
];

const WHY_CHOOSE_US = [
  {
    title: "Customer-First Approach",
    description: "Your requirements and satisfaction are our priority.",
  },
  {
    title: "Market Expertise",
    description: "Local market understanding across Mumbai, Pune and Nagpur.",
  },
  {
    title: "Transparent Guidance",
    description: "Honest communication and clarity throughout the process.",
  },
  {
    title: "Curated Opportunities",
    description: "Property options aligned with your needs and investment goals.",
  },
  {
    title: "End-to-End Assistance",
    description: "Support from property discovery to the next steps of your transaction.",
  },
];

const TEAM_MEMBERS = [
  {
    name: "Mr. Ankush Walthare",
    role: "Co-Founder",
  },
  {
    name: "Ms. Nikita Pandharkar",
    role: "Chief Executive Officer (CEO)",
  },
  {
    name: "Mr. Nitin Bhusari",
    role: "Chief Financial Officer (CFO)",
  },
  {
    name: "Ms. Priya Patil",
    role: "Head of Marketing",
  },
  {
    name: "Mr. Shubham Adakane",
    role: "Head of Marketing",
  },
];

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-[#343434]">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-[#343434] via-[#2b3f44] to-[#1f565d] text-white py-16 sm:py-20 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-semibold tracking-wide text-[#9ee3ea] mb-5">
            <Sparkles className="w-3.5 h-3.5" />
            About Us – Eproperty Clinic
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Your Trusted Partner in Real Estate
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-3xl">
            At Eproperty Clinic, we believe that finding the right property is more than just a
            transaction – it&apos;s about finding the right opportunity, making informed decisions
            and building a better future.
          </p>
          <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-3xl">
            We are a real estate consultancy committed to helping individuals, families and
            investors make confident property decisions. With our presence across Mumbai, Pune and
            Nagpur, we bring together market knowledge, personalized guidance and a customer-first
            approach to simplify your real estate journey.
          </p>
          <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-3xl">
            Whether you are looking to buy your dream home, invest in premium plots, explore
            commercial properties or sell your existing property, our team is here to guide you at
            every step.
          </p>
        </div>
      </section>

      {/* What We Do */}
      <section className="max-w-5xl mx-auto px-4 py-14">
        <div className="flex items-center gap-2.5 mb-2">
          <Compass className="w-5 h-5 text-[#51A7B0]" />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#343434]">What We Do</h2>
        </div>
        <p className="text-slate-600 text-sm sm:text-base mb-8">
          Comprehensive real estate consultancy tailored for homebuyers, sellers, and investors.
        </p>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {WHAT_WE_DO.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EAF6F7] text-[#2B6E76] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-[#343434]">{item.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Why Choose Eproperty Clinic */}
      <section className="bg-white border-y border-slate-200/80 py-14 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2.5 mb-2">
            <ShieldCheck className="w-5 h-5 text-[#51A7B0]" />
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#343434]">
              Why Choose Eproperty Clinic?
            </h2>
          </div>
          <p className="text-slate-600 text-sm sm:text-base mb-8">
            Built on transparency, local market insight, and end-to-end support.
          </p>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {WHY_CHOOSE_US.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl p-5 bg-slate-50 border border-slate-200/80 flex items-start gap-3.5"
              >
                <CheckCircle2 className="w-5 h-5 text-[#51A7B0] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-bold text-[#343434] text-base">{item.title}</h3>
                  <p className="mt-1 text-sm text-slate-600 leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Vision & Mission */}
      <section className="max-w-5xl mx-auto px-4 py-14">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-sm">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#2B6E76] mb-3">
              <Eye className="w-4 h-4 text-[#51A7B0]" />
              Our Vision
            </div>
            <p className="text-slate-700 text-base leading-relaxed">
              To become a trusted name in the real estate industry by making property buying,
              selling and investing simpler, smarter and more transparent.
            </p>
          </div>

          <div className="bg-white rounded-3xl p-7 border border-slate-200/80 shadow-sm">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#2B6E76] mb-3">
              <Target className="w-4 h-4 text-[#51A7B0]" />
              Our Mission
            </div>
            <p className="text-slate-700 text-base leading-relaxed">
              To connect people with the right real estate opportunities through professional
              guidance, strong market relationships and a commitment to customer satisfaction.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl bg-[#EAF6F7] border border-[#A8D6DB] px-6 py-4 text-center">
          <p className="text-base sm:text-lg font-bold text-[#2B6E76]">
            Eproperty Clinic – Finding the Right Property. Building the Right Future.
          </p>
        </div>
      </section>

      {/* About the Founder */}
      <section className="bg-white border-y border-slate-200/80 py-14 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="text-xs font-bold uppercase tracking-wider text-[#51A7B0] mb-2">
            About the Founder
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#343434]">Lochan MeerA</h2>
          <p className="text-sm font-semibold text-[#2B6E76] mt-1">
            Founder – Eproperty Clinic
          </p>

          <div className="mt-6 space-y-4 text-slate-700 text-base leading-relaxed max-w-4xl">
            <p>
              Driven by a vision to simplify the real estate journey, Lochan MeerA founded Eproperty
              Clinic with the belief that every property decision deserves the right guidance,
              transparency and expertise.
            </p>
            <p>
              With an entrepreneurial mindset and a deep understanding of the real estate business,
              he aims to create a customer-focused platform that connects people with the right
              property opportunities.
            </p>
            <p>
              Under his leadership, Eproperty Clinic continues to build its presence across Mumbai,
              Pune and Nagpur, catering to the diverse real estate needs of homebuyers, property
              investors and sellers.
            </p>
            <p>
              His vision is to make real estate more accessible, transparent and opportunity-driven
              while building lasting relationships based on trust and professional integrity.
            </p>
            <p className="font-semibold text-[#343434] bg-slate-50 border-l-4 border-[#51A7B0] pl-4 py-3 rounded-r-xl">
              His philosophy: Real estate is not just about buying and selling properties; it&apos;s
              about creating opportunities, building relationships and shaping futures.
            </p>
          </div>
        </div>
      </section>

      {/* Meet Our Team */}
      <section className="max-w-5xl mx-auto px-4 py-14">
        <div className="flex items-center gap-2.5 mb-2">
          <Users className="w-5 h-5 text-[#51A7B0]" />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#343434]">Meet Our Team</h2>
        </div>
        <p className="text-sm font-semibold text-[#2B6E76] mb-3">
          The People Behind Eproperty Clinic
        </p>
        <p className="text-slate-600 text-sm sm:text-base max-w-3xl mb-8 leading-relaxed">
          Behind every successful property journey is a team committed to making things happen. At
          Eproperty Clinic, our team brings together leadership, financial expertise, marketing
          strategy and operational excellence to deliver a seamless real estate experience.
        </p>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {TEAM_MEMBERS.map((member, idx) => (
            <div
              key={member.name}
              className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm flex items-start gap-4"
            >
              <div className="w-10 h-10 rounded-full bg-[#EAF6F7] text-[#2B6E76] font-extrabold text-sm flex items-center justify-center shrink-0">
                {idx + 1}
              </div>
              <div>
                <h3 className="font-bold text-[#343434] text-base">{member.name}</h3>
                <p className="text-sm text-[#2B6E76] font-medium mt-0.5">{member.role}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-3xl bg-gradient-to-r from-[#343434] to-[#1f565d] text-white p-8 text-center">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-white/10 mb-3">
            <Handshake className="w-6 h-6 text-[#9ee3ea]" />
          </div>
          <p className="text-lg sm:text-xl font-bold">
            Together, We Build Trust. Together, We Create Opportunities.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/search"
              className="px-5 py-2.5 rounded-xl bg-[#51A7B0] hover:bg-[#42929b] text-white font-semibold text-sm transition-colors"
            >
              Explore Properties
            </Link>
            <Link
              href="/signup"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm border border-white/20 transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
