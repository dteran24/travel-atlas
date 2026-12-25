export type PlaceStatus = 'visited' | 'wishlist';

export type PlaceCategory =
  | 'food'
  | 'park'
  | 'landmark'
  | 'museum'
  | 'nightlife'
  | 'shopping'
  | 'other';

export type MapThemeId = 'parchment' | 'classic' | 'minimal';

export type ViewMode = 'map' | 'journal';

export interface PlacePhoto {
  id: string;
  url: string; // Compressed data URL or external image URL
  caption?: string;
}

export interface Place {
  id: string;
  name: string;
  state: string;
  regionId: string;
  lat: number;
  lng: number;
  address?: string;
  status: PlaceStatus;
  category: PlaceCategory;
  visitDate?: string; // YYYY-MM-DD
  rating?: number; // 1-5
  tags: string[];
  notes: string;
  photos: PlacePhoto[];
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type LngLatTuple = [number, number];
export type BoundsTuple = [LngLatTuple, LngLatTuple]; // [[swLng, swLat], [neLng, neLat]]

export interface RegionConfig {
  id: string;
  state: string;
  name: string;
  subtitle?: string;
  isStateOverview: boolean;
  center: LngLatTuple;
  zoom: number;
  bounds: BoundsTuple;
  /** Optional custom GeoJSON outer ring [lng, lat][] for mask & border outline */
  polygon?: LngLatTuple[];
  isCustom?: boolean;
}

export interface PlaceFilters {
  query: string;
  status: 'all' | PlaceStatus;
  category: 'all' | PlaceCategory;
  minRating: number; // 0 = any
  tag: string; // '' = any
}

export interface AtlasBackup {
  schemaVersion: 1;
  exportedAt: string;
  places: Place[];
  customRegions: RegionConfig[];
}

export interface CategoryMeta {
  id: PlaceCategory;
  label: string;
  color: string;
  bgTint: string;
  shortLabel: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'food', label: 'Food & Drink', shortLabel: 'Food', color: '#C2593F', bgTint: '#F9EAE5' },
  { id: 'park', label: 'Parks & Nature', shortLabel: 'Park', color: '#4A7C59', bgTint: '#E9F2EC' },
  { id: 'landmark', label: 'Landmarks', shortLabel: 'Landmark', color: '#B8862B', bgTint: '#F7F0E1' },
  { id: 'museum', label: 'Museums & Art', shortLabel: 'Museum', color: '#6B5B95', bgTint: '#EFEBF7' },
  { id: 'nightlife', label: 'Culture & Nightlife', shortLabel: 'Culture', color: '#9E4770', bgTint: '#F6E8EF' },
  { id: 'shopping', label: 'Local Shops', shortLabel: 'Shop', color: '#3A6EA5', bgTint: '#E7F0F8' },
  { id: 'other', label: 'Other Spots', shortLabel: 'Other', color: '#6E665C', bgTint: '#EFECE7' },
];

export const CATEGORY_MAP: Record<PlaceCategory, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c])
) as Record<PlaceCategory, CategoryMeta>;
