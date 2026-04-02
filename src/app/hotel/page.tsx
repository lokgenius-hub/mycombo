'use client'
import { useState, useEffect } from 'react'
import { getPublicRooms, submitEnquiry } from '@/lib/supabase-public'
import { useSiteImages } from '@/lib/use-site-images'
import { useSiteConfig } from '@/lib/use-site-config'
import EditableImage from '@/components/EditableImage'
import EditableText from '@/components/EditableText'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { Bed, Users, Wifi, Tv, Wind, ChevronLeft, Phone, ArrowRight, Check, Star, X, CalendarDays, CheckCircle2, Loader2 } from 'lucide-react'

const AMENITY_ICONS: Record<string, React.ReactNode> = {
  wifi: <Wifi className="w-3.5 h-3.5" />,
  tv:   <Tv className="w-3.5 h-3.5" />,
  ac:   <Wind className="w-3.5 h-3.5" />,
}

const TYPE_BADGES: Record<string, { label: string; color: string }> = {
  Standard:   { label: 'Best Value',   color: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
  Deluxe:     { label: 'Most Popular', color: 'bg-[var(--primary)]/20 text-[var(--primary)] border-[var(--primary)]/30' },
  Suite:      { label: 'Premium',      color: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  Banquet:    { label: 'Events',       color: 'bg-pink-500/20 text-pink-300 border-pink-500/30' },
  Conference: { label: 'Business',     color: 'bg-green-500/20 text-green-300 border-green-500/30' },
}

type Room = { id: string; name: string; type: string; capacity: number; price_per_night: number; status: string; amenities?: string[] }

export default function HotelPage() {
  const { images } = useSiteImages()
  const { config } = useSiteConfig()
  const [rooms, setRooms] = useState<Room[]>([])
  const [loading, setLoading] = useState(true)
  // booking modal
  const [bookingRoom, setBookingRoom] = useState<{ type: string; minPrice: number; maxPrice: number } | null>(null)
  const [form, setForm] = useState({ name: '', phone: '', email: '', checkIn: '', checkOut: '', guests: '1' })
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [bookError, setBookError] = useState('')

  const openBooking = (type: string, minPrice: number, maxPrice: number) => {
    setBookingRoom({ type, minPrice, maxPrice })
    setForm({ name: '', phone: '', email: '', checkIn: '', checkOut: '', guests: '1' })
    setSubmitted(false); setBookError('')
  }
  const closeBooking = () => { setBookingRoom(null); setSubmitted(false) }

  const handleBook = async () => {
    if (!form.name || form.phone.length < 10 || !form.checkIn) {
      setBookError('Please fill in Name, Phone (10 digits), and Check-in Date.'); return
    }
    setSubmitting(true); setBookError('')
    try {
      await submitEnquiry({
        name: form.name, phone: form.phone,
        email: form.email || undefined,
        enquiry_type: 'hotel',
        record_type: 'booking',
        message: `Room: ${bookingRoom?.type}. Check-in: ${form.checkIn}. Check-out: ${form.checkOut || 'TBD'}. Guests: ${form.guests}.`,
        preferred_date: form.checkIn,
        guests: Number(form.guests),
      })
      setSubmitted(true)
    } catch (e) {
      setBookError(e instanceof Error ? e.message : 'Booking failed. Please try calling us directly.')
    }
    setSubmitting(false)
  }

  useEffect(() => {
    getPublicRooms().then(d => setRooms(d as Room[])).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const typeImage = (type: string) => images[`room${type}`] || images.roomStandard

  const types = [...new Set(rooms.map(r => r.type))].sort((a, b) => {
    const minA = Math.min(...rooms.filter(r => r.type === a).map(r => r.price_per_night))
    const minB = Math.min(...rooms.filter(r => r.type === b).map(r => r.price_per_night))
    return minA - minB
  })

  return (
    <>
      <Navbar />
      <main>
        {/* HERO */}
        <section className="relative h-[65vh] min-h-[500px] flex items-end overflow-hidden">
          <EditableImage imageKey="heroHotel" src={images.heroHotel} alt="Sharda Palace Hotel" fill priority className="object-cover object-center" />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-deep)] via-black/40 to-black/10" />
          <div className="relative z-10 w-full pb-14 px-4">
            <div className="max-w-7xl mx-auto">
              <Link href="/" className="inline-flex items-center gap-1.5 text-white/40 hover:text-[var(--primary)] text-sm mb-5 transition-colors">
                <ChevronLeft className="w-4 h-4" /> Home
              </Link>
              <p className="text-[var(--primary)] text-xs uppercase tracking-[0.3em] mb-2">Luxury Accommodation</p>
              <h1 className="text-4xl md:text-6xl font-bold text-white leading-tight" style={{ fontFamily: 'Playfair Display, serif' }}>Hotel &amp; Rooms</h1>
              <p className="text-white/50 text-base mt-3 max-w-lg">
                <EditableText configKey="hotel_tagline" value={config.hotel_tagline}><span>{config.hotel_tagline || 'Elegantly furnished rooms and suites — every stay a royal experience'}</span></EditableText>
              </p>
            </div>
          </div>
        </section>

        {/* AMENITIES STRIP */}
        <section className="bg-[#0a0a1a] border-b border-white/[0.05] py-4 px-4">
          <div className="max-w-7xl mx-auto flex flex-wrap gap-5 justify-center sm:justify-start">
            {[['🌐','Free Wi-Fi'],['❄️','Air Conditioned'],['📺','LED TV'],['🍳','Room Service'],['🅿️','Free Parking'],['☕','Breakfast']].map(([ic,lb]) => (
              <div key={lb} className="flex items-center gap-1.5 text-white/45 text-xs"><span>{ic}</span><span>{lb}</span></div>
            ))}
          </div>
        </section>

        {/* ONLINE BOOKING PLATFORMS STRIP */}
        {(config.oyo_url || config.makemytrip_hotel_url || config.goibibo_hotel_url || config.booking_com_url) && (
          <section className="bg-[#080816] border-b border-white/[0.04] py-4 px-4">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-3">
              <span className="text-white/30 text-xs shrink-0">Also book instantly on:</span>
              {config.oyo_url && (
                <a href={config.oyo_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold hover:bg-red-500/20 transition-colors">
                  🏨 OYO Rooms
                </a>
              )}
              {config.makemytrip_hotel_url && (
                <a href={config.makemytrip_hotel_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold hover:bg-blue-500/20 transition-colors">
                  ✈️ MakeMyTrip
                </a>
              )}
              {config.goibibo_hotel_url && (
                <a href={config.goibibo_hotel_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400 text-xs font-bold hover:bg-purple-500/20 transition-colors">
                  🌐 Goibibo
                </a>
              )}
              {config.booking_com_url && (
                <a href={config.booking_com_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-bold hover:bg-sky-500/20 transition-colors">
                  📋 Booking.com
                </a>
              )}
              <span className="text-white/20 text-[10px] ml-auto hidden sm:block">Instant confirmation on third-party portals</span>
            </div>
          </section>
        )}

        {/* ROOM CATEGORIES */}
        <section className="py-20 px-4">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-14">
              <p className="text-[var(--primary)] text-xs uppercase tracking-[0.3em] mb-3">Our Rooms</p>
              <h2 className="text-3xl font-bold text-white" style={{ fontFamily: 'Playfair Display, serif' }}>Choose Your Stay</h2>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-24 gap-4">
                <div className="w-10 h-10 border-2 border-[var(--primary)]/30 border-t-[var(--primary)] rounded-full animate-spin" />
                <p className="text-white/30 text-sm">Loading rooms…</p>
              </div>
            ) : rooms.length === 0 ? (
              <div className="py-24 text-center text-white/30">
                <Bed className="w-16 h-16 mx-auto mb-4 opacity-20" /><p className="text-xl">Rooms coming soon</p>
              </div>
            ) : (
              <div className="space-y-8">
                {types.map((type, idx) => {
                  const typeRooms = rooms.filter(r => r.type === type)
                  const available = typeRooms.filter(r => r.status === 'available').length
                  const minPrice  = Math.min(...typeRooms.map(r => r.price_per_night))
                  const maxPrice  = Math.max(...typeRooms.map(r => r.price_per_night))
                  const badge     = TYPE_BADGES[type] ?? { label: 'Available', color: 'bg-white/10 text-white/60 border-white/15' }
                  const amenities = [...new Set(typeRooms.flatMap(r => r.amenities ?? []))].slice(0, 6)
                  const maxCap    = Math.max(...typeRooms.map(r => r.capacity))
                  const imgKey    = `room${type}`
                  const flip      = idx % 2 === 1

                  return (
                    <div key={type} className={`group grid grid-cols-1 lg:grid-cols-2 rounded-3xl overflow-hidden border border-white/[0.06] hover:border-[var(--primary)]/20 transition-all duration-300 hover:shadow-2xl hover:shadow-[var(--primary)]/5`}>
                      {/* Image column — flip on odd rows on lg */}
                      <div className={`relative aspect-[16/10] lg:aspect-auto min-h-[280px] overflow-hidden ${flip ? 'lg:order-2' : ''}`}>
                        <EditableImage imageKey={imgKey} src={typeImage(type)} alt={`${type} Room`} fill className="object-cover group-hover:scale-105 transition-transform duration-700" />
                        <div className="absolute inset-0 bg-gradient-to-r from-black/20 to-transparent" />
                        <div className={`absolute top-4 left-4 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-sm border ${badge.color}`}>{badge.label}</div>
                        <div className={`absolute bottom-4 left-4 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-sm border ${available > 0 ? 'bg-green-500/20 border-green-500/30 text-green-300' : 'bg-red-500/15 border-red-500/25 text-red-300'}`}>
                          {available > 0 ? `${available} room${available !== 1 ? 's' : ''} available` : 'Currently full'}
                        </div>
                      </div>

                      {/* Info column */}
                      <div className={`p-8 lg:p-10 flex flex-col justify-center bg-[#0d0d20] ${flip ? 'lg:order-1' : ''}`}>
                        <p className="text-[var(--primary)] text-[10px] uppercase tracking-[0.2em] mb-1">{type} Category</p>
                        <h3 className="text-2xl font-bold text-white mb-2" style={{ fontFamily: 'Playfair Display, serif' }}>{type} Rooms</h3>
                        <div className="flex items-center gap-1 mb-3">
                          {[...Array(5)].map((_,i) => <Star key={i} className="w-3.5 h-3.5 text-[var(--primary)] fill-[var(--primary)]" />)}
                        </div>
                        <div className="flex items-center gap-1.5 text-white/40 text-sm mb-5">
                          <Users className="w-4 h-4" /><span>Up to {maxCap} guest{maxCap !== 1 ? 's' : ''}</span>
                        </div>
                        {amenities.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-5">
                            {amenities.map(a => (
                              <span key={a} className="inline-flex items-center gap-1 text-white/40 text-xs bg-white/[0.04] border border-white/[0.06] rounded-full px-2.5 py-1">
                                {AMENITY_ICONS[a.toLowerCase()] ?? <Check className="w-3 h-3" />}{a}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5 mb-6">
                          {typeRooms.map(r => (
                            <span key={r.id} className={`px-2.5 py-1 rounded-full text-[10px] font-medium border ${r.status === 'available' ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-white/[0.03] border-white/[0.06] text-white/25'}`}>
                              {r.name}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-end justify-between pt-5 border-t border-white/[0.06]">
                          <div>
                            <div className="flex items-baseline gap-1">
                              <span className="text-3xl font-black text-[var(--primary)]" style={{ fontFamily: 'Playfair Display, serif' }}>₹{Number(minPrice).toLocaleString()}</span>
                              {maxPrice !== minPrice && <span className="text-white/30 text-sm">– ₹{Number(maxPrice).toLocaleString()}</span>}
                            </div>
                            <p className="text-white/25 text-xs mt-0.5">per night + taxes</p>
                          </div>
                          <button onClick={() => openBooking(type, minPrice, maxPrice)} className="btn-gold text-xs px-5 py-2.5">Book Now <ArrowRight className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* CTA */}
        <section className="py-20 px-4 bg-[#0a0a1a]">
          <div className="max-w-4xl mx-auto text-center">
            <div className="glass-gold rounded-3xl p-12">
              <h2 className="text-3xl font-bold text-white mb-4" style={{ fontFamily: 'Playfair Display, serif' }}>Need Help Choosing?</h2>
              <p className="text-white/50 mb-8">Call us directly for the best rates, seasonal offers, and special packages.</p>
              <div className="flex flex-wrap gap-4 justify-center">
                <a href={`tel:${config.phone.replace(/\s/g,'')}`} className="btn-gold"><Phone className="w-4 h-4" /> {config.phone}</a>
                <Link href="/contact" className="btn-outline">Send Enquiry</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── BOOKING MODAL ── */}
      {bookingRoom !== null && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={e => { if (e.target === e.currentTarget) closeBooking() }}>
          <div className="bg-[#13131f] border border-white/10 rounded-2xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold flex items-center gap-2">
                <Bed className="w-4 h-4 text-[var(--primary)]" /> Book {bookingRoom.type} Room
              </h2>
              <button onClick={closeBooking} className="text-white/40 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            {submitted ? (
              <div className="text-center py-6 space-y-4">
                <CheckCircle2 className="w-16 h-16 text-green-400 mx-auto" />
                <h3 className="text-lg font-bold text-green-400">Booking Request Received!</h3>
                <p className="text-white/50 text-sm">
                  Thank you, <strong className="text-white">{form.name}</strong>!<br />
                  Our team will call you at <strong className="text-white">{form.phone}</strong> within 2–4 hours to confirm your booking.
                  {form.email && <><br /><span className="text-white/40 text-xs mt-1 block">A confirmation email will be sent to <strong className="text-white/70">{form.email}</strong></span></>}
                </p>
                <button onClick={closeBooking}
                  className="px-6 py-2.5 bg-[var(--primary)] text-black rounded-xl font-bold text-sm hover:opacity-90">
                  Close
                </button>
              </div>
            ) : (
              <>
                {/* Booking summary card */}
                <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/15">
                  <div>
                    <p className="text-[var(--primary)] text-xs uppercase tracking-wider font-bold">{bookingRoom.type} Room</p>
                    <p className="text-white/50 text-xs mt-0.5">
                      {bookingRoom.minPrice === bookingRoom.maxPrice
                        ? `₹${bookingRoom.minPrice.toLocaleString()} / night`
                        : `₹${bookingRoom.minPrice.toLocaleString()} – ₹${bookingRoom.maxPrice.toLocaleString()} / night`}
                      <span className="text-white/25"> + taxes</span>
                    </p>
                  </div>
                  <Bed className="w-7 h-7 text-[var(--primary)]/25" />
                </div>
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="text-white/40 text-xs mb-1 block">Full Name *</label>
                    <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40" />
                  </div>
                  <div>
                    <label className="text-white/40 text-xs mb-1 block">Phone Number * (10 digits)</label>
                    <input type="tel" inputMode="numeric" value={form.phone}
                      onChange={e => setForm(p => ({ ...p, phone: e.target.value.replace(/\D/g,'').slice(0,10) }))}
                      placeholder="9876543210" maxLength={10}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40 font-mono tracking-wider" />
                  </div>
                  <div>
                    <label className="text-white/40 text-xs mb-1 block">Email Address <span className="text-white/20">(optional — for confirmation email)</span></label>
                    <input type="email" value={form.email}
                      onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                      placeholder="you@example.com"
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-white/40 text-xs mb-1 block flex items-center gap-1"><CalendarDays className="w-3 h-3" /> Check-in *</label>
                      <input type="date" value={form.checkIn} min={new Date().toISOString().split('T')[0]}
                        onChange={e => setForm(p => ({ ...p, checkIn: e.target.value }))}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40" />
                    </div>
                    <div>
                      <label className="text-white/40 text-xs mb-1 block flex items-center gap-1"><CalendarDays className="w-3 h-3" /> Check-out</label>
                      <input type="date" value={form.checkOut} min={form.checkIn || new Date().toISOString().split('T')[0]}
                        onChange={e => setForm(p => ({ ...p, checkOut: e.target.value }))}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40" />
                    </div>
                  </div>
                  <div>
                    <label className="text-white/40 text-xs mb-1 block">Number of Guests</label>
                    <select value={form.guests} onChange={e => setForm(p => ({ ...p, guests: e.target.value }))}
                      className="w-full bg-[#13131f] border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40">
                      {['1','2','3','4','5','6+'].map(n => <option key={n} value={n}>{n} guest{n !== '1' ? 's' : ''}</option>)}
                    </select>
                  </div>
                </div>
                {bookError && (
                  <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{bookError}</p>
                )}
                <button onClick={handleBook} disabled={submitting}
                  className="w-full py-3 bg-[var(--primary)] text-black rounded-xl font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-2">
                  {submitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Sending…</> : `Confirm Booking Request`}
                </button>
                <p className="text-white/20 text-xs text-center">
                  We will call you to confirm. No advance payment required.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      <Footer />
    </>
  )
}