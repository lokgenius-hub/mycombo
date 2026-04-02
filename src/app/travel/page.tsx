'use client'

import { useState, useEffect } from 'react'
import { getPublicPackages, submitTravelBooking } from '@/lib/supabase-public'
import { useSiteImages } from '@/lib/use-site-images'
import { useSiteConfig } from '@/lib/use-site-config'
import EditableImage from '@/components/EditableImage'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { ChevronLeft, ArrowRight, Clock, Check, Phone, MapPin, X, CheckCircle2, Loader2, CalendarDays, Users } from 'lucide-react'

type Package = { id: string; title: string; description?: string; price: number; duration?: string; inclusions?: string[] }

export default function TravelPage() {
  const { images } = useSiteImages()
  const { config } = useSiteConfig()
  const [packages, setPackages] = useState<Package[]>([])
  const [loading, setLoading] = useState(true)

  // booking modal
  const [bookingPkg, setBookingPkg] = useState<{ title: string; price?: number; duration?: string } | null>(null)
  const [form, setForm] = useState({ name: '', phone: '', email: '', date: '', travelers: '2', notes: '' })
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [bookError, setBookError] = useState('')

  const openBooking = (pkg: { title: string; price?: number; duration?: string }) => {
    setBookingPkg(pkg); setForm({ name: '', phone: '', email: '', date: '', travelers: '2', notes: '' })
    setSubmitted(false); setBookError('')
  }
  const closeBooking = () => { setBookingPkg(null); setSubmitted(false) }

  const handleBook = async () => {
    if (!form.name || form.phone.length < 10) {
      setBookError('Please fill in Name and Phone (10 digits).'); return
    }
    setSubmitting(true); setBookError('')
    try {
      await submitTravelBooking({
        name: form.name, phone: form.phone,
        email: form.email || undefined,
        package_title: bookingPkg?.title,
        travel_date: form.date || undefined,
        travelers: Number(form.travelers),
        notes: form.notes || undefined,
      })
      setSubmitted(true)
    } catch (e) {
      setBookError(e instanceof Error ? e.message : 'Booking failed. Please call us directly.')
    }
    setSubmitting(false)
  }

  useEffect(() => {
    getPublicPackages()
      .then((data) => setPackages(data as Package[]))
      .catch(() => setPackages([]))
      .finally(() => setLoading(false))
  }, [])

  const DEST_DEFAULT = [
    { name: 'Vrindavan',        imgKey: 'travelVrindavan', img: images.travelVrindavan, desc: 'Land of Lord Krishna — temples, ghats, and spiritual bliss' },
    { name: 'Mathura',          imgKey: 'travelMathura',   img: images.travelMathura,   desc: 'Birthplace of Lord Krishna — sacred, vibrant, ancient' },
    { name: 'Agra & Taj Mahal', imgKey: 'travelAgra',      img: images.travelAgra,      desc: 'One of the seven wonders — awe-inspiring marble marvel' },
  ]

  // Load from site_config if admin has customised destinations
  const DEST_IMGS = (() => {
    if (!config.travel_destinations) return DEST_DEFAULT
    try {
      const parsed: { name: string; imgKey: string; desc: string }[] = JSON.parse(config.travel_destinations)
      return parsed.map(d => ({ ...d, img: images[d.imgKey as keyof typeof images] || images.heroTravel }))
    } catch { return DEST_DEFAULT }
  })()

  return (
    <>
      <Navbar />
      <main>
        {/* HERO */}
        <section className="relative h-[65vh] min-h-[520px] flex items-end overflow-hidden">
          <EditableImage
            imageKey="heroTravel"
            src={images.heroTravel}
            alt="Travel Packages" fill priority className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-deep)] via-black/50 to-black/20" />
          <div className="relative z-10 w-full pb-14 px-4">
            <div className="max-w-7xl mx-auto">
              <Link href="/" className="inline-flex items-center gap-2 text-white/50 hover:text-[var(--primary)] text-sm mb-6 transition-colors">
                <ChevronLeft className="w-4 h-4" /> Back to Home
              </Link>
              <p className="text-[var(--primary)] text-xs uppercase tracking-[0.3em] mb-2">Sacred Journeys</p>
              <h1 className="text-4xl md:text-6xl font-bold text-white mb-4" style={{ fontFamily: 'Playfair Display, serif' }}>Travel Packages</h1>
              <p className="text-white/55 text-lg max-w-xl mb-8">Curated tours to Mathura, Vrindavan, Agra and beyond</p>
              <button onClick={() => openBooking({ title: 'Custom Trip' })} className="btn-gold">Book a Trip <ArrowRight className="w-4 h-4" /></button>
            </div>
          </div>
        </section>

        {/* ONLINE BOOKING PLATFORMS STRIP */}
        {(config.makemytrip_travel_url || config.cleartrip_url || config.yatra_url) && (
          <section className="bg-[#080816] border-b border-white/[0.04] py-4 px-4">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-3">
              <span className="text-white/30 text-xs shrink-0">Also book on:</span>
              {config.makemytrip_travel_url && (
                <a href={config.makemytrip_travel_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold hover:bg-blue-500/20 transition-colors">
                  ✈️ MakeMyTrip
                </a>
              )}
              {config.cleartrip_url && (
                <a href={config.cleartrip_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-bold hover:bg-orange-500/20 transition-colors">
                  🌄 Cleartrip
                </a>
              )}
              {config.yatra_url && (
                <a href={config.yatra_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-400 text-xs font-bold hover:bg-teal-500/20 transition-colors">
                  🗺️ Yatra
                </a>
              )}
              <span className="text-white/20 text-[10px] ml-auto hidden sm:block">Instant confirmation on third-party portals</span>
            </div>
          </section>
        )}

        {/* DESTINATIONS */}
        <section className="py-24 px-4">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-14">
              <p className="text-[var(--primary)] text-xs uppercase tracking-widest mb-3">Where We Go</p>
              <h2 className="text-3xl md:text-4xl font-bold text-white" style={{ fontFamily: 'Playfair Display, serif' }}>Popular Destinations</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {DEST_IMGS.map(d => (
                <div key={d.name} className="group rounded-3xl overflow-hidden glass hover:-translate-y-1 transition-all duration-300">
                  <div className="aspect-[4/3] relative overflow-hidden">
                    <EditableImage imageKey={d.imgKey} src={d.img} alt={d.name} fill className="object-cover group-hover:scale-105 transition-transform duration-700" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                    <div className="absolute bottom-4 left-4 flex items-center gap-1">
                      <MapPin className="w-4 h-4 text-[var(--primary)]" />
                      <span className="text-white font-bold text-lg" style={{ fontFamily: 'Playfair Display, serif' }}>{d.name}</span>
                    </div>
                  </div>
                  <div className="p-5"><p className="text-white/40 text-sm leading-relaxed">{d.desc}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* PACKAGES */}
        <section className="py-16 px-4 bg-[#0a0a1a]">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-12">
              <p className="text-[var(--primary)] text-xs uppercase tracking-widest mb-3">Packages</p>
              <h2 className="text-3xl font-bold text-white" style={{ fontFamily: 'Playfair Display, serif' }}>Choose Your Journey</h2>
            </div>
            {loading ? (
              <div className="flex justify-center py-20">
                <div className="w-10 h-10 border-4 border-[var(--primary)]/30 border-t-[var(--primary)] rounded-full animate-spin" />
              </div>
            ) : packages.length === 0 ? (
              <div className="text-center text-white/30 py-20">
                <p className="text-6xl mb-4">✈️</p>
                <p>Travel packages coming soon</p>
                <p className="text-sm mt-2">Add packages from Admin → Travel section</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {packages.map(pkg => (
                  <div key={pkg.id} className="glass rounded-2xl p-7 flex flex-col hover:border-[var(--primary)]/20 transition-all hover:-translate-y-1">
                    <h3 className="text-white font-bold text-lg mb-1" style={{ fontFamily: 'Playfair Display, serif' }}>{pkg.title}</h3>
                    {pkg.duration && <p className="flex items-center gap-1 text-[var(--primary)] text-sm mb-3"><Clock className="w-3.5 h-3.5" />{pkg.duration}</p>}
                    {pkg.description && <p className="text-white/45 text-sm mb-4 flex-1 leading-relaxed">{pkg.description}</p>}
                    {pkg.inclusions && pkg.inclusions.length > 0 && (
                      <ul className="space-y-1.5 mb-5">
                        {pkg.inclusions.map(inc => <li key={inc} className="text-white/40 text-xs flex items-center gap-2"><Check className="w-3 h-3 text-green-400 shrink-0" />{inc}</li>)}
                      </ul>
                    )}
                    <div className="flex items-center justify-between mt-auto pt-4 border-t border-white/[0.06]">
                      <div>
                        <p className="text-[var(--primary)] font-black text-2xl">₹{pkg.price.toLocaleString()}</p>
                        <p className="text-white/30 text-xs">per person</p>
                      </div>
                      <button onClick={() => openBooking({ title: pkg.title, price: pkg.price, duration: pkg.duration })} className="btn-gold text-xs px-4 py-2">Book Now</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* CTA */}
        <section className="py-20 px-4">
          <div className="max-w-4xl mx-auto text-center">
            <div className="glass-gold rounded-3xl p-12">
              <h2 className="text-3xl font-bold text-white mb-4" style={{ fontFamily: 'Playfair Display, serif' }}>Custom Trip? We Can Arrange It</h2>
              <p className="text-white/50 mb-8">Tell us your destination, group size and dates. We handle the rest.</p>
              <div className="flex flex-wrap gap-4 justify-center">
                <button onClick={() => openBooking({ title: 'Custom Trip' })} className="btn-gold">Plan My Trip</button>
                <a href={`tel:${config.phone.replace(/\s/g, '')}`} className="btn-outline"><Phone className="w-4 h-4" /> {config.phone}</a>
              </div>
            </div>
          </div>
        </section>
      </main>
      {/* ── TRAVEL BOOKING MODAL ── */}
      {bookingPkg !== null && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={e => { if (e.target === e.currentTarget) closeBooking() }}>
          <div className="bg-[#13131f] border border-white/10 rounded-2xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold flex items-center gap-2">
                <span className="text-lg">✈️</span> {!bookingPkg?.price ? 'Plan My Trip' : `Book: ${bookingPkg.title}`}
              </h2>
              <button onClick={closeBooking} className="text-white/40 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            {submitted ? (
              <div className="text-center py-6 space-y-4">
                <CheckCircle2 className="w-16 h-16 text-green-400 mx-auto" />
                <h3 className="text-lg font-bold text-green-400">Booking Request Received!</h3>
                <p className="text-white/50 text-sm">
                  Thank you, <strong className="text-white">{form.name}</strong>!<br />
                  Our travel team will call you at <strong className="text-white">{form.phone}</strong> within 2–4 hours to confirm your trip.
                  {form.email && <><br /><span className="text-white/40 text-xs mt-1 block">Confirmation email will be sent to <strong className="text-white/70">{form.email}</strong></span></>}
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
                    <p className="text-[var(--primary)] text-xs uppercase tracking-wider font-bold">
                      {bookingPkg?.title === 'Custom Trip' ? 'Custom Trip Arrangement' : bookingPkg?.title}
                    </p>
                    {bookingPkg?.duration && (
                      <p className="text-white/40 text-xs mt-0.5 flex items-center gap-1">
                        <Clock className="w-3 h-3" />{bookingPkg.duration}
                      </p>
                    )}
                    {bookingPkg?.price ? (
                      <p className="text-white/50 text-xs mt-0.5">₹{bookingPkg.price.toLocaleString()} <span className="text-white/25">/ person</span></p>
                    ) : (
                      <p className="text-white/30 text-xs mt-0.5">Price on request</p>
                    )}
                  </div>
                  <span className="text-3xl">✈️</span>
                </div>
                <div className="space-y-3">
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
                      <label className="text-white/40 text-xs mb-1 block flex items-center gap-1"><CalendarDays className="w-3 h-3" /> Travel Date</label>
                      <input type="date" value={form.date} min={new Date().toISOString().split('T')[0]}
                        onChange={e => setForm(p => ({ ...p, date: e.target.value }))}
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40" />
                    </div>
                    <div>
                      <label className="text-white/40 text-xs mb-1 block flex items-center gap-1"><Users className="w-3 h-3" /> Travelers</label>
                      <select value={form.travelers} onChange={e => setForm(p => ({ ...p, travelers: e.target.value }))}
                        className="w-full bg-[#13131f] border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40">
                        {['1','2','3','4','5','6','7','8','10','15','20','20+'].map(n => (
                          <option key={n} value={n}>{n} {n === '1' ? 'person' : 'people'}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-white/40 text-xs mb-1 block">Special Requests <span className="text-white/20">(optional)</span></label>
                    <textarea value={form.notes} rows={2}
                      onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                      placeholder="e.g. Need wheelchair access, vegetarian meals..."
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-[var(--primary)]/40 resize-none" />
                  </div>
                </div>
                {bookError && (
                  <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">{bookError}</p>
                )}
                <button onClick={handleBook} disabled={submitting}
                  className="w-full py-3 bg-[var(--primary)] text-black rounded-xl font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-2">
                  {submitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Sending…</> : 'Confirm Booking Request'}
                </button>
                <p className="text-white/20 text-xs text-center">We will call you to confirm. No advance payment required.</p>
              </>
            )}
          </div>
        </div>
      )}

      <Footer />
    </>
  )
}
