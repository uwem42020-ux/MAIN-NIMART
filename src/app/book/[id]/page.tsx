// app/book/[id]/page.tsx
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { db } from '@/lib/supabase-any';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';
import {
  Calendar, Clock, MapPin, FileText, Loader2, Navigation, ArrowLeft,
  Star, Zap, ChevronDown, Check, Camera, Image as ImageIcon, Tag,
  Home, X, ArrowRight, Info, MessageCircle, ShieldCheck,
} from 'lucide-react';
import { format } from 'date-fns';
import { sendEmail, sendPushNotification } from '@/lib/email';
import { providerNewBookingEmail, customerBookingConfirmationEmail } from '@/lib/emailTemplates';
import { compressImage } from '@/lib/imageUtils';
import { cn } from '@/lib/utils';

const MAX_PHOTOS = 4;

const STEPS = [
  { key: 'service', label: 'Service' },
  { key: 'location', label: 'Location' },
  { key: 'review', label: 'Review' },
  { key: 'track', label: 'Track' },
];

interface ProviderService {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  price_type: string | null;
}

interface PhotoEntry {
  file: File;
  previewUrl: string;
}

function titleCase(slug?: string | null): string {
  if (!slug) return '';
  return slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function formatPrice(price: number | null | undefined, priceType?: string | null): string {
  if (price == null || price <= 0) return '';
  const base = `₦${price.toLocaleString()}`;
  if (priceType === 'hourly') return `${base} / hour`;
  if (priceType === 'negotiable') return 'Negotiable';
  return base;
}

export default function BookProviderPage() {
  const params = useParams();
  const router = useRouter();
  const { user, profile } = useAuth();

  const providerId = params?.id as string;

  const [provider, setProvider] = useState<any>(null);
  const [services, setServices] = useState<ProviderService[]>([]);
  const [loadingPage, setLoadingPage] = useState(true);

  const [step, setStep] = useState(0);
  const [bookingMode, setBookingMode] = useState<'immediate' | 'scheduled'>('immediate');

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [bookingDate, setBookingDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [bookingTime, setBookingTime] = useState('10:00');
  const [instructions, setInstructions] = useState('');
  const [location, setLocation] = useState(profile?.lga_name || '');
  const [photos, setPhotos] = useState<PhotoEntry[]>([]);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [bookingNumber, setBookingNumber] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);

  // Redirect to sign-in if not logged in
  useEffect(() => {
    if (user === null) return; // still loading
    if (!user && providerId) {
      router.push(`/auth/signin?redirect=/book/${providerId}`);
    }
  }, [user, router, providerId]);

  // Pre-fill location when profile loads
  useEffect(() => {
    if (profile?.lga_name && !location) {
      setLocation(profile.lga_name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.lga_name]);

  // Fetch provider + services
  useEffect(() => {
    if (!providerId) return;

    (async () => {
      setLoadingPage(true);
      const { data: prov, error } = await db
        .from('providers')
        .select('*')
        .eq('id', providerId)
        .single();

      if (error || !prov) {
        toast.error('Provider not found');
        router.push('/');
        return;
      }

      const [{ data: profileData }, { data: servicesData }] = await Promise.all([
        db
          .from('profiles')
          .select('full_name, avatar_url, lat, lng, lga_name, is_verified')
          .eq('id', providerId)
          .single(),
        db
          .from('provider_services')
          .select('id, name, description, price, price_type')
          .eq('provider_id', providerId)
          .order('price', { ascending: true }),
      ]);

      setProvider({ ...(prov as any), profile: profileData || null });
      setServices((servicesData as ProviderService[]) || []);
      setLoadingPage(false);
    })();
  }, [providerId, router]);

  // Capture GPS silently
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
      );
    }
  }, []);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? null,
    [services, selectedServiceId],
  );

  const lowestPrice = useMemo(() => {
    const priced = services.filter((s) => s.price != null && s.price > 0);
    if (!priced.length) return null;
    return priced.reduce((min, s) => ((s.price ?? 0) < (min.price ?? 0) ? s : min), priced[0]);
  }, [services]);

  const priceLine = useMemo(() => {
    if (selectedService) {
      return formatPrice(selectedService.price, selectedService.price_type) || 'Contact for pricing';
    }
    if (lowestPrice) {
      return `From ${formatPrice(lowestPrice.price, lowestPrice.price_type)}`;
    }
    return '';
  }, [selectedService, lowestPrice]);

  const providerName = provider?.business_name || provider?.profile?.full_name || 'Provider';
  const trade = titleCase(provider?.selected_category_slug);
  const rating = Number(provider?.cached_avg_rating ?? 0);
  const reviewCount = Number(provider?.cached_review_count ?? 0);
  const isVerified = !!provider?.profile?.is_verified;
  const isAvailable = provider?.status === 'available';

  // ─── Photos ───────────────────────────────────────────────────────
  const handlePhotosSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const remaining = MAX_PHOTOS - photos.length;
    const picked = Array.from(files).slice(0, remaining);
    const next: PhotoEntry[] = picked.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setPhotos((prev) => [...prev, ...next]);
    e.target.value = '';
  };

  const removePhoto = (idx: number) => {
    setPhotos((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  // ─── Message provider (no-services empty state) ────────────────────
  const handleMessageProvider = async () => {
    if (!user || !providerId) {
      router.push('/auth/signin');
      return;
    }
    const { data: existing } = await db
      .from('threads')
      .select('id')
      .or(`and(provider_id.eq.${providerId},customer_id.eq.${user.id}),and(provider_id.eq.${user.id},customer_id.eq.${providerId})`)
      .limit(1)
      .maybeSingle();
    if (existing?.id) {
      router.push(`/customer/messages/${existing.id}`);
      return;
    }
    const { data: created, error } = await db
      .from('threads')
      .insert({
        provider_id: providerId,
        customer_id: user.id,
        created_by: user.id,
        last_message_at: new Date().toISOString(),
      })
      .select('id')
      .single();
    if (error || !created) {
      toast.error('Could not open conversation');
      return;
    }
    router.push(`/customer/messages/${created.id}`);
  };

  // ─── Step validation ───────────────────────────────────────────────
  const validateStep0 = (): boolean => {
    if (!selectedServiceId) {
      toast.error('Please select a service');
      return false;
    }
    if (bookingMode === 'scheduled') {
      const chosen = new Date(`${bookingDate}T${bookingTime}`);
      if (isNaN(chosen.getTime()) || chosen.getTime() < Date.now() - 60000) {
        toast.error('Please pick a date and time in the future');
        return false;
      }
    }
    return true;
  };

  const validateStep1 = (): boolean => {
    if (!location.trim()) {
      toast.error('Please enter your address or area');
      return false;
    }
    return true;
  };

  const goNext = () => {
    if (step === 0) {
      if (!validateStep0()) return;
      setStep(1);
    } else if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
    } else if (step === 2) {
      handleSubmit();
    }
  };

  const goBack = () => {
    if (step > 0) setStep(step - 1);
    else router.back();
  };

  // ─── Submit ────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!user) {
      toast.error('Please sign in to book');
      return;
    }
    if (!selectedService) {
      toast.error('Please select a service');
      return;
    }
    if (!location.trim()) {
      toast.error('Please enter your address or area');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Upload photos
      const uploaded: { url: string; takenLive: boolean }[] = [];
      for (let i = 0; i < photos.length; i++) {
        const p = photos[i];
        try {
          const compressed = await compressImage(p.file);
          const path = `${user.id}/booking-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}.jpg`;
          const formData = new FormData();
          formData.append('file', compressed);
          formData.append('bucket', 'bookings');
          formData.append('path', path);
          const res = await fetch('/api/upload', { method: 'POST', body: formData });
          if (!res.ok) {
            let msg = 'Photo upload failed';
            try {
              const errData = await res.json();
              msg = errData?.error || msg;
            } catch {}
            throw new Error(msg);
          }
          const { url } = await res.json();
          uploaded.push({ url, takenLive: false });
        } catch (photoErr: any) {
          toast.error(photoErr?.message || 'Photo upload failed');
          setSubmitting(false);
          return;
        }
      }

      // 2. VPN check (best effort)
      let vpnDetected = false;
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        const ipRes = await fetch('https://ipapi.co/json/', { signal: controller.signal });
        clearTimeout(timeoutId);
        const ipData = await ipRes.json();
        vpnDetected = ipData?.proxy === true || ipData?.hosting === true || false;
      } catch {}

      // 3. Insert booking
      const receiptToken = crypto.randomUUID();
      const isImmediate = bookingMode === 'immediate';
      const expiresAt = isImmediate
        ? new Date(Date.now() + 5 * 60 * 1000).toISOString()
        : null;
      const firstPhoto = uploaded[0] ?? null;

      const { data: inserted, error } = await db
        .from('bookings')
        .insert({
          customer_id: user.id,
          provider_id: providerId,
          service_name: selectedService.name,
          booking_date: isImmediate ? null : bookingDate,
          booking_time: isImmediate ? null : bookingTime,
          duration_minutes: 60,
          location: location.trim(),
          special_instructions: instructions.trim() || null,
          status: 'pending',
          acquisition_mode: bookingMode,
          expires_at: expiresAt,
          customer_gps_lat: gpsCoords?.lat ?? null,
          customer_gps_lng: gpsCoords?.lng ?? null,
          vpn_detected: vpnDetected,
          receipt_token: receiptToken,
          photo_url: firstPhoto?.url ?? null,
          photo_taken_live: false,
        })
        .select('id, booking_number')
        .single();

      if (error) throw error;

      // 4. Insert attachments
      if (inserted?.id && uploaded.length > 0) {
        try {
          await db.from('booking_attachments').insert(
            uploaded.map((u) => ({
              booking_id: inserted.id,
              url: u.url,
              taken_live: false,
            })),
          );
        } catch (err) {
          console.warn('booking_attachments insert failed:', err);
        }
      }

      // 5. Fire-and-forget notifications (emails + push)
      (async () => {
        try {
          const { data: providerProfile } = await db
            .from('profiles')
            .select('email, fcm_token')
            .eq('id', providerId)
            .single();
          const prov = providerProfile as any;

          if (prov?.email) {
            await sendEmail(
              prov.email,
              `New Request – ${selectedService.name}`,
              providerNewBookingEmail({
                serviceName: selectedService.name,
                bookingDate: isImmediate ? 'ASAP' : bookingDate,
                bookingTime: isImmediate ? 'Now' : bookingTime,
                location: location,
              }),
            );
          }
          if (prov?.fcm_token) {
            await sendPushNotification(
              prov.fcm_token,
              isImmediate ? '🔥 New Hire Request' : 'New Booking Request',
              isImmediate
                ? `${selectedService.name} — Needed ASAP`
                : `${selectedService.name} — ${bookingDate} at ${bookingTime}`,
            );
          }
          if (user.email) {
            await sendEmail(
              user.email,
              `Booking Submitted – ${selectedService.name}`,
              customerBookingConfirmationEmail({
                providerName,
                serviceName: selectedService.name,
                bookingDate: isImmediate ? 'ASAP' : bookingDate,
                bookingTime: isImmediate ? 'Now' : bookingTime,
                location: location,
              }),
            );
          }
          const { data: customerProfile } = await db
            .from('profiles')
            .select('fcm_token')
            .eq('id', user.id)
            .single();
          const cust = customerProfile as any;
          if (cust?.fcm_token) {
            await sendPushNotification(
              cust.fcm_token,
              'Request Submitted',
              `Your request for ${selectedService.name} has been sent to ${providerName}.`,
            );
          }
        } catch (err) {
          console.error('Background notification failed:', err);
        }
      })();

      toast.success(isImmediate ? 'Hire request sent!' : 'Booking request sent!');
      setBookingNumber(inserted?.booking_number ?? null);
      setBookingId(inserted?.id ?? null);
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error: any) {
      toast.error(error?.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Loading / Not found ───────────────────────────────────────────
  if (loadingPage) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
      </div>
    );
  }

  if (!provider) return null;

  // ─── No services empty state (Option B parity) ─────────────────────
  if (services.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8">
        <BrandHeader onBack={() => router.back()} onHome={() => router.push('/')} />
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center mt-4">
          <div className="mx-auto w-24 h-24 rounded-full bg-primary-50 flex items-center justify-center mb-4">
            <Tag className="h-11 w-11 text-primary-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">No services listed yet</h1>
          <p className="text-gray-500 mb-6 max-w-md mx-auto leading-relaxed">
            {providerName} hasn&apos;t added any services to their profile yet. You can message them
            directly to ask about pricing and availability.
          </p>
          <button
            onClick={handleMessageProvider}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-primary-600 text-white font-bold text-base hover:bg-primary-700 transition-colors"
          >
            <MessageCircle className="h-5 w-5" /> Message {providerName}
          </button>
          <button
            onClick={() => router.back()}
            className="w-full mt-3 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full border-2 border-primary-600 bg-white text-primary-600 font-bold text-base hover:bg-primary-50 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" /> Back
          </button>
        </div>
      </div>
    );
  }

  const isImmediate = bookingMode === 'immediate';
  const whenDisplay = isImmediate
    ? 'As soon as possible'
    : `${format(new Date(bookingDate), 'EEE, d MMM yyyy')} · ${bookingTime}`;

  return (
    <div className="max-w-2xl mx-auto px-4 pb-10">
      <BrandHeader onBack={goBack} onHome={() => router.push('/')} />

      {/* 4-step progress */}
      <div className="flex items-start pt-2 pb-6">
        {STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          const prevDone = i > 0 && i - 1 < step;
          const nextDone = i < STEPS.length - 1 && i < step;
          return (
            <div key={s.key} className="flex-1 flex flex-col items-center relative">
              {i > 0 && (
                <div
                  className={cn(
                    'absolute top-[18px] left-0 right-1/2 h-0.5',
                    prevDone ? 'bg-primary-600' : 'bg-gray-200',
                  )}
                />
              )}
              {i < STEPS.length - 1 && (
                <div
                  className={cn(
                    'absolute top-[18px] left-1/2 right-0 h-0.5',
                    nextDone ? 'bg-primary-600' : 'bg-gray-200',
                  )}
                />
              )}
              <div
                className={cn(
                  'relative z-10 w-9 h-9 rounded-full flex items-center justify-center',
                  done || active ? 'bg-primary-600' : 'bg-gray-300',
                )}
              >
                {done ? (
                  <Check className="h-5 w-5 text-white" strokeWidth={3} />
                ) : (
                  <span className="text-sm font-bold text-white">{i + 1}</span>
                )}
              </div>
              <span
                className={cn(
                  'text-[11px] sm:text-xs mt-1.5 font-medium text-center',
                  done || active ? 'text-gray-900 font-semibold' : 'text-gray-400',
                )}
              >
                {s.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* ═══ STEP 0: SERVICE ═══ */}
      {step === 0 && (
        <>
          <h1 className="text-2xl font-bold text-gray-900">Tell us what you need</h1>
          <p className="text-sm text-gray-500 mt-1 mb-5">Select your service and describe the job.</p>

          {/* Provider card */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4 flex items-center gap-3">
            <div className="relative flex-shrink-0">
              {provider.profile?.avatar_url ? (
                <img src={provider.profile.avatar_url} alt={providerName} className="w-14 h-14 rounded-full object-cover" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-primary-50 flex items-center justify-center text-primary-600 font-bold text-xl">
                  {providerName[0]}
                </div>
              )}
              {isVerified && (
                <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-primary-600 border-2 border-white flex items-center justify-center">
                  <Check className="h-3 w-3 text-white" strokeWidth={4} />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 text-base truncate">{providerName}</p>
              {trade && <p className="text-sm text-gray-500">{trade}</p>}
              <div className="flex items-center gap-1 mt-1">
                <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500" />
                <span className="text-sm font-semibold text-gray-900">{rating.toFixed(1)}</span>
                <span className="text-xs text-gray-500">({reviewCount} reviews)</span>
              </div>
            </div>
            {isVerified && (
              <span className="hidden sm:inline-flex items-center gap-1 bg-primary-50 text-primary-600 text-xs font-bold px-2.5 py-1 rounded-full flex-shrink-0">
                <ShieldCheck className="h-3.5 w-3.5" /> Verified Pro
              </span>
            )}
          </div>

          {!isAvailable && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 flex items-start gap-2">
              <Info className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800">
                {providerName} is currently away. You can still send a request — they may respond later.
              </p>
            </div>
          )}

          {/* Select Your Service */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center">
                <Tag className="h-4 w-4 text-primary-600" />
              </div>
              <div>
                <p className="font-bold text-gray-900 text-sm">Select Your Service</p>
                <p className="text-xs text-gray-500">Choose the exact service you need.</p>
              </div>
            </div>
            <div className="relative">
              <select
                value={selectedServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                className="w-full appearance-none border border-gray-200 rounded-xl px-4 py-3 pr-10 text-base bg-white text-gray-900 font-semibold focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="">Select a service…</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.price != null && s.price > 0 ? ` — ${formatPrice(s.price, s.price_type)}` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
            </div>
          </div>

          {/* When do you need it */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center">
                <Calendar className="h-4 w-4 text-primary-600" />
              </div>
              <p className="font-bold text-gray-900 text-sm">When do you need it?</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBookingMode('immediate')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl text-sm font-bold border transition-colors',
                  bookingMode === 'immediate'
                    ? 'bg-primary-600 text-white border-primary-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300',
                )}
              >
                <Zap className="h-4 w-4" /> Right Now
              </button>
              <button
                type="button"
                onClick={() => setBookingMode('scheduled')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl text-sm font-bold border transition-colors',
                  bookingMode === 'scheduled'
                    ? 'bg-primary-600 text-white border-primary-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300',
                )}
              >
                <Calendar className="h-4 w-4" /> Schedule for Later
              </button>
            </div>
            {bookingMode === 'scheduled' && (
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    min={format(new Date(), 'yyyy-MM-dd')}
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={bookingTime}
                    onChange={(e) => setBookingTime(e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Describe the problem */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center">
                <FileText className="h-4 w-4 text-primary-600" />
              </div>
              <div>
                <p className="font-bold text-gray-900 text-sm">Describe the Problem</p>
                <p className="text-xs text-gray-500">Tell the provider what the issue is.</p>
              </div>
            </div>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value.slice(0, 200))}
              maxLength={200}
              rows={3}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
              placeholder="e.g. My kitchen sink is leaking…"
            />
            <p className="text-right text-xs text-gray-400 mt-1">{instructions.length}/200</p>
          </div>

          {/* Add Photos */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center">
                <Camera className="h-4 w-4 text-primary-600" />
              </div>
              <div>
                <p className="font-bold text-gray-900 text-sm">Add Photos (Optional)</p>
                <p className="text-xs text-gray-500">
                  Up to {MAX_PHOTOS} photos · {photos.length} added
                </p>
              </div>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-2 gap-2 mb-3">
                {photos.map((p, i) => (
                  <div key={i} className="relative aspect-[4/3] rounded-lg overflow-hidden bg-gray-100">
                    <img src={p.previewUrl} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removePhoto(i)}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center"
                      aria-label="Remove photo"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    <span className="absolute bottom-1.5 left-1.5 bg-primary-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      Uploaded
                    </span>
                  </div>
                ))}
              </div>
            )}

            {photos.length < MAX_PHOTOS && (
              <label className="flex items-center justify-center gap-2 border-2 border-dashed border-primary-300 rounded-xl py-4 px-3 cursor-pointer hover:bg-primary-50/40 transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotosSelected}
                  className="hidden"
                />
                <ImageIcon className="h-5 w-5 text-primary-600" />
                <span className="text-sm font-bold text-primary-600">
                  {photos.length === 0 ? 'Add Photos' : 'Add more photos'}
                </span>
              </label>
            )}
          </div>

          {/* Starting price */}
          {priceLine && (
            <div className="bg-primary-50 rounded-2xl p-4 mb-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center flex-shrink-0">
                <Tag className="h-5 w-5 text-primary-600" />
              </div>
              <div>
                <p className="text-xs font-bold text-green-700 uppercase tracking-wide">
                  Provider&apos;s Starting Price
                </p>
                <p className="text-lg font-bold text-primary-600 mt-0.5">{priceLine}</p>
              </div>
            </div>
          )}

          {/* Continue */}
          <button
            type="button"
            onClick={goNext}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-full bg-primary-600 text-white text-base font-bold hover:bg-primary-700 transition-colors shadow-sm"
          >
            Continue <ArrowRight className="h-5 w-5" />
          </button>
        </>
      )}

      {/* ═══ STEP 1: LOCATION ═══ */}
      {step === 1 && (
        <>
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-full bg-primary-50 flex items-center justify-center">
              <MapPin className="h-6 w-6 text-primary-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Set Your Location</h1>
              <p className="text-sm text-gray-500 mt-0.5">Where do you need the service?</p>
            </div>
          </div>

          {gpsCoords ? (
            <div className="bg-green-50 border border-green-200 rounded-xl p-3 mb-4 flex items-center gap-2">
              <Check className="h-4 w-4 text-primary-600 flex-shrink-0" />
              <p className="text-sm font-semibold text-green-700">
                Location Confirmed! Your selected pin is where the service provider should come.
              </p>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 flex items-center gap-2">
              <Info className="h-4 w-4 text-amber-600 flex-shrink-0" />
              <p className="text-sm font-semibold text-amber-800">
                Location not captured. Bookings without GPS are harder to trace.
              </p>
            </div>
          )}

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
            <label className="block text-sm font-bold text-gray-900 mb-1.5">
              Your address or area *
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-base text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="e.g., 12 Adeola Street, Surulere"
            />
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-6">
            <label className="block text-sm font-bold text-gray-900 mb-1.5">
              Add a Note (Optional)
            </label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value.slice(0, 200))}
              maxLength={200}
              rows={3}
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
              placeholder="e.g. Near the main gate…"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={goBack}
              className="flex-shrink-0 inline-flex items-center justify-center gap-1.5 px-6 py-4 rounded-full border-2 border-primary-600 bg-white text-primary-600 text-base font-bold hover:bg-primary-50 transition-colors"
            >
              <ArrowLeft className="h-5 w-5" /> Back
            </button>
            <button
              type="button"
              onClick={goNext}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-4 rounded-full bg-primary-600 text-white text-base font-bold hover:bg-primary-700 transition-colors shadow-sm"
            >
              Continue <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </>
      )}

      {/* ═══ STEP 2: REVIEW ═══ */}
      {step === 2 && (
        <>
          <h1 className="text-2xl font-bold text-gray-900">Review Your Booking</h1>
          <p className="text-sm text-gray-500 mt-1 mb-5">Please confirm the details below.</p>

          {/* Provider card */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4 flex items-center gap-3">
            <div className="relative flex-shrink-0">
              {provider.profile?.avatar_url ? (
                <img src={provider.profile.avatar_url} alt={providerName} className="w-14 h-14 rounded-full object-cover" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-primary-50 flex items-center justify-center text-primary-600 font-bold text-xl">
                  {providerName[0]}
                </div>
              )}
              {isVerified && (
                <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-primary-600 border-2 border-white flex items-center justify-center">
                  <Check className="h-3 w-3 text-white" strokeWidth={4} />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 text-base truncate">{providerName}</p>
              {trade && <p className="text-sm text-gray-500">{trade}</p>}
              <div className="flex items-center gap-1 mt-1">
                <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500" />
                <span className="text-sm font-semibold text-gray-900">{rating.toFixed(1)}</span>
                <span className="text-xs text-gray-500">({reviewCount} reviews)</span>
              </div>
            </div>
          </div>

          {/* Details grid */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">
                  Service
                </p>
                <p className="text-sm font-bold text-gray-900">{selectedService?.name || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">
                  Service Time
                </p>
                <p className="text-sm font-bold text-gray-900">
                  {isImmediate ? 'ASAP' : whenDisplay}
                </p>
              </div>
            </div>
            <div className="h-px bg-gray-100 my-4" />
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">
                  Starting Price / Offer
                </p>
                <p className="text-sm font-bold text-gray-900">
                  {selectedService ? formatPrice(selectedService.price, selectedService.price_type) || 'Contact' : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">
                  Schedule
                </p>
                <p className="text-sm font-bold text-gray-900">
                  {isImmediate ? 'Right Now' : 'Scheduled'}
                </p>
              </div>
            </div>
          </div>

          {instructions.trim() && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">
                Problem Description
              </p>
              <p className="text-sm text-gray-900 leading-relaxed whitespace-pre-wrap">
                {instructions}
              </p>
            </div>
          )}

          {photos.length > 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">
                Photos ({photos.length})
              </p>
              <div className="grid grid-cols-2 gap-2">
                {photos.map((p, i) => (
                  <img
                    key={i}
                    src={p.previewUrl}
                    alt={`Photo ${i + 1}`}
                    className="w-full aspect-[4/3] object-cover rounded-lg bg-gray-100"
                  />
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">
              Location
            </p>
            <p className="text-sm font-bold text-gray-900">{location || '—'}</p>
          </div>

          <div className="bg-primary-50 rounded-2xl p-4 mb-6 flex items-start gap-2">
            <Info className="h-5 w-5 text-primary-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-gray-700 leading-relaxed">
              <strong>Pay only after the provider arrives.</strong> Never send transport money upfront.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={goBack}
              disabled={submitting}
              className="flex-shrink-0 inline-flex items-center justify-center gap-1.5 px-6 py-4 rounded-full border-2 border-primary-600 bg-white text-primary-600 text-base font-bold hover:bg-primary-50 transition-colors disabled:opacity-50"
            >
              <ArrowLeft className="h-5 w-5" /> Back
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-4 rounded-full bg-primary-600 text-white text-base font-bold hover:bg-primary-700 transition-colors shadow-sm disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Confirming...
                </>
              ) : (
                <>
                  <Check className="h-5 w-5" /> Confirm Booking
                </>
              )}
            </button>
          </div>
        </>
      )}

      {/* ═══ STEP 3: SUCCESS ═══ */}
      {step === 3 && (
        <>
          <div className="text-center pt-4">
            <div className="relative inline-flex items-center justify-center w-28 h-28 mb-5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-green-200 opacity-70 animate-ping" />
              <span className="relative inline-flex rounded-full h-24 w-24 bg-primary-600 items-center justify-center">
                <Clock className="h-11 w-11 text-white" />
              </span>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Booking Request Sent!</h1>
            <p className="text-base text-gray-500 max-w-md mx-auto leading-relaxed mb-6">
              Your request has been submitted. Please wait while the provider reviews your booking.
            </p>

            {bookingNumber && (
              <div className="bg-primary-50 rounded-xl px-4 py-3 inline-flex items-center gap-2 mb-5">
                <FileText className="h-4 w-4 text-primary-600" />
                <div className="text-left">
                  <p className="text-[10px] font-bold text-green-700 uppercase tracking-wide">
                    Booking Reference
                  </p>
                  <p className="text-sm font-bold text-primary-600">#{bookingNumber}</p>
                </div>
              </div>
            )}
          </div>

          {/* Provider card */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4 flex items-center gap-3">
            <div className="relative flex-shrink-0">
              {provider.profile?.avatar_url ? (
                <img src={provider.profile.avatar_url} alt={providerName} className="w-14 h-14 rounded-full object-cover" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-primary-50 flex items-center justify-center text-primary-600 font-bold text-xl">
                  {providerName[0]}
                </div>
              )}
              {isVerified && (
                <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-primary-600 border-2 border-white flex items-center justify-center">
                  <Check className="h-3 w-3 text-white" strokeWidth={4} />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 text-base truncate">{providerName}</p>
              {trade && <p className="text-sm text-gray-500">{trade}</p>}
              <div className="flex items-center gap-1 mt-1">
                <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500" />
                <span className="text-sm font-semibold text-gray-900">{rating.toFixed(1)}</span>
                <span className="text-xs text-gray-500">({reviewCount} reviews)</span>
              </div>
            </div>
          </div>

          {/* Details */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
            <div className="flex items-center gap-3 py-2">
              <div className="w-8 h-8 rounded-full bg-primary-50 flex items-center justify-center flex-shrink-0">
                <Tag className="h-4 w-4 text-primary-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Service</p>
                <p className="text-sm font-bold text-gray-900 truncate">{selectedService?.name || '—'}</p>
              </div>
            </div>
            <div className="h-px bg-gray-100" />
            <div className="flex items-center gap-3 py-2">
              <div className="w-8 h-8 rounded-full bg-primary-50 flex items-center justify-center flex-shrink-0">
                <Calendar className="h-4 w-4 text-primary-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">When</p>
                <p className="text-sm font-bold text-gray-900">{whenDisplay}</p>
              </div>
            </div>
            <div className="h-px bg-gray-100" />
            <div className="flex items-center gap-3 py-2">
              <div className="w-8 h-8 rounded-full bg-primary-50 flex items-center justify-center flex-shrink-0">
                <MapPin className="h-4 w-4 text-primary-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Location</p>
                <p className="text-sm font-bold text-gray-900">{location || '—'}</p>
              </div>
            </div>
          </div>

          {photos.length > 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-2">
                Attached Photos ({photos.length})
              </p>
              <div className="grid grid-cols-2 gap-2">
                {photos.map((p, i) => (
                  <div key={i} className="relative aspect-[4/3] rounded-lg overflow-hidden bg-gray-100">
                    <img src={p.previewUrl} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                    <span className="absolute bottom-1.5 left-1.5 bg-primary-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      Uploaded
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-primary-50 rounded-2xl p-4 mb-6 flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center flex-shrink-0">
              <Info className="h-4 w-4 text-primary-600" />
            </div>
            <p className="text-sm text-gray-700 font-medium">
              You&apos;ll be notified as soon as the provider responds.
            </p>
          </div>

          <button
            type="button"
            onClick={() => router.push('/customer/bookings')}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-full bg-primary-600 text-white text-base font-bold hover:bg-primary-700 transition-colors shadow-sm mb-3"
          >
            View my bookings
          </button>
          <button
            type="button"
            onClick={() => router.push('/')}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-full border-2 border-primary-600 bg-white text-primary-600 text-base font-bold hover:bg-primary-50 transition-colors"
          >
            <Home className="h-5 w-5" /> Back to Home
          </button>
        </>
      )}
    </div>
  );
}

// ─── Brand header (Nimart logo + back + home) ────────────────────────
function BrandHeader({ onBack, onHome }: { onBack: () => void; onHome: () => void }) {
  return (
    <div className="flex items-center justify-between py-3">
      <button
        type="button"
        onClick={onBack}
        className="w-10 h-10 rounded-full flex items-center justify-center text-primary-600 hover:bg-primary-50 transition-colors"
        aria-label="Back"
      >
        <ArrowLeft className="h-6 w-6" />
      </button>
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-md bg-primary-600 flex items-center justify-center">
          <span className="text-white font-black text-lg leading-none">N</span>
        </div>
        <span className="text-xl sm:text-2xl font-extrabold text-primary-600 tracking-tight">
          Nimart
        </span>
      </div>
      <button
        type="button"
        onClick={onHome}
        className="w-10 h-10 rounded-full flex items-center justify-center text-primary-600 hover:bg-primary-50 transition-colors"
        aria-label="Home"
      >
        <Home className="h-6 w-6" />
      </button>
    </div>
  );
}