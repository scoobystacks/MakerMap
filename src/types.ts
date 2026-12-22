/** Access model for a space. Drives pin color and the primary filter. */
export type AccessType = 'free' | 'paid' | 'restricted';

export type VenueType =
  | 'makerspace'
  | 'library'
  | 'university'
  | 'corporate'
  | 'studio'
  | 'community';

export const EQUIPMENT_CATEGORIES = [
  '3d-printing',
  'laser-cutting',
  'vinyl-cutting',
  'large-format-printing',
  'prototyping',
  'woodworking',
  'cnc-wood',
  'metalworking',
  'cnc-metal',
  'welding',
  'casting',
  'textiles',
  'sewing',
  'embroidery',
  'electronics',
  'robotics',
  'computers',
  'photography',
  'av-media',
  'ceramics',
  'printmaking',
  'jewelry',
  'glass',
  'bikes',
] as const;

export type EquipmentCategory = (typeof EQUIPMENT_CATEGORIES)[number];

/** Broad shop areas. Each gets its own tag color so cards scan quickly. */
export type EquipmentFamily = 'digital' | 'wood' | 'metal' | 'fiber' | 'electronics' | 'media' | 'craft' | 'other';

export const EQUIPMENT_FAMILY: Record<EquipmentCategory, EquipmentFamily> = {
  '3d-printing': 'digital',
  'laser-cutting': 'digital',
  'vinyl-cutting': 'digital',
  'large-format-printing': 'digital',
  prototyping: 'digital',
  woodworking: 'wood',
  'cnc-wood': 'wood',
  metalworking: 'metal',
  'cnc-metal': 'metal',
  welding: 'metal',
  casting: 'metal',
  textiles: 'fiber',
  sewing: 'fiber',
  embroidery: 'fiber',
  electronics: 'electronics',
  robotics: 'electronics',
  computers: 'electronics',
  photography: 'media',
  'av-media': 'media',
  ceramics: 'craft',
  printmaking: 'craft',
  jewelry: 'craft',
  glass: 'craft',
  bikes: 'other',
};

export const FAMILY_LABELS: Record<EquipmentFamily, string> = {
  digital: 'Digital fabrication',
  wood: 'Wood shop',
  metal: 'Metal shop',
  fiber: 'Fiber & textiles',
  electronics: 'Electronics',
  media: 'Media',
  craft: 'Craft studios',
  other: 'Other',
};

export const FAMILY_ORDER: EquipmentFamily[] = ['digital', 'wood', 'metal', 'fiber', 'electronics', 'media', 'craft', 'other'];

export const EQUIPMENT_LABELS: Record<EquipmentCategory, string> = {
  '3d-printing': '3D printing',
  'laser-cutting': 'Laser cutting',
  'vinyl-cutting': 'Vinyl cutting',
  'large-format-printing': 'Large-format printing',
  prototyping: 'Prototyping',
  woodworking: 'Woodworking',
  'cnc-wood': 'CNC wood',
  metalworking: 'Metalworking',
  'cnc-metal': 'CNC metal',
  welding: 'Welding',
  casting: 'Casting',
  textiles: 'Textiles',
  sewing: 'Sewing',
  embroidery: 'Embroidery',
  electronics: 'Electronics',
  robotics: 'Robotics',
  computers: 'Computers',
  photography: 'Photography',
  'av-media': 'Audio / video',
  ceramics: 'Ceramics',
  printmaking: 'Printmaking',
  jewelry: 'Jewelry',
  glass: 'Glass',
  bikes: 'Bike repair',
};

/** Longer wording for tooltips and the filter panel. */
export const EQUIPMENT_HINTS: Partial<Record<EquipmentCategory, string>> = {
  'cnc-wood': 'CNC routers, CNC wood lathes, and other computer-controlled wood tools',
  'cnc-metal': 'CNC mills, CNC metal lathes, plasma cutters, and other computer-controlled metal tools',
  woodworking: 'Manual wood shop: table saw, bandsaw, jointer, planer, hand tools',
  metalworking: 'Manual metal shop: mills, lathes, grinders, sheet-metal tools',
  prototyping: 'General bench space and hand tools for building things',
};

export type Weekday = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
export const WEEKDAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  sun: 'Sun', mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat',
};

/**
 * Structured weekly hours. Times are "HH:MM" in the space's own time zone.
 * An end time may run past midnight as "25:30" (1:30am the next day).
 * A day with no entry is closed.
 */
export interface OpenHours {
  timezone: string;
  weekly: Partial<Record<Weekday, Array<[string, string]>>>;
  /** What these hours cover, e.g. "Front desk hours; members have 24/7 access." */
  note: string | null;
}

export interface Space {
  id: string;
  name: string;
  access: AccessType;
  accessSummary: string;
  accessUrl: string | null;
  affiliation: string | null;
  eligibility: string | null;
  venueType: VenueType;
  address: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  website: string;
  googleMapsUrl: string | null;
  founded: number | null;
  foundedNote: string | null;
  /** Hours as people read them on the site. Shown verbatim. */
  hours: string | null;
  hoursUrl: string | null;
  /** Machine-readable hours used by the "open now" filter. null when hours vary or are unknown. */
  openHours: OpenHours | null;
  equipmentCategories: EquipmentCategory[];
  /**
   * Specific machines, grouped by category. A category tag with no entry here means the
   * shop has that area but we don't know the exact models. "other" holds gear that fits
   * no category.
   */
  equipment: Partial<Record<EquipmentCategory | 'other', string[]>>;
  equipmentUrl: string | null;
  description: string;
  phone: string | null;
  email: string | null;
  sources: string[];
  lastVerified: string;
}

/** A space plus its distance from the current reference point. */
export interface SpaceWithDistance extends Space {
  distanceKm: number | null;
}

export const ACCESS_LABELS: Record<AccessType, string> = {
  free: 'Free & public',
  paid: 'Paid access',
  restricted: 'Members only',
};

export const ACCESS_SHORT: Record<AccessType, string> = {
  free: 'Free',
  paid: 'Paid',
  restricted: 'Members',
};

export const ACCESS_DESCRIPTIONS: Record<AccessType, string> = {
  free: 'Open to the public at no cost (a library card may be needed).',
  paid: 'Open to anyone for a fee: memberships, day passes, punch cards, or hourly rental.',
  restricted: 'Limited to a university, company, or community group.',
};

export const VENUE_LABELS: Record<VenueType, string> = {
  makerspace: 'Makerspace',
  library: 'Library',
  university: 'University',
  corporate: 'Corporate',
  studio: 'Studio',
  community: 'Community',
};
