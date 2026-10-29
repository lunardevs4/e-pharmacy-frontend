import { Medicine, PharmacyStock, Reservation, Notification } from '@/types'
import { INSURANCE_COVERAGE_RATES } from '@/config/insurance-rates'
import { apiClient, unwrap, unwrapList } from '@/api/client'

const extractArrayPayload = (payload: any): any[] => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.data?.data)) return payload.data.data
  return []
}

const normalizePersonName = (...values: unknown[]): string => {
  const parts = values
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ')
    .trim()
    .split(/\s+/)

  return parts
    .filter((part, index) => index === 0 || part.toLowerCase() !== parts[index - 1].toLowerCase())
    .join(' ')
}

const normalizeReservation = (payload: any): Reservation => {
  const medicine = payload.medicine || {}
  const pharmacy = payload.pharmacy || {}
  const status = String(payload.status || 'PENDING').toUpperCase()

  return {
    id: payload.id,
    medicineId: medicine.id || payload.medicineId || '',
    medicineName: medicine.name || payload.medicineName || 'Medication',
    patientId: payload.patient?.id || payload.patientId || '',
    patientName:
      normalizePersonName(payload.patient?.user?.firstName, payload.patient?.user?.lastName) ||
      payload.patient?.user?.name ||
      payload.patient?.name ||
      'Patient',
    pharmacyId: pharmacy.id || payload.pharmacyId || '',
    pharmacyName: pharmacy.name || payload.pharmacyName || 'Pharmacy',
    quantity: payload.quantity ?? 1,
    insuranceProvider: payload.insuranceProvider || '',
    insuranceId: payload.insuranceId || '',
    prescriptionFileName: payload.prescriptionFileName,
    totalPrice: Number(payload.totalPrice ?? payload.price ?? 0),
    insurancePays: Number(payload.insurancePays ?? 0),
    patientPays: Number(payload.patientPays ?? payload.totalPrice ?? payload.price ?? 0),
    pickupDeadline: payload.pickupDeadline || payload.expiresAt || '',
    status: status as Reservation['status'],
    createdAt: payload.createdAt || payload.created_at || '',
  }
}

const normalizeNotification = (payload: any): Notification => ({
  id:
    payload.id ||
    payload.notificationId ||
    `notification-${Math.random().toString(36).slice(2, 8)}`,
  title: payload.title || payload.subject || 'Notification',
  message: payload.message || payload.body || 'You have a new update.',
  type: (
    payload.type ||
    payload.notificationType ||
    'SYSTEM'
  ).toUpperCase() as Notification['type'],
  read: payload.read ?? payload.isRead ?? false,
  createdAt: payload.createdAt || payload.created_at || new Date().toISOString(),
})

export const MedicineApi = {
  searchMedicines: async (
    query: string,
    category: string,
    inStockOnly: boolean,
  ): Promise<Medicine[]> => {
    const response = await apiClient.get('/medicines', {
      params: {
        page: 1,
        limit: 100,
        search: query || undefined,
        category: category || undefined,
      },
    })
    const payload = unwrapList(response)
    return payload.map((item: any) => ({
      id: item.id,
      name: item.tradeName || item.name,
      genericName: item.genericName || '',
      tradeNames: [],
      category: item.category?.name || item.category || '',
      manufacturer: item.manufacturer?.name || '',
      prescriptionRequired: false,
      uses: item.uses || item.clinicalUses || 'Not provided',
      dosage: item.dosage || item.dosageInstructions || 'Not provided',
      warnings: item.warnings || item.safetyWarnings || 'Not provided',
      sideEffects: item.sideEffects || 'Not provided',
      interactions: item.interactions || 'Not provided',
      storage: item.storage || item.storageConditions || item.batches?.map((batch: any) => batch.storageConditions).filter(Boolean).join('; ') || '',
      minTemperature: item.minTemperature ?? item.batches?.find((batch: any) => batch.minTemperature != null)?.minTemperature ?? null,
      maxTemperature: item.maxTemperature ?? item.batches?.find((batch: any) => batch.maxTemperature != null)?.maxTemperature ?? null,
    }))
  },

  searchNearbyPharmacies: async (
    query: string,
    categoryName: string,
    latitude?: number,
    longitude?: number,
    radius: number = 10,
    insuranceId?: string | null
  ): Promise<(PharmacyStock & { medicine: Medicine })[]> => {
    let categoryId = undefined;
    if (categoryName && categoryName.length === 36) {
        categoryId = categoryName;
    } else if (categoryName) {
        try {
            const response = await apiClient.get('/categories')
            const cats = unwrapList(response)
            const cat = cats.find((c: any) => c.name.toLowerCase() === categoryName.toLowerCase());
            if (cat) categoryId = cat.id;
        } catch(e) {}
    }

    const params: Record<string, any> = {
      page: 1,
      limit: 100,
      radius
    }
    if (query) params.query = query
    if (categoryId) params.categoryId = categoryId
    if (latitude !== undefined) params.latitude = latitude
    if (longitude !== undefined) params.longitude = longitude
    if (insuranceId) params.insuranceId = insuranceId

    const response = await apiClient.get('/search/medicines', { params })
    const payload = unwrap<any>(response) || {}
    const items = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : []

    return items.map((item: any) => {
      const med = item.medicine || {}
      return {
        pharmacyId: item.pharmacy?.id || '',
        pharmacyName: item.pharmacy?.name || 'Pharmacy',
        rating: 0,
        isOpen: true,
        distance: item.distance !== null && item.distance !== undefined ? Math.round(item.distance * 10) / 10 : 0,
        price: Number(item.price || 0),
        stock: Number(item.quantity || 0),
        stockStatus: item.quantity === 0 ? 'OUT_OF_STOCK' : item.quantity < 10 ? 'ALMOST_OUT' : item.quantity < 35 ? 'LIMITED' : 'HIGH',
        insuranceAccepted: item.insuranceCoverage?.hasAgreement ? [item.insuranceCoverage.insuranceCode] : [],
        lat: Number(item.pharmacy?.latitude || 0),
        lng: Number(item.pharmacy?.longitude || 0),
        locationText: item.pharmacy?.address || '',
        insuranceCoverage: item.insuranceCoverage,
        medicine: {
          id: med.id,
          name: med.tradeName || med.name,
          genericName: med.genericName || '',
          tradeNames: [],
          category: med.category?.name || '',
          manufacturer: med.manufacturer?.name || '',
          prescriptionRequired: false,
          uses: med.uses || med.clinicalUses || 'Not provided',
          dosage: med.dosage || med.dosageInstructions || 'Not provided',
          warnings: med.warnings || med.safetyWarnings || 'Not provided',
          sideEffects: med.sideEffects || 'Not provided',
          interactions: med.interactions || 'Not provided',
          storage: med.storage || med.storageConditions || med.batches?.map((batch: any) => batch.storageConditions).filter(Boolean).join('; ') || '',
          minTemperature: med.minTemperature ?? med.batches?.find((batch: any) => batch.minTemperature != null)?.minTemperature ?? null,
          maxTemperature: med.maxTemperature ?? med.batches?.find((batch: any) => batch.maxTemperature != null)?.maxTemperature ?? null,
        }
      }
    })
  },

  getMedicineDetails: async (id: string): Promise<Medicine> => {
    const response = await apiClient.get(`/medicines/${id}`)
    const item = unwrap<any>(response)
    return {
      id: item.id,
      name: item.tradeName || item.name,
      genericName: item.genericName || '',
      tradeNames: [],
      category: item.category?.name || '',
      manufacturer: item.manufacturer?.name || '',
      prescriptionRequired: false,
      uses: item.uses || item.clinicalUses || 'Not provided',
      dosage: item.dosage || item.dosageInstructions || 'Not provided',
      warnings: item.warnings || item.safetyWarnings || 'Not provided',
      sideEffects: item.sideEffects || 'Not provided',
      interactions: item.interactions || 'Not provided',
      storage: item.storage || item.storageConditions || item.batches?.map((batch: any) => batch.storageConditions).filter(Boolean).join('; ') || '',
      minTemperature: item.minTemperature ?? item.batches?.find((batch: any) => batch.minTemperature != null)?.minTemperature ?? null,
      maxTemperature: item.maxTemperature ?? item.batches?.find((batch: any) => batch.maxTemperature != null)?.maxTemperature ?? null,
    }
  },

  getMedicines: async (page = 1, limit = 100, includeArchived = false): Promise<any[]> => {
    const response = await apiClient.get('/medicines', { params: { page, limit, includeArchived } })
    return unwrapList(response)
  },

  getCategories: async (search?: string): Promise<any[]> => {
    const response = await apiClient.get('/categories', {
      params: search?.trim() ? { search: search.trim() } : undefined,
    })
    return unwrapList(response)
  },

  getManufacturers: async (search?: string): Promise<any[]> => {
    const response = await apiClient.get('/manufacturers', {
      params: search?.trim() ? { search: search.trim() } : undefined,
    })
    return unwrapList(response)
  },

  getPharmacyInventory: async (pharmacyId: string): Promise<any[]> => {
    const response = await apiClient.get(`/pharmacies/${pharmacyId}/inventory`)
    return unwrapList(response)
  },

  createCategory: async (name: string): Promise<any> => {
    const response = await apiClient.post('/categories', { name })
    return unwrap(response)
  },

  createManufacturer: async (name: string): Promise<any> => {
    const response = await apiClient.post('/manufacturers', { name })
    return unwrap(response)
  },

  createMedicine: async (
    data:
      | {
          tradeName: string
          genericName: string
          categoryId?: string
          categoryName?: string
          manufacturerId?: string
          manufacturerName?: string
          initialBatch: {
            lotNumber: string
            batchNumber: string
            expiryDate: string
            unitCost: number
            unitSellingPrice: number
            initialStock: number
            storageConditions?: string
            minTemperature?: number
            maxTemperature?: number
          }
        }
      | {
          name: string
          genericName: string
          categoryId: string
          manufacturerId?: string
        },
  ): Promise<any> => {
    const response = await apiClient.post('/medicines', data)
    return unwrap(response)
  },

  updateMedicine: async (
    id: string,
    data: {
      name?: string
      genericName?: string
      categoryId?: string
      manufacturerId?: string
      description?: string
      dosageForm?: string
      strength?: string
      imageUrl?: string
      isActive?: boolean
    },
  ): Promise<any> => {
    const response = await apiClient.patch(`/medicines/${id}`, data)
    return unwrap(response)
  },

  deleteMedicine: async (id: string): Promise<any> => {
    const response = await apiClient.delete(`/medicines/${id}`)
    return unwrap(response)
  },

  getMedicineAvailability: async (
    medicineId: string,
    insuranceId?: string | null,
    latitude?: number,
    longitude?: number,
    radius?: number,
  ): Promise<PharmacyStock[]> => {
    const params: Record<string, any> = {}
    if (insuranceId) params.insuranceId = insuranceId
    if (latitude !== undefined) params.latitude = latitude
    if (longitude !== undefined) params.longitude = longitude
    if (radius !== undefined) params.radius = radius

    try {
      const response = await apiClient.get(`/medicines/${medicineId}/availability`, { params })
      const payload = response?.data?.data ?? response?.data ?? {}
      const items = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : []

      return items.map((item: any) => ({
        pharmacyId: item.pharmacy?.id || '',
        pharmacyName: item.pharmacy?.name || 'Pharmacy',
        rating: 0,
        isOpen: true,
        distance:
          item.distance !== null && item.distance !== undefined
            ? Math.round(item.distance * 10) / 10
            : 0,
        price: Number(item.price || 0),
        stock: Number(item.quantity || 0),
        stockStatus:
          item.quantity === 0
            ? 'OUT_OF_STOCK'
            : item.quantity < 10
              ? 'ALMOST_OUT'
              : item.quantity < 35
                ? 'LIMITED'
                : 'HIGH',
        insuranceAccepted: item.insuranceCoverage?.hasAgreement ? [item.insuranceCoverage.insuranceCode] : [],
        lat: Number(item.pharmacy?.latitude || 0),
        lng: Number(item.pharmacy?.longitude || 0),
        locationText: item.pharmacy?.address || '',
        insuranceCoverage: item.insuranceCoverage,
      }))
    } catch {
      return []
    }
  },

  // Backward-compatible name used by older reservation flows.
  getMedicineStock: async (medicineId: string): Promise<PharmacyStock[]> =>
    MedicineApi.getMedicineAvailability(medicineId),

  updatePharmacyInventory: async (
    pharmacyId: string,
    medicineId: string,
    price: number,
    stock: number,
    isOpen?: boolean,
  ): Promise<boolean> => {
    const response = await apiClient.get(`/pharmacies/${pharmacyId}/inventory`)
    const inventory = unwrapList(response)
    const existing = inventory.find(
      (item: any) => item.medicineId === medicineId || item.medicine?.id === medicineId,
    )
    if (existing?.id)
      await apiClient.patch(`/pharmacies/${pharmacyId}/inventory/${existing.id}`, {
        quantity: stock,
        price,
      })
    else
      await apiClient.post(`/pharmacies/${pharmacyId}/inventory`, {
        medicineId,
        quantity: stock,
        price,
      })
    return true
  },

  importInventorySpreadsheet: async (
    pharmacyId: string,
    file: File,
  ): Promise<{
    total: number
    imported: number
    failed: number
    errors: { row: number; error: string; data: any }[]
  }> => {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post(
      `/pharmacies/${pharmacyId}/inventory/import`,
      formData,
      {
        timeout: 120000,
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    )
    const payload = response?.data
    if (payload?.data?.total !== undefined) {
      return payload.data
    }
    return payload?.data ?? payload
  },

  calculateInsuranceCoverage: async (
    provider: string,
    basePrice: number,
  ): Promise<{ percent: number; insurancePays: number; patientPays: number }> => {
    const rate = INSURANCE_COVERAGE_RATES[provider] ?? 0.0
    const insurancePays = Math.round(basePrice * rate)
    const patientPays = basePrice - insurancePays

    return {
      percent: Math.round(rate * 100),
      insurancePays,
      patientPays,
    }
  },

  uploadPrescription: async (
    file: File,
    onProgress: (percent: number) => void,
  ): Promise<{ fileUrl: string; fileName: string }> => {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post('/upload/prescription', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total)
          onProgress(percentCompleted)
        }
      },
    })
    return {
      fileUrl: unwrap<any>(response).fileUrl,
      fileName: file.name,
    }
  },

  createPrescription: async (data: {
    documentUrl: string
    pharmacyId: string
    medicineId?: string
    quantity: number
    dosage?: string
    frequency?: string
    duration?: string
    notes?: string
  }): Promise<any> => {
    const response = await apiClient.post('/prescriptions', {
      documentUrl: data.documentUrl,
      pharmacyId: data.pharmacyId,
      notes: data.notes,
      medicines: [{
        medicineId: data.medicineId,
        dosage: data.dosage || 'As directed by prescriber',
        frequency: data.frequency || 'As directed by prescriber',
        duration: data.duration || 'As directed by prescriber',
        quantity: data.quantity,
      }],
    })
    return unwrap(response)
  },

  createReservation: async (data: {
    medicineId?: string
    pharmacyId: string
    quantity: number
    expiresAt?: string
  }): Promise<Reservation> => {
    const expiresAt = data.expiresAt || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    const response = await apiClient.post('/reservations', {
      medicineId: data.medicineId,
      pharmacyId: data.pharmacyId,
      quantity: data.quantity,
      expiresAt,
    })
    return normalizeReservation(unwrap<any>(response))
  },

  cancelReservation: async (id: string): Promise<boolean> => {
    await apiClient.patch(`/reservations/${id}/cancel`)
    return true
  },

  getReservationHistory: async (): Promise<Reservation[]> => {
    const response = await apiClient.get('/reservations')
    const payload = unwrapList(response)
    return (payload as any[]).map(normalizeReservation)
  },

  getPatientDashboardReport: async (): Promise<any> => {
    const response = await apiClient.get('/reports/patient/me')
    return unwrap(response)
  },

  getPharmacyDashboardData: async (pharmacyId: string): Promise<any> => {
    const [reservationsRes, inventoryRes, reportRes] = await Promise.all([
      apiClient.get(`/pharmacies/${pharmacyId}/reservations`),
      apiClient.get(`/pharmacies/${pharmacyId}/inventory`),
      apiClient.get(`/reports/pharmacy/${pharmacyId}`),
    ])
    const reservations = (
      unwrapList(reservationsRes)
    ).map(normalizeReservation)
    const inventory = unwrapList(inventoryRes)
    const report = unwrap<any>(reportRes) || {}
    return { reservations, inventory, report }
  },

  getNotifications: async (): Promise<Notification[]> => {
    const response = await apiClient.get('/notifications')
    const payload = unwrapList(response)
    return (payload as any[]).map(normalizeNotification)
  },

  markNotificationRead: async (id: string): Promise<boolean> => {
    await apiClient.patch(`/notifications/${id}/read`)
    return true
  },

  markAllNotificationsRead: async (): Promise<boolean> => {
    await apiClient.patch('/notifications/read-all')
    return true
  },

  deleteNotification: async (id: string): Promise<boolean> => {
    try {
      await apiClient.delete(`/notifications/${id}`)
      return true
    } catch (error) {
      return false
    }
  },

  clearAllNotifications: async (): Promise<boolean> => {
    try {
      await apiClient.delete('/notifications')
      return true
    } catch (error) {
      return false
    }
  },

  getEmailNotificationPreferences: async (): Promise<Record<string, boolean>> => {
    const response = await apiClient.get('/notifications/email-preferences')
    return unwrap(response)
  },

  updateEmailNotificationPreferences: async (preferences: Record<string, boolean>): Promise<Record<string, boolean>> => {
    const response = await apiClient.patch('/notifications/email-preferences', preferences)
    return unwrap(response)
  },

  getMyPrescriptions: async (): Promise<any[]> => {
    const response = await apiClient.get('/prescriptions')
    return unwrap(response)
  },

  submitPrescription: async (data: {
    documentUrl?: string
    pharmacyId?: string
    notes?: string
    medicines?: Array<{
      medicineId: string
      dosage: string
      frequency: string
      duration: string
      quantity: number
    }>
  }): Promise<any> => {
    const response = await apiClient.post('/prescriptions', {
      documentUrl: data.documentUrl,
      pharmacyId: data.pharmacyId,
      notes: data.notes,
      medicines: data.medicines || [],
    })
    return unwrap(response)
  },

  uploadPrescriptionFile: async (file: File): Promise<{ fileUrl: string }> => {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post('/upload/prescription', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
    return unwrap(response)
  },

  getFavouriteMedicines: async (): Promise<string[]> => {
    const key = 'epharmacy_fav_medicines'
    const data = localStorage.getItem(key)
    return data ? JSON.parse(data) : []
  },

  saveFavouriteMedicine: async (medicineId: string, isFav: boolean): Promise<boolean> => {
    const key = 'epharmacy_fav_medicines'
    const list = await MedicineApi.getFavouriteMedicines()
    let updated = [...list]
    if (isFav) {
      if (!updated.includes(medicineId)) updated.push(medicineId)
    } else {
      updated = updated.filter((id) => id !== medicineId)
    }
    localStorage.setItem(key, JSON.stringify(updated))
    return true
  },

  getFavouritePharmacies: async (): Promise<string[]> => {
    const key = 'epharmacy_fav_pharmacies'
    const data = localStorage.getItem(key)
    return data ? JSON.parse(data) : []
  },

  saveFavouritePharmacy: async (pharmacyId: string, isFav: boolean): Promise<boolean> => {
    const key = 'epharmacy_fav_pharmacies'
    const list = await MedicineApi.getFavouritePharmacies()
    let updated = [...list]
    if (isFav) {
      if (!updated.includes(pharmacyId)) updated.push(pharmacyId)
    } else {
      updated = updated.filter((id) => id !== pharmacyId)
    }
    localStorage.setItem(key, JSON.stringify(updated))
    return true
  },

  getSearchHistory: async (): Promise<any[]> => {
    const key = 'epharmacy_search_history'
    const data = localStorage.getItem(key)
    return data ? JSON.parse(data) : []
  },

  saveSearchHistory: async (query: string, category: string): Promise<boolean> => {
    if (!query.trim()) return false
    const key = 'epharmacy_search_history'
    const list = await MedicineApi.getSearchHistory()

    const filtered = list.filter((item) => item.query.toLowerCase() !== query.toLowerCase())

    const newItem = {
      id: `sh-${Math.random().toString(36).substring(2, 9)}`,
      query,
      category: category || 'All',
      timestamp: new Date().toISOString(),
    }

    const updated = [newItem, ...filtered].slice(0, 20)
    localStorage.setItem(key, JSON.stringify(updated))
    return true
  },

  clearSearchHistory: async (): Promise<boolean> => {
    const key = 'epharmacy_search_history'
    localStorage.setItem(key, JSON.stringify([]))
    return true
  },

  getReminders: async (): Promise<any[]> => {
    const response = await apiClient.get('/reminders/schedules')
    const payload = unwrapList(response)
    return payload.map((item: any) => ({
      id: item.id,
      medicineId: item.medicineId,
      medicineName: item.medicineName || item.medicine?.tradeName || 'Medication',
      times: item.times || item.timeOfDay || [], 
      frequency: item.frequency || (item.intervalHours === 168 ? 'weekly' : 'daily'), 
      startDate: item.startDate,
      endDate: item.endDate,
      notes: item.notes || '',
      isActive: item.isActive !== false,
      lastTaken: item.lastTaken,
      nextDose: item.nextDose,
      pharmacistInstructions: item.pharmacistInstructions || '',
    }))
  },

  createReminder: async (data: {
    medicineId?: string
    medicineName: string
    times: string[]
    frequency: 'daily' | 'weekly' | 'as_needed'
    startDate: string
    endDate?: string
    notes?: string
    pharmacistInstructions?: string
  }): Promise<any> => {
    const response = await apiClient.post('/reminders/schedules', data)
    return unwrap(response)
  },

  updateReminder: async (id: string, data: {
    times?: string[]
    frequency?: string
    startDate?: string
    endDate?: string
    notes?: string
    isActive?: boolean
    pharmacistInstructions?: string
  }): Promise<boolean> => {
    await apiClient.patch(`/reminders/schedules/${id}`, data)
    return true
  },

  deleteReminder: async (id: string): Promise<boolean> => {
    await apiClient.delete(`/reminders/schedules/${id}`)
    return true
  },

  markReminderLogTaken: async (id: string): Promise<boolean> => {
    await apiClient.patch(`/reminders/logs/${id}/complete`)
    return true
  },

  getReminderLogs: async (params: {
    page?: number
    limit?: number
    status?: string
    startDate?: string
    endDate?: string
  } = {}): Promise<any[]> => {
    const response = await apiClient.get('/reminders/logs', { params })
    const payload = unwrap<any>(response)
    return Array.isArray(payload) ? payload : []
  },

  getMedicineHistory: async (): Promise<any[]> => {
    const response = await apiClient.get('/reports/patient/me')
    const report = unwrap<any>(response) || {}
    const prescriptions = Array.isArray(report.prescriptions) ? report.prescriptions : []
    const reservations = Array.isArray(report.reservations) ? report.reservations : []

    return reservations
      .filter((item: any) => String(item.status || '').toUpperCase() === 'COLLECTED')
      .map((item: any) => {
        const medicine = item.medicine || {}
        const pharmacy = item.pharmacy || {}
        const relatedPrescription = prescriptions.find((prescription: any) =>
          prescription.pharmacyId === item.pharmacyId &&
          prescription.medicines?.some((medicineItem: any) => medicineItem.medicineId === item.medicineId),
        )
        const unitPrice = Number(item.unitPrice ?? item.price ?? 0)
        const totalPrice = Number(item.totalPrice ?? unitPrice * Number(item.quantity || 0))

        return {
          id: item.id,
          medicineName: medicine.tradeName || medicine.name || item.medicineName || 'Medication',
          genericName: medicine.genericName || '',
          pharmacyName: pharmacy.name || item.pharmacyName || 'Pharmacy',
          quantity: Number(item.quantity || 0),
          price: unitPrice,
          insuranceProvider: item.insuranceProvider || '',
          patientPays: Number(item.patientPays ?? totalPrice),
          purchaseDate: item.updatedAt || item.createdAt || '',
          prescriptionRequired: Boolean(relatedPrescription),
          pharmacistNotes: relatedPrescription?.notes || '',
        }
      })
  },

  checkLatePickups: async (): Promise<any[]> => {
    const response = await apiClient.get('/reservations/late')
    const payload = unwrapList(response)
    return payload.map((item: any) => ({
      reservationId: item.id,
      medicineName: item.medicineName,
      pharmacyName: item.pharmacyName,
      pickupDeadline: item.pickupDeadline,
      hoursLate: item.hoursLate || 0,
      status: item.status,
    }))
  },
}
