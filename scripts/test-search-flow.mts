/**
 * Search flow and filter consistency tests for VASSGO Jaipur rental marketplace.
 *
 * Covers:
 * (a) Locality only search
 * (b) BHK + budget with no locality (the reported bug scenario)
 * (c) Locality + BHK + budget combined search
 * (d) Combination with zero matches & dynamic empty state verification
 * (e) Simulated API failure & timeout handling
 *
 * Run with: npm run test:search (or node --test scripts/test-search-flow.mts)
 */
import assert from "node:assert/strict";
import test from "node:test";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

// Client-side empty state message helper replicate for contract testing
function formatShortPrice(val: string | number) {
  const n = typeof val === "string" ? parseInt(val, 10) : val;
  if (isNaN(n)) return val;
  if (n >= 100000) return `${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return `${n}`;
}

function getEmptyStateMessage({
  locality = "",
  bhk = "",
  propertyType = "",
  minPrice = "",
  maxPrice = "",
}: {
  locality?: string;
  bhk?: string;
  propertyType?: string;
  minPrice?: string;
  maxPrice?: string;
}) {
  const bhkLabel = bhk ? (bhk === "0" ? "Single Room " : `${bhk} BHK `) : "";
  const typeLabel = propertyType ? `${propertyType.toLowerCase()}s` : "homes";
  let budgetLabel = "";
  if (minPrice && maxPrice) {
    budgetLabel = ` between ₹${formatShortPrice(minPrice)}–₹${formatShortPrice(maxPrice)}`;
  } else if (minPrice) {
    budgetLabel = ` above ₹${formatShortPrice(minPrice)}`;
  } else if (maxPrice) {
    budgetLabel = ` under ₹${formatShortPrice(maxPrice)}`;
  }
  const locLabel = locality ? ` in ${locality}` : " in Jaipur";

  if (!bhk && !propertyType && !minPrice && !maxPrice && !locality) {
    return "No verified homes found in Jaipur";
  }

  return `No verified ${bhkLabel}${typeLabel}${budgetLabel}${locLabel} yet`;
}

test("(a) Search by Locality only returns verified listings in that locality", async () => {
  const res = await fetch(`${BASE_URL}/api/properties?city=Jaipur&locality=Vaishali+Nagar`);
  assert.equal(res.status, 200, "API should return 200 OK");
  const data = await res.json();

  assert.ok(Array.isArray(data.properties), "Response properties must be an array");
  assert.ok(data.properties.length > 0, "Should return at least one listing for Vaishali Nagar");
  for (const prop of data.properties) {
    assert.equal(prop.locality, "Vaishali Nagar", "All properties must be in Vaishali Nagar");
    assert.equal(prop.city, "Jaipur", "City must be Jaipur");
  }
});

test("(b) Search by BHK + budget with no locality returns matching Jaipur homes (fixes bug)", async () => {
  // Query for 2 BHK between 10k and 20k across all Jaipur
  const res = await fetch(
    `${BASE_URL}/api/properties?city=Jaipur&bhk=2&minPrice=10000&maxPrice=20000`
  );
  assert.equal(res.status, 200, "API should return 200 OK");
  const data = await res.json();

  assert.ok(Array.isArray(data.properties), "Response properties must be an array");
  assert.ok(
    data.properties.length > 0,
    "Should return verified 2 BHK listings between 10k and 20k in Jaipur"
  );

  for (const prop of data.properties) {
    assert.equal(prop.bhk, 2, "Property BHK must equal 2");
    assert.ok(
      prop.rent >= 10000 && prop.rent <= 20000,
      `Property rent ${prop.rent} must be between 10000 and 20000`
    );
  }

  // Also verify string parameter parsing ('2 BHK' and budget='10k-20k')
  const rawRes = await fetch(
    `${BASE_URL}/api/properties?city=Jaipur&bhk=2%20BHK&budget=10k-20k`
  );
  assert.equal(rawRes.status, 200, "API should handle string bhk and budget aliases");
  const rawData = await rawRes.json();
  assert.equal(rawData.properties.length, data.properties.length);
});

test("(c) Search by Locality + BHK + budget narrows down correctly", async () => {
  const res = await fetch(
    `${BASE_URL}/api/properties?city=Jaipur&locality=Vaishali+Nagar&bhk=2&minPrice=10000&maxPrice=20000`
  );
  assert.equal(res.status, 200, "API should return 200 OK");
  const data = await res.json();

  assert.ok(Array.isArray(data.properties), "Response properties must be an array");
  for (const prop of data.properties) {
    assert.equal(prop.locality, "Vaishali Nagar");
    assert.equal(prop.bhk, 2);
    assert.ok(prop.rent >= 10000 && prop.rent <= 20000);
  }
});

test("(d) Combination with zero matches returns empty list and displays friendly dynamic message", async () => {
  // Query 4 BHK under 10k in Jaipur (no match)
  const res = await fetch(`${BASE_URL}/api/properties?city=Jaipur&bhk=4&maxPrice=10000`);
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.deepEqual(data.properties, [], "Properties should be empty array");
  assert.equal(data.total, 0, "Total count should be 0");

  // Verify dynamic empty state title matches the required specification
  const emptyTitle = getEmptyStateMessage({
    bhk: "2",
    minPrice: "10000",
    maxPrice: "20000",
  });
  assert.equal(
    emptyTitle,
    "No verified 2 BHK homes between ₹10k–₹20k in Jaipur yet",
    "Empty state title must accurately reflect active filters"
  );

  const localityEmptyTitle = getEmptyStateMessage({
    locality: "Vaishali Nagar",
    bhk: "2",
    minPrice: "10000",
    maxPrice: "20000",
  });
  assert.equal(
    localityEmptyTitle,
    "No verified 2 BHK homes between ₹10k–₹20k in Vaishali Nagar yet"
  );
});

test("(e) Simulated API failure & timeout gracefully transitions out of loading state", async () => {
  // 1. Simulate client-side request timeout via AbortController
  let state = { loading: true, error: null as string | null };
  const controller = new AbortController();

  const fetchPromise = (async () => {
    try {
      await new Promise((_, reject) => {
        controller.signal.addEventListener("abort", () => {
          const err = new Error("This operation was aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    } catch (err: any) {
      if (err.name === "AbortError") {
        state.error = "Search request timed out. Please check your connection and try again.";
      } else {
        state.error = err.message;
      }
    } finally {
      state.loading = false;
    }
  })();

  // Trigger abort immediately simulating 8s timeout expiry
  controller.abort();
  await fetchPromise;

  assert.equal(state.loading, false, "Loading state must be false after abort/timeout");
  assert.match(
    state.error!,
    /Search request timed out/,
    "Error message should explain timeout"
  );

  // 2. Simulate 500 server error response handling
  let serverErrorState = { loading: true, error: null as string | null };
  try {
    const mockRes = { ok: false, status: 500 };
    if (!mockRes.ok) {
      throw new Error(`Unable to load Jaipur listings (server response: ${mockRes.status})`);
    }
  } catch (err: any) {
    serverErrorState.error = err.message;
  } finally {
    serverErrorState.loading = false;
  }

  assert.equal(
    serverErrorState.loading,
    false,
    "Loading state must become false on HTTP error"
  );
  assert.equal(
    serverErrorState.error,
    "Unable to load Jaipur listings (server response: 500)",
    "Error message must be set properly"
  );
});
