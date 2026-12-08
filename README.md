# 🏰 Vassgo Pink City — Direct Landlord Rental Marketplace (Jaipur)

A full-stack, enterprise-grade rental marketplace and PropTech management platform engineered specifically for **Jaipur, Rajasthan**. Connects verified property owners directly with genuine tenants with 0% brokerage fees, manual ownership auditing (JVVNL bills / Registry), 2FA SMS security, and automated cloud sync.

---

## 🌟 Key Highlights & Features

- **🏛️ Hyperlocal Pink City Architecture**: Dedicated search engine and filters covering all 22 prime Jaipur localities (Vaishali Nagar, Mansarovar, Jagatpura, Malviya Nagar, Raja Park, C-Scheme, Tonk Road, etc.).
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

### 2. Clone and Install Dependencies
```bash
git clone https://github.com/aayushsrivastava06/vassgo-jaipur.git
cd vassgo-jaipur
npm install
```

### 3. Configure Environment Variables
Create a `.env.local` file in the root directory (refer to `.env.example`):
```env
# Master Super Admin Credentials
ADMIN_EMAIL=admin@vassgo.com
ADMIN_PASSWORD=your_secure_admin_password_here
ADMIN_PIN=your_6_digit_security_pin

# SMS OTP Gateway (2Factor.in)
TWO_FACTOR_API_KEY=your_2factor_api_key
TWO_FACTOR_OTP_TEMPLATE=Vassgo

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

To access the Admin Command Suite in development or production:
- **URL**: `/admin/login`
- **Email**: `admin@vassgo.com`
- **Password**: `VassgoAdmin@2026`
- **Security PIN**: `789012`

---

## 📄 License & Intellectual Property

Copyright © 2026 Vassgo. All rights reserved. Built with ❤️ for Jaipur.
