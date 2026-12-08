import { headers } from "next/headers";
import BrokerHomePage from "@/components/BrokerHomePage";
import RentalPortalHome from "@/components/RentalPortalHome";
import { isRentalSubdomainHost } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hdrs = await headers();
  const host = hdrs.get("host");

  if (isRentalSubdomainHost(host)) {
    return <RentalPortalHome />;
  }

  return <BrokerHomePage />;
}
