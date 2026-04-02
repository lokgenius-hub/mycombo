/**
 * Feature flags — controlled via NEXT_PUBLIC_FEATURES env var.
 *
 * Set in .env.local (dev) or GitHub repo Settings → Secrets → Variables (production).
 *
 * MODULES (what you sell to customers):
 *
 *   restaurant  — Public menu page + online ordering (base module, almost always on)
 *   pos         — POS terminal, KOT kitchen, sales reports, tables, menu management
 *                 (KOT, tables and menu admin are AUTO-INCLUDED with pos — no need to list separately)
 *   coins       — Loyalty coins / rewards system (requires pos or restaurant)
 *   hotel       — Rooms page, room bookings, room service ordering, calendar
 *   events      — Events/banquet page, venue bookings, calendar
 *   travel      — Travel packages page & admin
 *   staff       — Staff management, attendance, expenses, inventory, users admin
 *   blog        — Blog page & admin
 *   gallery     — Gallery page
 *
 * BUNDLE EXAMPLES:
 *
 *   Full hotel (Sharda Palace):
 *     NEXT_PUBLIC_FEATURES=hotel,events,travel,restaurant,blog,pos,coins,staff,gallery
 *
 *   Restaurant + POS only (Raj Darbar):
 *     NEXT_PUBLIC_FEATURES=restaurant,pos,coins
 *
 *   POS + staff management only (no public website):
 *     NEXT_PUBLIC_FEATURES=pos,coins,staff
 *
 *   Hotel only (no restaurant, no POS):
 *     NEXT_PUBLIC_FEATURES=hotel,events,staff,blog
 *
 * Default (env var not set): ALL features enabled (backward compatible).
 */

const raw = process.env.NEXT_PUBLIC_FEATURES ?? ''

// If env var is empty/missing → all features on (backward compatible)
const ALL_FEATURES = new Set([
  'hotel', 'events', 'travel', 'restaurant', 'blog', 'pos', 'coins', 'gallery', 'staff',
])

const enabled: Set<string> = raw.trim()
  ? new Set(raw.split(',').map(f => f.trim().toLowerCase()))
  : new Set(ALL_FEATURES)

/**
 * Check if a feature is enabled.
 * @example  if (hasFeature('hotel')) { ... }
 */
export function hasFeature(feature: string): boolean {
  return enabled.has(feature.toLowerCase())
}

/**
 * React-friendly object — use where you need multiple flags at once.
 * @example  const f = getFeatures(); if (f.hotel) { ... }
 */
export function getFeatures() {
  const pos        = hasFeature('pos')
  const restaurant = hasFeature('restaurant')
  const hotel      = hasFeature('hotel')
  return {
    hotel,
    events:       hasFeature('events'),
    travel:       hasFeature('travel'),
    restaurant,
    blog:         hasFeature('blog'),
    pos,
    coins:        hasFeature('coins'),
    gallery:      hasFeature('gallery'),
    staff:        hasFeature('staff'),
    // Auto-derived — no need to add these to NEXT_PUBLIC_FEATURES separately
    kot:          pos,                          // KOT requires pos
    tables:       pos || restaurant,            // Tables shown when pos OR restaurant active
    menu:         pos || restaurant,            // Menu management when pos OR restaurant active
    testimonials: pos || restaurant || hotel,  // Testimonials for any customer-facing module
  }
}
