# 🏰 Eproperty Clinic

A full-stack, enterprise-grade rental marketplace and PropTech management platform engineered specifically for **Jaipur, Rajasthan**. Connects verified property owners directly with genuine tenants with 0% brokerage fees, manual ownership auditing (JVVNL bills / Registry), 2FA SMS security, and automated cloud sync.

---

## 🌟 Key Highlights & Features

- **🔒 0% Brokerage & Direct Owner Connections**: Direct WhatsApp and phone inquiry routing to verified landlords with zero middleman spam.
- **🛡️ 7-Desk Enterprise Admin Command Suite**:
  - **Overview Desk**: Real-time platform KPI metrics and audit summaries.
  - **Moderation Desk**: 1-click property approval, rejection with custom feedback, and featured listing promotion.
  - **Landlord KYC Desk**: Aadhaar and JVVNL electricity bill ownership verification with verified badge issuance.
  - **Property Manager**: Live inventory control and price modifications.
  - **Inquiries & Viewings Desk**: Centralized lead tracking and scheduled visit management.
  - **Trust & Safety Desk**: Flagged scam/spam report resolution.
- **📲 Live Telecom & Cloud Integrations**:
  - **SMS OTP Authentication**: Direct Indian transactional SMS routing via 2Factor.in, Fast2SMS, and Twilio.
  - **Cloud Media Storage**: Cloudinary CDN and Supabase storage for instant high-resolution room photos and PDF documents.
  - **Supabase Cloud PostgreSQL Database**: Permanent cloud persistence with real-time multi-device synchronization.

---

## 🛠️ Technology Stack

- **Framework**: [Next.js 16 (Turbopack App Router)](https://nextjs.org/)
- **Language**: TypeScript (Strict Mode)
- **Styling**: Tailwind CSS, Custom Glassmorphic Heritage Tokens, Lucide Icons
- **Database**: Supabase Cloud PostgreSQL (with local disk fallback cache)
- **Media CDN**: Cloudinary / Supabase Storage
- **Authentication**: Phone Number + Transactional SMS OTP (2Factor.in / Fast2SMS)

---

## 🚀 Quick Start (Local Development)

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (Version 18.x or higher)
- npm or yarn



### 3. Configure Environment Variables
Create a `.env.local` file in the root directory (refer to `.env.example`):
```env




# Cloud Storage (Cloudinary)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Supabase Cloud Database
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 4. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🌐 Production Deployment (Vercel CI/CD)

The platform is optimized for zero-configuration continuous deployment on [Vercel](https://vercel.com/):

1. Import the GitHub repository into your Vercel dashboard.
2. Add your environment variables under **Project Settings → Environment Variables**.
3. Deploy! Every `git push` to the `main` branch automatically builds and deploys updates within 30–60 seconds.

---

## 🧹 Database & Utility Scripts

- **`npm run clean-data`**: Wipes all test listings, dummy accounts, and temporary uploads, resetting both local cache and Supabase Cloud Database to a pristine, production-ready blank state.
- **`npm run build`**: Runs TypeScript compilation and generates an optimized production bundle.

---

## 🔐 Master Security Clearance

---


