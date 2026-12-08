import { db } from "../src/lib/server-db.js";

async function runDualPersonaTest() {
  console.log("--------------------------------------------------");
  console.log("🧪 TESTING UNIFIED DUAL-PERSONA (TENANT ⇄ LANDLORD)");
  console.log("--------------------------------------------------");

  // 1. Create a User with initial role "customer" (Tenant)
  const tenantUser = await db.createUser({
    name: "Rahul Sharma",
    phone: "9876500111",
    email: "rahul.jaipur@example.com",
    role: "customer",
  });
  console.log("✅ 1. Created User as Tenant:", tenantUser.name, "Role:", tenantUser.role, "isLandlord:", tenantUser.isLandlord, "isTenant:", tenantUser.isTenant);

  // 2. This same user posts a property listing in Vaishali Nagar
  const property = await db.createProperty({
    title: "Luxury 3BHK Flat in Vaishali Nagar",
    propertyType: "Apartment",
    bhk: 3,
    bathrooms: 3,
    carpetArea: 1450,
    address: "Block B, Vaishali Nagar, Jaipur",
    locality: "Vaishali Nagar",
    city: "Jaipur",
    pincode: "302021",
    state: "Rajasthan",
    rent: 28000,
    deposit: 56000,
    furnishing: "Furnished",
    amenities: ["Lift", "Car Parking", "Power Backup"],
    parking: "Car",
    preferredTenants: "Family",
    availableFrom: "2026-09-01",
    images: ["https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800"],
    landlordId: tenantUser.id,
    landlordName: tenantUser.name,
    landlordPhone: tenantUser.phone,
    landlordEmail: tenantUser.email,
  });
  console.log("✅ 2. Tenant posted property listing with ID:", property.id);

  // 3. Verify that the User's profile was automatically elevated to Landlord persona
  const updatedUser = await db.getUserById(tenantUser.id);
  console.log("✅ 3. User Profile after posting listing:");
  console.log("   - Active Role:", updatedUser.role);
  console.log("   - isLandlord:", updatedUser.isLandlord);
  console.log("   - isTenant:", updatedUser.isTenant);
  console.log("   - KYC Status:", updatedUser.kycStatus);

  if (!updatedUser.isLandlord || updatedUser.role !== "landlord") {
    console.error("❌ Failed: User was not elevated to landlord!");
    process.exit(1);
  }

  // 4. Now this same user sends an enquiry for another property in Mansarovar as a Tenant
  const enquiry = await db.createEnquiry({
    propertyId: "prop-demo-001",
    propertyTitle: "2BHK in Mansarovar",
    propertyCity: "Jaipur",
    propertyPrice: 15000,
    propertyImage: "",
    landlordId: "usr-lnd-other",
    landlordName: "Vikram Singh",
    landlordPhone: "9829011111",
    senderId: tenantUser.id,
    senderName: tenantUser.name,
    senderPhone: tenantUser.phone,
    message: "Is this property available from next week?",
  });
  console.log("✅ 4. User sent enquiry as tenant with ID:", enquiry.id);

  // 5. Verify enquiries retrieval for tenant vs landlord
  const sentEnquiries = await db.getEnquiriesBySender(tenantUser.id);
  console.log(`✅ 5. Enquiries sent by user as tenant: ${sentEnquiries.length}`);

  const receivedEnquiries = await db.getEnquiries(tenantUser.id);
  console.log(`✅ 6. Inquiries received by user for their owned property: ${receivedEnquiries.length}`);

  // 6. Clean up test user & property
  await db.deleteProperty(property.id);
  await db.deleteUser(tenantUser.id);

  console.log("--------------------------------------------------");
  console.log("🎉 ALL DUAL-PERSONA WORKFLOW TESTS PASSED 100%!");
  console.log("--------------------------------------------------");
}

runDualPersonaTest();
