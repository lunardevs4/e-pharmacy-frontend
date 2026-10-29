import React, { useState, useEffect } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useUIStore } from '@/store/uiStore'
import { AuthApi } from '@/services/auth-api'
import { validateEmail } from '@/utils/validation'
import { normalizeError } from '@/utils/error-handler'
import PasswordStrengthMeter from '@/components/patient/PasswordStrengthMeter'
import LocationSelector from '@/components/LocationSelector'
import { User, Shield, Key, Eye, EyeOff, Save, RefreshCw, CheckCircle, AlertCircle, Camera, Bell } from 'lucide-react'
import { MedicineApi } from '@/services/medicine-api'
import { insuranceApi, InsuranceProvider } from '@/services/insurance-api'

export default function PatientProfile() {
  const { user, updateProfile } = useAuthStore()

  const [name, setName] = useState(user?.name || '')
  const [email, setEmail] = useState(user?.email || '')
  const [phone, setPhone] = useState(user?.phone || '')
  const [nid] = useState(user?.nid || '') // Read-only National ID
  const [insuranceProvider, setInsuranceProvider] = useState(user?.insuranceProvider || 'None')
  const [providers, setProviders] = useState<InsuranceProvider[]>([])
  const [providersLoading, setProvidersLoading] = useState(false)

  const [province, setProvince] = useState(user?.province || '')
  const [district, setDistrict] = useState(user?.district || '')
  const [sector, setSector] = useState(user?.sector || '')
  const [cell, setCell] = useState(user?.cell || '')
  const [village, setVillage] = useState(user?.village || '')
  
  const [emergencyContact, setEmergencyContact] = useState(user?.emergencyContact || '')
  const [preferredPharmacy, setPreferredPharmacy] = useState(user?.preferredPharmacy || '')
  const [medicalNotes, setMedicalNotes] = useState(user?.medicalNotes || '')
  const [profilePhoto, setProfilePhoto] = useState(user?.profilePhoto || '')

  const [currentPass, setCurrentPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  
  const [profileLoading, setProfileLoading] = useState(false)
  const [securityLoading, setSecurityLoading] = useState(false)
  const [emailPreferences, setEmailPreferences] = useState({ reminders: true, lowStock: true, reservations: false, billing: false, system: false })
  const [emailPreferencesLoading, setEmailPreferencesLoading] = useState(false)
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({})
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    MedicineApi.getEmailNotificationPreferences()
      .then((preferences) => setEmailPreferences((current) => ({ ...current, ...preferences })))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    setProvidersLoading(true)
    insuranceApi.getProviders()
      .then((data) => {
        if (Array.isArray(data)) {
          setProviders(data.filter((p: any) => p.isActive !== false && p.status !== 'INACTIVE'))
        }
      })
      .catch(() => {})
      .finally(() => setProvidersLoading(false))
  }, [])

  useEffect(() => {
    if (user?.insuranceProvider && user.insuranceProvider !== 'None') {
      const matched = providers.find(
        (p) => p.code === user.insuranceProvider || p.name === user.insuranceProvider
      )
      setInsuranceProvider(matched ? (matched.code || matched.name) : user.insuranceProvider)
    } else if (user?.insuranceProvider === 'None' || !user?.insuranceProvider) {
      setInsuranceProvider('None')
    }
  }, [user?.insuranceProvider, providers])

  const handleEmailPreferences = async (key: keyof typeof emailPreferences) => {
    const updated = { ...emailPreferences, [key]: !emailPreferences[key] }
    setEmailPreferences(updated)
    setEmailPreferencesLoading(true)
    try {
      await MedicineApi.updateEmailNotificationPreferences(updated)
      triggerToast('success', 'Email notification preferences saved.')
    } catch (err: any) {
      setEmailPreferences(emailPreferences)
      const normalized = normalizeError(err)
      triggerToast('error', normalized.message || 'Failed to save email preferences.')
    } finally {
      setEmailPreferencesLoading(false)
    }
  }

  const normalizedCurrentInsurance = (user?.insuranceProvider && user.insuranceProvider !== 'None') ? user.insuranceProvider : 'None'
  const normalizedSelectedInsurance = (insuranceProvider && insuranceProvider !== 'None') ? insuranceProvider : 'None'
  
  const hasUnsavedChanges = 
    name !== (user?.name || '') ||
    email !== (user?.email || '') ||
    phone !== (user?.phone || '') ||
    normalizedSelectedInsurance !== normalizedCurrentInsurance ||
    province !== (user?.province || '') ||
    district !== (user?.district || '') ||
    sector !== (user?.sector || '') ||
    cell !== (user?.cell || '') ||
    village !== (user?.village || '') ||
    emergencyContact !== (user?.emergencyContact || '') ||
    preferredPharmacy !== (user?.preferredPharmacy || '') ||
    medicalNotes !== (user?.medicalNotes || '') ||
    profilePhoto !== (user?.profilePhoto || '')

  const triggerToast = (type: 'success' | 'error', text: string) => {
    if (type === 'success') {
      useUIStore.getState().successToast('Success', text)
    } else {
      useUIStore.getState().errorToast(new Error(text), 'Error', text)
    }
  }

  const validateProfileForm = () => {
    const errors: Record<string, string> = {}
    if (!name.trim()) {
      errors.name = 'Please enter your full name.'
    }
    const emailValidation = validateEmail(email)
    if (!emailValidation.isValid) {
      errors.email = emailValidation.error || 'Please enter a valid email address.'
    }
    if (!phone.trim()) {
      errors.phone = 'Please enter your phone number.'
    }
    setProfileErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateProfileForm()) return
    if (profileLoading) return
    
    setProfileLoading(true)
    try {
      const updated = await AuthApi.updateProfile(user?.username || 'patient', {
        firstName: name,
        email,
        phone,
        insuranceProvider: insuranceProvider === 'None' ? '' : insuranceProvider,
        province,
        district,
        sector,
        cell,
        village,
        emergencyContact,
        preferredPharmacy,
        medicalNotes
      })
      updateProfile(updated)
      triggerToast('success', 'Profile updated successfully!')
    } catch (err: any) {
      const normalized = normalizeError(err)
      triggerToast('error', normalized.message || 'Failed to update profile.')
    } finally {
      setProfileLoading(false)
    }
  }

  const validatePasswordForm = () => {
    const errors: Record<string, string> = {}
    if (!currentPass) {
      errors.currentPass = 'Please enter your current password.'
    }
    if (!newPass) {
      errors.newPass = 'Please enter a new password.'
    } else if (newPass.length < 8) {
      errors.newPass = 'Password must be at least 8 characters long.'
    }
    if (newPass !== confirmPass) {
      errors.confirmPass = 'New passwords do not match.'
    }
    setPasswordErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validatePasswordForm()) return
    if (securityLoading) return

    setSecurityLoading(true)
    try {
      await AuthApi.changePassword(user?.username || 'patient', currentPass, newPass)
      
      const notKey = 'epharmacy_notifications'
      const rawNot = localStorage.getItem(notKey)
      const list = rawNot ? JSON.parse(rawNot) : []
      const newAlert = {
        id: `not-${Math.random().toString(36).substring(2, 9)}`,
        title: 'Password Changed',
        message: 'Your portal login password was changed successfully.',
        type: 'SECURITY',
        read: false,
        createdAt: new Date().toISOString()
      }
      localStorage.setItem(notKey, JSON.stringify([newAlert, ...list]))

      triggerToast('success', 'Password updated successfully!')
      setCurrentPass('')
      setNewPass('')
      setConfirmPass('')
      setPasswordErrors({})
    } catch (err: any) {
      const normalized = normalizeError(err)
      triggerToast('error', normalized.message || 'Unable to update password. Please check your current password and try again.')
    } finally {
      setSecurityLoading(false)
    }
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0]
      try {
        const res = await AuthApi.uploadProfilePhoto(file)
        setProfilePhoto(res.profilePhoto)
        triggerToast('success', 'Photo pre-loaded successfully! Save profile to persist changes.')
      } catch (err: any) {
        const normalized = normalizeError(err)
        triggerToast('error', normalized.message || 'Failed to upload photo.')
      }
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 relative">
      
      {hasUnsavedChanges && (
        <div className="bg-amber-50 border border-amber-250 text-amber-800 px-4 py-3 rounded-xl flex items-center justify-between text-xs animate-fadeIn shadow-xs">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-amber-700" />
            <span className="font-bold">You have unsaved changes in your profile. Click Save below to persist.</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSaveProfile} className="portal-form bg-white border border-gray-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-6">
            
            <div className="flex flex-col sm:flex-row items-center justify-between pb-4 border-b border-gray-150 gap-4">
              <div className="flex items-center space-x-4">
                <div className="relative w-16 h-16 rounded-full bg-slate-100 flex-shrink-0 group overflow-hidden border border-gray-250">
                  {profilePhoto ? (
                    <img src={profilePhoto} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-black text-xl text-slate-550">
                      {name[0] || 'P'}
                    </div>
                  )}
                  <label className="absolute inset-0 bg-gray-900/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-white">
                    <Camera className="w-5 h-5" />
                    <input type="file" onChange={handlePhotoUpload} accept="image/*" className="hidden" />
                  </label>
                </div>
                <div>
                  <h2 className="text-base font-black text-gray-900">{name || 'Patient Profile'}</h2>
                  <p className="text-[11px] text-gray-400 font-bold uppercase mt-0.5">
                    {nid ? 'National ID Registered' : 'National ID Not Provided'}
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={profileLoading || !hasUnsavedChanges}
                className="bg-health-primary hover:bg-health-secondary text-white font-bold text-xs px-5 py-2.5 rounded-lg transition-colors flex items-center space-x-1.5 shadow-sm disabled:opacity-50"
              >
                {profileLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Profile</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-bold text-gray-700">
              
              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Full Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (profileErrors.name) {
                      const next = { ...profileErrors }
                      delete next.name
                      setProfileErrors(next)
                    }
                  }}
                  className={`w-full bg-gray-50 border rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-gray-950 font-bold ${
                    profileErrors.name ? 'border-red-400 bg-red-50/20' : 'border-gray-300'
                  }`}
                />
                {profileErrors.name && (
                  <p role="alert" className="text-[11px] font-bold text-red-600">{profileErrors.name}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-gray-400 uppercase tracking-wider text-[10px]">National ID (Read-only)</label>
                <input
                  type="text"
                  readOnly
                  value={nid || ''}
                  placeholder="Not Provided"
                  className="w-full bg-gray-100 border border-gray-250 rounded-lg px-3 py-2 text-gray-500 font-mono focus:outline-none placeholder:text-gray-400"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Email Address *</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (profileErrors.email) {
                      const next = { ...profileErrors }
                      delete next.email
                      setProfileErrors(next)
                    }
                  }}
                  className={`w-full bg-gray-50 border rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-gray-950 font-bold ${
                    profileErrors.email ? 'border-red-400 bg-red-50/20' : 'border-gray-300'
                  }`}
                />
                {profileErrors.email && (
                  <p role="alert" className="text-[11px] font-bold text-red-600">{profileErrors.email}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Phone Number *</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value)
                    if (profileErrors.phone) {
                      const next = { ...profileErrors }
                      delete next.phone
                      setProfileErrors(next)
                    }
                  }}
                  className={`w-full bg-gray-50 border rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-gray-950 font-bold ${
                    profileErrors.phone ? 'border-red-400 bg-red-50/20' : 'border-gray-300'
                  }`}
                />
                {profileErrors.phone && (
                  <p role="alert" className="text-[11px] font-bold text-red-600">{profileErrors.phone}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Insurance Provider</label>
                <select
                  value={insuranceProvider || 'None'}
                  onChange={(e) => setInsuranceProvider(e.target.value)}
                  disabled={providersLoading}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-2 text-gray-950 font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500 disabled:opacity-60"
                >
                  <option value="None">None (Private / Paying Cash)</option>
                  {providers.map((p) => {
                    const val = p.code || p.name
                    const label = p.name && p.code && p.name !== p.code
                      ? `${p.name} (${p.code})`
                      : (p.name || p.code)
                    return (
                      <option key={p.id} value={val}>
                        {label}
                      </option>
                    )
                  })}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Preferred Pharmacy</label>
                <select
                  value={preferredPharmacy}
                  onChange={(e) => setPreferredPharmacy(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-2 text-gray-950 font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="">Select a pharmacy</option>
                </select>
              </div>

            </div>

            <div className="space-y-3.5 pt-2 border-t border-gray-150">
              <span className="text-[10px] font-bold text-gray-400 block uppercase tracking-wider">Demographic Location details</span>
              
              <LocationSelector
                onLocationChange={(location) => {
                  setProvince(location.province)
                  setDistrict(location.district)
                  setSector(location.sector)
                  setCell(location.cell)
                  setVillage(location.village)
                }}
                initialLocation={{
                  province: (user as any)?.province,
                  district: (user as any)?.district,
                  sector: (user as any)?.sector,
                  cell: (user as any)?.cell,
                  village: (user as any)?.village,
                }}
                disabled={profileLoading}
                required={true}
              />
            </div>

            <div className="space-y-4 pt-2 border-t border-gray-150 text-xs font-bold text-gray-700">
              
              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Emergency Contact (Name &amp; Phone)</label>
                <input
                  type="text"
                  placeholder="e.g. Marie Habimana (+250 788 000 111)"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-gray-950 font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Medical Notes &amp; Allergies (Optional)</label>
                <textarea
                  rows={3}
                  placeholder="Enter chronic diseases, drug allergies, or other warnings for the pharmacist..."
                  value={medicalNotes}
                  onChange={(e) => setMedicalNotes(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-gray-950 font-bold leading-normal"
                />
              </div>

            </div>

          </form>

          <section className="portal-form bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center space-x-2 pb-2 border-b border-gray-150 text-gray-900">
              <Bell className="w-5 h-5 text-health-primary" />
              <div>
                <h3 className="font-black text-sm">Email Notifications</h3>
                <p className="text-[11px] text-gray-500 font-medium">Choose which alerts should also arrive by email.</p>
              </div>
            </div>
            <div className="space-y-2">
              {([
                ['reminders', 'Medication reminders'],
                ['lowStock', 'Low-stock alerts'],
                ['reservations', 'Reservation updates'],
                ['billing', 'Billing and insurance updates'],
                ['system', 'System announcements'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between rounded-lg border border-gray-150 px-3 py-2.5 text-xs font-bold text-gray-700 cursor-pointer hover:bg-gray-50">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={emailPreferences[key]}
                    disabled={emailPreferencesLoading}
                    onChange={() => handleEmailPreferences(key)}
                    className="h-4 w-4 accent-emerald-700"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Security Section (1/3 width) */}
        <div className="space-y-6">
          <form onSubmit={handleSavePassword} className="portal-form bg-white border border-gray-200 rounded-xl p-5 shadow-xs space-y-4">
            
            <div className="flex items-center space-x-2 pb-2 border-b border-gray-150 text-gray-900">
              <Shield className="w-5 h-5 text-health-primary" />
              <h3 className="font-black text-sm">Security &amp; Password</h3>
            </div>

            <div className="space-y-3.5 text-xs font-bold text-gray-700">
              
              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Current Password *</label>
                <div className="relative">
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    value={currentPass}
                    onChange={(e) => {
                      setCurrentPass(e.target.value)
                      if (passwordErrors.currentPass) {
                        const next = { ...passwordErrors }
                        delete next.currentPass
                        setPasswordErrors(next)
                      }
                    }}
                    className={`w-full bg-gray-50 border rounded-lg pl-3 pr-9 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-gray-950 font-bold ${
                      passwordErrors.currentPass ? 'border-red-400 bg-red-50/20' : 'border-gray-300'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(!showCurrent)}
                    className="absolute right-3 top-2.5 text-gray-450 hover:text-gray-700"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {passwordErrors.currentPass && (
                  <p role="alert" className="text-[11px] font-bold text-red-600">{passwordErrors.currentPass}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">New Password *</label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={newPass}
                    onChange={(e) => {
                      setNewPass(e.target.value)
                      if (passwordErrors.newPass) {
                        const next = { ...passwordErrors }
                        delete next.newPass
                        setPasswordErrors(next)
                      }
                    }}
                    className={`w-full bg-gray-50 border rounded-lg pl-3 pr-9 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-gray-950 font-bold ${
                      passwordErrors.newPass ? 'border-red-400 bg-red-50/20' : 'border-gray-300'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew(!showNew)}
                    className="absolute right-3 top-2.5 text-gray-450 hover:text-gray-700"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {passwordErrors.newPass && (
                  <p role="alert" className="text-[11px] font-bold text-red-600">{passwordErrors.newPass}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-gray-600 uppercase tracking-wider text-[10px]">Confirm New Password *</label>
                <input
                  type="password"
                  value={confirmPass}
                  onChange={(e) => {
                    setConfirmPass(e.target.value)
                    if (passwordErrors.confirmPass) {
                      const next = { ...passwordErrors }
                      delete next.confirmPass
                      setPasswordErrors(next)
                    }
                  }}
                  className={`w-full bg-gray-50 border rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:bg-white text-gray-950 font-bold ${
                    passwordErrors.confirmPass ? 'border-red-400 bg-red-50/20' : 'border-gray-300'
                  }`}
                />
                {passwordErrors.confirmPass && (
                  <p role="alert" className="text-[11px] font-bold text-red-600">{passwordErrors.confirmPass}</p>
                )}
              </div>

              <PasswordStrengthMeter pass={newPass} />

              <button
                type="submit"
                disabled={securityLoading}
                className="w-full bg-health-primary hover:bg-health-secondary text-white font-bold py-2.5 rounded-lg text-xs transition-colors flex items-center justify-center space-x-1.5 shadow-sm disabled:opacity-50 mt-2 focus:outline-none"
              >
                {securityLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin mr-1" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <>
                    <Key className="w-4 h-4" />
                    <span>Change Password</span>
                  </>
                )}
              </button>

            </div>

          </form>
        </div>

      </div>

    </div>
  )
}
