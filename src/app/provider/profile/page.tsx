// src/app/provider/profile/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { db } from '@/lib/supabase-any';
import { SetPasswordForm } from '@/components/profile/SetPasswordForm';
import { LocationPickerModal } from '@/components/provider/LocationPickerModal';
import toast from 'react-hot-toast';
import {
  User, Phone, Store, FileText, Save, Camera, AlertCircle,
  Home, Landmark, Image, Languages, GraduationCap, Calendar,
  CheckCircle, Loader2, MapPin, Search, ArrowRight, Briefcase
} from 'lucide-react';

export default function ProviderProfile() {
  const router = useRouter();
  const { user, profile, updateProfile, refreshProfile } = useAuth();

  // --- Setup-filled fields (read-only) ---
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [addressArea, setAddressArea] = useState('');
  const [fullName, setFullName] = useState('');
  const [description, setDescription] = useState('');
  const [initialDescription, setInitialDescription] = useState('');
  const [lgaName, setLgaName] = useState('');
  const [stateName, setStateName] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);

  // --- Profile-specific fields (editable) ---
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverPhoto, setCoverPhoto] = useState<string | null>(null);
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [education, setEducation] = useState('');
  const [languages, setLanguages] = useState('');
  const [experienceYears, setExperienceYears] = useState('');

  // --- UI states ---
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingDescription, setSavingDescription] = useState(false);
  const [savingAdditional, setSavingAdditional] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [initialDataLoaded, setInitialDataLoaded] = useState(false);
  const [isSetupComplete, setIsSetupComplete] = useState(true);

  // --- Location change modal & cooldown ---
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [locationStatus, setLocationStatus] = useState<any>(null);
  const [cooldownTimer, setCooldownTimer] = useState<string>('');
  const [changingLocation, setChangingLocation] = useState(false);

  const [hasPassword, setHasPassword] = useState(false);

  // --- Detect if user signed up with Google ---
  const isGoogleUser = user?.app_metadata?.provider === 'google' || user?.app_metadata?.providers?.includes('google');

  // --- Helper: fetch location change status ---
  const fetchLocationStatus = async () => {
    if (!user) return;
    const { data, error } = await db.rpc('get_location_change_status', { p_provider_id: user.id });
    if (error) console.error(error);
    else setLocationStatus(data);
  };

  // --- Fetch provider data on mount ---
  useEffect(() => {
    if (!user) return;

    const fetchData = async () => {
      const [providerRes, profileRes] = await Promise.all([
        db.from('providers').select('business_name, description').eq('id', user.id).single(),
        db.from('profiles').select('*').eq('id', user.id).single(),
      ]);

      const providerData = providerRes.data;
      const profileData = profileRes.data;

      if (providerData) {
        setBusinessName((providerData as any).business_name || '');
        const desc = (providerData as any).description || '';
        setDescription(desc);
        setInitialDescription(desc);
      }

      if (profileData) {
        const p = profileData as any;
        setFullName(p.full_name || '');
        setPhone(p.phone || '');
        setStreetAddress(p.street_address || '');
        setLandmark(p.landmark || '');
        setAddressArea(p.address_area || '');
        setAvatarUrl(p.avatar_url);
        setCoverPhoto(p.cover_photo);
        setGender(p.gender || '');
        setAge(p.age ? String(p.age) : '');
        setEducation(p.education || '');
        setLanguages(p.languages || '');
        setExperienceYears(p.experience_years ? String(p.experience_years) : '');
        setLgaName(p.lga_name || '');
        setLat(p.lat);
        setLng(p.lng);
        setHasPassword(p.has_password || false);

        if (p.lga_id && !p.state_name) {
          const { data: lgaInfo } = await db.from('lga_centers').select('state_name').eq('lga_id', p.lga_id).single();
          if (lgaInfo) setStateName((lgaInfo as any).state_name);
        } else {
          setStateName(p.state_name || '');
        }
      }

      if (!providerData?.business_name || !profileData?.lga_id || !profileData?.street_address) {
        setIsSetupComplete(false);
      }

      setInitialDataLoaded(true);
    };

    fetchData();
    fetchLocationStatus();
  }, [user]);

  // --- Cooldown timer effect ---
  useEffect(() => {
    if (!locationStatus || locationStatus.free_available) {
      setCooldownTimer('');
      return;
    }
    const interval = setInterval(() => {
      const nextDate = new Date(locationStatus.next_free_date);
      const now = new Date();
      const diff = nextDate.getTime() - now.getTime();
      if (diff <= 0) {
        setCooldownTimer('Available now');
        fetchLocationStatus();
        clearInterval(interval);
      } else {
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % 86400000) / 3600000);
        setCooldownTimer(`${days}d ${hours}h`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [locationStatus]);

  // --- Avatar upload (UPDATED FOR CLOUDFLARE) ---
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingAvatar(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/avatar-${Date.now()}.${fileExt}`;

      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', 'avatars');
      formData.append('path', fileName);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Upload failed');
      }

      const { url: newAvatarUrl } = await res.json();

      await updateProfile({ avatar_url: newAvatarUrl });
      setAvatarUrl(newAvatarUrl);
      toast.success('Profile picture uploaded');
    } catch (error: any) {
      toast.error('Upload failed: ' + error.message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  // --- Cover photo upload (UPDATED FOR CLOUDFLARE) ---
  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingCover(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/cover-${Date.now()}.${fileExt}`;

      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', 'avatars'); // still uses avatars bucket
      formData.append('path', fileName);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Upload failed');
      }

      const { url: newCoverUrl } = await res.json();

      await updateProfile({ cover_photo: newCoverUrl });
      setCoverPhoto(newCoverUrl);
      toast.success('Cover photo updated');
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setUploadingCover(false);
    }
  };

  // --- Save description ---
  const handleSaveDescription = async () => {
    if (!user) return;
    const trimmed = description.trim();
    if (trimmed === initialDescription.trim()) {
      toast.success('No changes to save');
      return;
    }
    setSavingDescription(true);
    try {
      const { error } = await db.from('providers').update({ description: trimmed || null }).eq('id', user.id);
      if (error) throw error;
      setInitialDescription(trimmed);
      toast.success('Description saved');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save description');
    } finally {
      setSavingDescription(false);
    }
  };

  // --- Save Additional Info ---
  const handleSaveAdditionalInfo = async () => {
    if (!user) return;
    setSavingAdditional(true);
    try {
      const { error } = await db.from('profiles').update({
        gender: gender.trim() || null,
        age: age ? parseInt(age) : null,
        education: education.trim() || null,
        languages: languages.trim() || null,
        experience_years: experienceYears ? parseInt(experienceYears) : null,
      }).eq('id', user.id);
      
      if (error) throw error;
      
      await refreshProfile();
      toast.success('Additional information saved');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save information');
    } finally {
      setSavingAdditional(false);
    }
  };

  // --- Final save (profile completion) ---
  const handleFinalSubmit = async () => {
    if (!avatarUrl) {
      toast.error('Please upload a profile picture before continuing.');
      return;
    }
    // 🔥 GOOGLE USER BYPASS: Only block if they don't have a password AND are not a Google user
    if (!hasPassword && !isGoogleUser) {
      toast.error('Please set a password for your account.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        is_complete: true,
        provider_complete: true,
        is_provider: true,
      });
      await refreshProfile();
      toast.success('Profile completed! Redirecting to dashboard...');
      router.push('/provider/dashboard');
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  // --- Location change handler ---
  const handleLocationChange = async (data: any) => {
    setChangingLocation(true);
    try {
      let rpcName: string;
      let params: any = {
        p_provider_id: user!.id,
        p_new_lat: data.lat,
        p_new_lng: data.lng,
        p_new_lga_id: data.lgaId,
        p_new_lga_name: data.lgaName,
        p_new_address_area: data.area,
      };

      if (locationStatus?.free_available) {
        rpcName = 'change_location_free';
      } else if (locationStatus?.paid_possible) {
        rpcName = 'change_location_paid';
        params.p_cost = 5000;
      } else {
        toast.error('No change option available.');
        return;
      }

      const { data: result, error } = await db.rpc(rpcName, params);
      if (error) throw error;
      if (!result.success) throw new Error(result.error);

      toast.success(rpcName === 'change_location_free' ? 'Location updated (free)' : 'Location updated (5000 Nicoin deducted)');
      await refreshProfile();
      fetchLocationStatus();
      setLgaName(data.lgaName);
      setStateName(data.stateName);
      setAddressArea(data.area);
      setLat(data.lat);
      setLng(data.lng);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setChangingLocation(false);
    }
  };

  if (!initialDataLoaded || !profile) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8 animate-pulse">
        <div className="h-7 bg-gray-200 rounded-md w-64 mb-2" />
        <div className="h-4 bg-gray-200 rounded-md w-96 mb-6" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border p-6">
              <div className="h-5 bg-gray-200 rounded-md w-48 mb-4" />
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i}>
                    <div className="h-3 bg-gray-200 rounded-md w-24 mb-1.5" />
                    <div className="h-10 bg-gray-100 rounded-lg" />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border p-6">
              <div className="h-5 bg-gray-200 rounded-md w-36 mb-4" />
              <div className="flex items-center gap-6">
                <div className="h-24 w-24 bg-gray-200 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-gray-200 rounded-md w-3/4" />
                  <div className="h-3 bg-gray-200 rounded-md w-1/2" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isSetupComplete) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4">
          <p className="text-yellow-700">You haven't completed the basic setup. Please finish it first.</p>
          <Link href="/provider/setup" className="mt-2 inline-block text-primary-600 underline">Go to Setup</Link>
        </div>
      </div>
    );
  }

  // 🔥 GOOGLE USER BYPASS: Don't show warning for password if they are Google user
  const showWarning = !avatarUrl || (!hasPassword && !isGoogleUser);
  const showCustomerPromo = (profile as any)?.customer_complete !== true;
  const descriptionChanged = description.trim() !== initialDescription.trim();

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Complete Your Profile</h1>
      <p className="text-gray-600 mb-6">
        Please upload a profile picture and set a password to activate your account.
      </p>

      {showCustomerPromo && (
        <div className="bg-primary-50 border border-primary-200 rounded-lg p-4 mb-6 flex items-start gap-3">
          <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center">
            <Search className="h-5 w-5 text-primary-600" />
          </div>
          <div className="flex-1">
            <h2 className="text-base font-semibold text-primary-900 mb-1">
              Want to book services?
            </h2>
            <p className="text-sm text-primary-800 mb-3">
              Find trusted providers near you and book a service in minutes.
            </p>
            <Link href="/search" className="inline-flex items-center gap-2 bg-primary-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary-700 transition">
              Browse services <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {showWarning && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-amber-800">Action required</p>
            <ul className="text-sm text-amber-700 mt-1 list-disc list-inside">
              {!avatarUrl && <li>Upload a profile picture (mandatory)</li>}
              {!hasPassword && !isGoogleUser && <li>Set a password for your account</li>}
            </ul>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
          {/* Business Information */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Business Information</h2>
            <div className="space-y-3">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Business Name</label><input type="text" value={businessName} disabled className="w-full px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label><input type="tel" value={phone} disabled className="w-full px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label><input type="text" value={fullName} disabled className="w-full px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Street Address</label><input type="text" value={streetAddress} disabled className="w-full px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Area / Neighbourhood</label><input type="text" value={addressArea} disabled className="w-full px-3 py-2 bg-gray-100 border border-gray-200 rounded-lg" /></div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  About Me (Business Bio)
                  <span className="ml-2 text-xs font-normal text-gray-400">(This appears at the top of your public profile)</span>
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  maxLength={500}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="Short description about you or your skill"
                />
                <div className="flex items-center justify-between mt-2">
                  <p className="text-xs text-gray-400">{description.length}/500</p>
                  <button
                    type="button"
                    onClick={handleSaveDescription}
                    disabled={savingDescription || !descriptionChanged}
                    className="px-4 py-1.5 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 transition"
                  >
                    {savingDescription ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...</> : 'Save Bio'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Service Location */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-primary-600" />
              Service Location
            </h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Current location:</p>
                  <p className="font-medium">{lgaName}, {stateName}</p>
                  <p className="text-sm text-gray-500">{addressArea}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {locationStatus?.free_available ? (
                      <span className="text-green-600">Free change available</span>
                    ) : (
                      <span className="text-amber-600">Next free change in {cooldownTimer}</span>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => setShowLocationPicker(true)}
                  disabled={changingLocation}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm disabled:opacity-50"
                >
                  {changingLocation ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Change Location'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {/* Profile Picture */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Profile Picture *</h2>
            <div className="flex items-center gap-6">
              <div className="relative">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar" className="h-24 w-24 rounded-full object-cover border-2 border-primary-500" />
                ) : (
                  <div className="h-24 w-24 rounded-full bg-primary-100 flex items-center justify-center">
                    <User className="h-12 w-12 text-primary-600" />
                  </div>
                )}
                <label className="absolute bottom-0 right-0 bg-white rounded-full p-1 shadow-md cursor-pointer">
                  {uploadingAvatar ? <Loader2 className="h-5 w-5 text-primary-600 animate-spin" /> : <Camera className="h-5 w-5 text-gray-600" />}
                  <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} disabled={uploadingAvatar} />
                </label>
              </div>
              <div>
                <p className="text-sm text-gray-600">{uploadingAvatar ? 'Uploading...' : 'Click the camera to upload your photo'}</p>
                <p className="text-xs text-gray-500 mt-1">JPG, PNG up to 2MB</p>
              </div>
            </div>
          </div>

          {/* Set Password (Google Users Bypass) */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Account Security</h2>
            {isGoogleUser ? (
              <div className="flex items-center gap-2 text-green-600">
                <CheckCircle className="h-5 w-5" />
                <span className="text-sm font-medium">Signed in with Google (No password needed)</span>
              </div>
            ) : (
              <SetPasswordForm onSuccess={() => setHasPassword(true)} initialCompleted={hasPassword} userId={user?.id} />
            )}
          </div>

          {/* Additional Information */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Additional Information (optional)</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Years of Experience</label>
                <input type="number" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} className="w-full px-3 py-2 border rounded-lg" min={0} max={50} placeholder="e.g. 5" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
                <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3 py-2 border rounded-lg">
                  <option value="">Select</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Age</label><input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="w-full px-3 py-2 border rounded-lg" min={16} max={100} /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Education</label><input type="text" value={education} onChange={(e) => setEducation(e.target.value)} className="w-full px-3 py-2 border rounded-lg" /></div>
              <div className="col-span-2"><label className="block text-sm font-medium text-gray-700 mb-1">Languages</label><input type="text" value={languages} onChange={(e) => setLanguages(e.target.value)} className="w-full px-3 py-2 border rounded-lg" placeholder="e.g. English, Yoruba, Igbo" /></div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={handleSaveAdditionalInfo}
                disabled={savingAdditional}
                className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 flex items-center gap-1.5 transition"
              >
                {savingAdditional ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving...</> : <><Save className="h-4 w-4" /> Save Additional Info</>}
              </button>
            </div>
          </div>

          {/* Cover Photo */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Cover Photo (optional)</h2>
            <div className="relative h-32 bg-gray-100 rounded-lg overflow-hidden">
              {coverPhoto ? <img src={coverPhoto} alt="Cover" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-gray-400"><Image className="h-8 w-8" /></div>}
              <label className="absolute bottom-2 right-2 bg-white rounded-full p-1.5 shadow cursor-pointer">
                {uploadingCover ? <Loader2 className="h-4 w-4 text-primary-600 animate-spin" /> : <Camera className="h-4 w-4 text-gray-600" />}
                <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} disabled={uploadingCover} />
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end mt-6">
        <button
          onClick={handleFinalSubmit}
          disabled={saving || !avatarUrl || (!hasPassword && !isGoogleUser)}
          className="bg-primary-600 text-white px-6 py-3 rounded-lg hover:bg-primary-700 disabled:opacity-50 flex items-center gap-2"
        >
          {saving ? <><Loader2 className="h-5 w-5 animate-spin" /> Saving...</> : <><Save className="h-5 w-5" /> Complete & Go to Dashboard</>}
        </button>
      </div>

      <LocationPickerModal isOpen={showLocationPicker} onClose={() => setShowLocationPicker(false)} onLocationSelected={handleLocationChange} currentLat={lat || 9.0556} currentLng={lng || 7.4914} />
    </div>
  );
}