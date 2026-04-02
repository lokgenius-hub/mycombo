/**
 * SUPABASE PUBLIC CLIENT
 * Uses the ANON key — safe to ship in browser / GitHub Pages static build.
 * The anon key is READ-ONLY by default. Row Level Security must be enabled.
 *
 * NEVER put SERVICE_ROLE_KEY here.
 */
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder';

if (typeof window !== 'undefined' && supabaseUrl.includes('placeholder')) {
  console.warn('[Supabase] Missing NEXT_PUBLIC_SUPABASE_URL — set it in .env.local');
}

export const supabasePublic = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false },
});

/** Tenant ID for this deployment — all public queries must filter by this */
const TENANT = process.env.NEXT_PUBLIC_TENANT_ID || 'sharda'

/** Fetch public menu items */
export async function getPublicMenu() {
  const { data } = await supabasePublic
    .from("menu_items")
    .select("*")
    .eq("tenant_id", TENANT)
    .eq("is_active", true)
    .order("category")
    .order("sort_order");
  return data ?? [];
}

/** Fetch public gallery images */
export async function getPublicGallery() {
  const { data } = await supabasePublic
    .from("site_images")
    .select("*")
    .eq("tenant_id", TENANT)
    .eq("is_active", true)
    .order("sort_order");
  return data ?? [];
}

/** Fetch public testimonials (all auto-approved on submit; admin deletes bad ones) */
export async function getPublicTestimonials() {
  const { data } = await supabasePublic
    .from("testimonials")
    .select("id, name, rating, review, designation, created_at")
    .eq("tenant_id", TENANT)
    .eq("is_approved", true)
    .order("created_at", { ascending: false })
    .limit(20);
  return data ?? [];
}

/** Submit a guest testimonial — auto-approved so it shows immediately */
export async function submitTestimonial(payload: {
  name: string;
  rating: number;
  review: string;
  designation?: string;
}) {
  const { error } = await supabasePublic.from("testimonials").insert({
    ...payload,
    tenant_id: TENANT,
    is_approved: true,
  });
  if (error) throw new Error(error.message);
}

/** Submit enquiry (works from GitHub Pages — no server needed)
 *  record_type: 'enquiry'  → Contact page / general interest  → Admin → Enquiries
 *  record_type: 'booking'  → Hotel / Events / Travel booking modals → Admin → Bookings
 */
export async function submitEnquiry(payload: {
  name: string;
  phone: string;
  email?: string;
  enquiry_type: string;
  message?: string;
  preferred_date?: string;
  guests?: number;
  record_type?: 'enquiry' | 'booking';
}) {
  const { record_type = 'enquiry', ...rest } = payload;
  const { error } = await supabasePublic.from("enquiries").insert({
    ...rest,
    record_type,
    tenant_id: TENANT,
    status: "pending",
    is_read: false,
  });
  if (error) throw new Error(error.message);
}

/** Submit a travel package booking request */
export async function submitTravelBooking(payload: {
  name: string;
  phone: string;
  email?: string;
  package_title?: string;
  travel_date?: string;
  travelers?: number;
  notes?: string;
}) {
  const message = [
    payload.package_title ? `Package: ${payload.package_title}` : 'Custom Trip',
    payload.travel_date   ? `Date: ${payload.travel_date}`        : '',
    payload.travelers     ? `Travelers: ${payload.travelers}`     : '',
    payload.notes         ? `Notes: ${payload.notes}`             : '',
  ].filter(Boolean).join('. ')

  return submitEnquiry({
    name:           payload.name,
    phone:          payload.phone,
    email:          payload.email,
    enquiry_type:   'travel',
    record_type:    'booking',
    message,
    preferred_date: payload.travel_date,
    guests:         payload.travelers,
  })
}

/** Fetch active travel packages */
export async function getPublicPackages() {
  const { data } = await supabasePublic
    .from("travel_packages")
    .select("*")
    .eq("tenant_id", TENANT)
    .eq("is_active", true)
    .order("sort_order");
  return data ?? [];
}

/** Fetch single blog post by slug */
export async function getPublicBlogPostBySlug(slug: string) {
  const { data, error } = await supabasePublic
    .from("blog_posts")
    .select("id, title, slug, excerpt, content, cover_image, published_at, category")
    .eq("tenant_id", TENANT)
    .eq("status", "published")
    .eq("slug", slug)
    .maybeSingle();
  if (error) console.error("[Blog] getPublicBlogPostBySlug error:", error.message);
  return data ?? null;
}

/** Fetch blog posts */
export async function getPublicBlogPosts(limit = 10) {
  const { data, error } = await supabasePublic
    .from("blog_posts")
    .select("id, title, slug, excerpt, cover_image, published_at, category")
    .eq("tenant_id", TENANT)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) console.error("[Blog] getPublicBlogPosts error:", error.message);
  return data ?? [];
}

/** Fetch room types */
export async function getPublicRooms() {
  const { data, error } = await supabasePublic
    .from("rooms")
    .select("*")
    .eq("tenant_id", TENANT)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error) {
    const { data: fallback } = await supabasePublic
      .from("rooms")
      .select("*")
      .eq("tenant_id", TENANT)
      .eq("is_active", true)
      .order("name");
    return fallback ?? [];
  }
  return data ?? [];
}

/** Fetch active room bookings for availability calendar */
export async function getPublicBookings(from: string, to: string) {
  const { data } = await supabasePublic
    .from("room_bookings")
    .select("room_id, check_in, check_out")
    .or(`check_in.lte.${to},check_out.gte.${from}`)
    .in("status", ["confirmed", "checked_in"]);
  return data ?? [];
}

/** Fetch venue bookings for availability */
export async function getPublicVenueBookings(from: string, to: string) {
  const { data } = await supabasePublic
    .from("venue_bookings")
    .select("venue_name, event_date, event_type")
    .gte("event_date", from)
    .lte("event_date", to)
    .eq("status", "confirmed");
  return data ?? [];
}

/** Look up a customer's loyalty coin balance by phone (public — requires RLS SELECT policy on coin_profiles) */
export async function getPublicCoinBalance(phone: string): Promise<{ balance: number; name: string | null } | null> {
  const { data } = await supabasePublic
    .from("coin_profiles")
    .select("balance, name")
    .eq("tenant_id", TENANT)
    .eq("phone", phone)
    .maybeSingle();
  return data ?? null;
}

/** Fetch the public coin config (earn/redeem rates) for display on the loyalty page */
export async function getPublicCoinConfig(): Promise<{ spend_per_coin: number; coin_value: number; min_redeem: number } | null> {
  const { data } = await supabasePublic
    .from("coin_config")
    .select("spend_per_coin, coin_value, min_redeem")
    .eq("tenant_id", TENANT)
    .maybeSingle();
  return data ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// ONLINE ORDERING (placed by customers from the public /menu page)
// ─────────────────────────────────────────────────────────────────────────────

export type CartItem = {
  id: string
  name: string
  category: string
  price: number
  qty: number
  tax_rate: number
  is_veg: boolean
}

export type OnlineOrderPayload = {
  customer_name: string
  phone: string
  order_type: 'dine-in' | 'takeaway' | 'delivery'
  table_name?: string
  delivery_address?: string
  items: CartItem[]
  special_notes?: string
}

function generateOrderNumber(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `WEB-${now.getFullYear().toString().slice(2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

/** Place an online order from the public menu page.
 *  Requires the `online_orders` table + RLS INSERT policy for anon. */
export async function placeOnlineOrder(payload: OnlineOrderPayload): Promise<{ order_number: string; id: string }> {
  const subtotal = payload.items.reduce((s, i) => s + i.price * i.qty, 0)
  const tax = payload.items.reduce((s, i) => {
    const taxable = i.price * i.qty
    const rate = (i.tax_rate ?? 5) / 100
    return s + taxable * rate
  }, 0)
  const total = subtotal + tax
  const order_number = generateOrderNumber()

  const { data, error } = await supabasePublic
    .from('online_orders')
    .insert({
      tenant_id: TENANT,
      order_number,
      customer_name: payload.customer_name,
      phone: payload.phone,
      order_type: payload.order_type,
      table_name: payload.table_name ?? null,
      delivery_address: payload.delivery_address ?? null,
      items: payload.items,
      subtotal: Math.round(subtotal * 100) / 100,
      tax: Math.round(tax * 100) / 100,
      total: Math.round(total * 100) / 100,
      special_notes: payload.special_notes ?? null,
      status: 'new',
      is_read: false,
    })
    .select('id, order_number')
    .single()

  if (error) throw new Error(error.message)
  return { order_number: data.order_number, id: data.id }
}

/** Customer order tracking by order number */
export async function getOrderStatus(order_number: string) {
  const { data } = await supabasePublic
    .from('online_orders')
    .select('order_number, status, customer_name, total, updated_at, items')
    .eq('tenant_id', TENANT)
    .eq('order_number', order_number)
    .maybeSingle()
  return data ?? null
}
