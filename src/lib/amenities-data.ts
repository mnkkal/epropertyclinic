/**
 * 55 emoji amenities grouped into 7 groups for Flow 05 — Details
 * Strictly aligned with Property Clinic-05-Details-Developer.pdf
 */

export interface AmenityItem {
  label: string;
  emoji: string;
  value: string; // Stored/displayed label
}

export interface AmenityCategory {
  category: string;
  emoji: string;
  items: string[];
  chips: AmenityItem[];
}

export const AMENITY_CATEGORIES: AmenityCategory[] = [
  {
    category: "Furniture",
    emoji: "🪑",
    items: [
      "Bed",
      "Wardrobe",
      "Sofa",
      "Dining table",
      "Study table",
      "Chairs",
      "Dressing table",
      "Shoe rack",
      "Curtains",
    ],
    chips: [
      { label: "Bed", emoji: "🛏️", value: "Bed" },
      { label: "Wardrobe", emoji: "🧥", value: "Wardrobe" },
      { label: "Sofa", emoji: "🛋️", value: "Sofa" },
      { label: "Dining table", emoji: "🍽️", value: "Dining table" },
      { label: "Study table", emoji: "📚", value: "Study table" },
      { label: "Chairs", emoji: "🪑", value: "Chairs" },
      { label: "Dressing table", emoji: "🪞", value: "Dressing table" },
      { label: "Shoe rack", emoji: "👟", value: "Shoe rack" },
      { label: "Curtains", emoji: "🪟", value: "Curtains" },
    ],
  },
  {
    category: "Appliances",
    emoji: "🔌",
    items: [
      "AC",
      "Cooler",
      "Fans",
      "Lights",
      "Geyser",
      "Fridge",
      "Washing machine",
      "TV",
      "Microwave",
      "RO water purifier",
      "Inverter",
    ],
    chips: [
      { label: "AC", emoji: "❄️", value: "AC" },
      { label: "Cooler", emoji: "🌬️", value: "Cooler" },
      { label: "Fans", emoji: "🪭", value: "Fans" },
      { label: "Lights", emoji: "💡", value: "Lights" },
      { label: "Geyser", emoji: "🚿", value: "Geyser" },
      { label: "Fridge", emoji: "🧊", value: "Fridge" },
      { label: "Washing machine", emoji: "🧺", value: "Washing machine" },
      { label: "TV", emoji: "📺", value: "TV" },
      { label: "Microwave", emoji: "♨️", value: "Microwave" },
      { label: "RO water purifier", emoji: "💧", value: "RO water purifier" },
      { label: "Inverter", emoji: "🔋", value: "Inverter" },
    ],
  },
  {
    category: "Kitchen",
    emoji: "🍳",
    items: ["Modular kitchen", "Chimney", "Gas stove"],
    chips: [
      { label: "Modular kitchen", emoji: "🍳", value: "Modular kitchen" },
      { label: "Chimney", emoji: "💨", value: "Chimney" },
      { label: "Gas stove", emoji: "🔥", value: "Gas stove" },
    ],
  },
  {
    category: "Bathroom",
    emoji: "🛁",
    items: ["Attached bathroom", "Western toilet", "Indian toilet"],
    chips: [
      { label: "Attached bathroom", emoji: "🛁", value: "Attached bathroom" },
      { label: "Western toilet", emoji: "🚽", value: "Western toilet" },
      { label: "Indian toilet", emoji: "🚾", value: "Indian toilet" },
    ],
  },
  {
    category: "Utilities",
    emoji: "⚡",
    items: [
      "Wifi",
      "DTH / Cable TV",
      "Power backup",
      "24x7 water",
      "Water tank",
      "Gas pipeline",
      "Borewell",
      "Solar water heater",
      "Rainwater harvesting",
    ],
    chips: [
      { label: "Wifi", emoji: "📶", value: "Wifi" },
      { label: "DTH / Cable TV", emoji: "📡", value: "DTH / Cable TV" },
      { label: "Power backup", emoji: "⚡", value: "Power backup" },
      { label: "24x7 water", emoji: "🚰", value: "24x7 water" },
      { label: "Water tank", emoji: "🛢️", value: "Water tank" },
      { label: "Gas pipeline", emoji: "🔧", value: "Gas pipeline" },
      { label: "Borewell", emoji: "⛲", value: "Borewell" },
      { label: "Solar water heater", emoji: "🌞", value: "Solar water heater" },
      { label: "Rainwater harvesting", emoji: "🌧️", value: "Rainwater harvesting" },
    ],
  },
  {
    category: "Building & society",
    emoji: "🏢",
    items: [
      "Lift",
      "Security guard",
      "CCTV",
      "Gated society",
      "Intercom",
      "Fire safety",
      "Visitor parking",
      "Terrace access",
      "Park",
      "Gym",
      "Pool",
      "Clubhouse",
      "Pets OK",
      "Maintenance staff",
      "Kids play area",
      "Garden / lawn",
    ],
    chips: [
      { label: "Lift", emoji: "🛗", value: "Lift" },
      { label: "Security guard", emoji: "💂", value: "Security guard" },
      { label: "CCTV", emoji: "📹", value: "CCTV" },
      { label: "Gated society", emoji: "🚧", value: "Gated society" },
      { label: "Intercom", emoji: "☎️", value: "Intercom" },
      { label: "Fire safety", emoji: "🧯", value: "Fire safety" },
      { label: "Visitor parking", emoji: "🅿️", value: "Visitor parking" },
      { label: "Terrace access", emoji: "☀️", value: "Terrace access" },
      { label: "Park", emoji: "🌳", value: "Park" },
      { label: "Gym", emoji: "🏋️", value: "Gym" },
      { label: "Pool", emoji: "🏊", value: "Pool" },
      { label: "Clubhouse", emoji: "🏛️", value: "Clubhouse" },
      { label: "Pets OK", emoji: "🐾", value: "Pets OK" },
      { label: "Maintenance staff", emoji: "🧑‍🔧", value: "Maintenance staff" },
      { label: "Kids play area", emoji: "🛝", value: "Kids play area" },
      { label: "Garden / lawn", emoji: "🌿", value: "Garden / lawn" },
    ],
  },
  {
    category: "Extra rooms",
    emoji: "🪔",
    items: ["Pooja room", "Store room", "Study room", "Servant room"],
    chips: [
      { label: "Pooja room", emoji: "🪔", value: "Pooja room" },
      { label: "Store room", emoji: "📦", value: "Store room" },
      { label: "Study room", emoji: "📖", value: "Study room" },
      { label: "Servant room", emoji: "🧹", value: "Servant room" },
    ],
  },
];

export const ALL_AMENITIES: string[] = AMENITY_CATEGORIES.flatMap((c) => c.items);

export const AMENITY_EMOJI_MAP: Record<string, string> = Object.fromEntries(
  AMENITY_CATEGORIES.flatMap((c) => c.chips.map((ch) => [ch.label, ch.emoji]))
);
