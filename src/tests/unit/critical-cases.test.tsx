import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import PharmacyAvailabilityTable from '@/components/patient/PharmacyAvailabilityTable'
import PharmacyDashboard from '@/pages/pharmacy/Dashboard'
import PharmacyInventory from '@/pages/pharmacy/Inventory'
import { PharmacyApi } from '@/services/pharmacy-api'
import { useAuthStore } from '@/store/authStore'

vi.mock('@/services/medicine-api', () => ({
  MedicineApi: {
    getPharmacyDashboardData: vi.fn().mockResolvedValue({ reservations: [], inventory: [] }),
    getPharmacyInventory: vi.fn().mockResolvedValue([]),
    getCategories: vi.fn().mockResolvedValue([]),
    getManufacturers: vi.fn().mockResolvedValue([]),
    getMedicines: vi.fn().mockResolvedValue([]),
  },
}))

vi.mock('@/services/pharmacy-api', () => ({
  PharmacyApi: {
    getAuditLogs: vi.fn().mockResolvedValue([]),
  },
}))

describe('Critical Frontend Cases (PAT-T06, PHA-T01)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('PAT-T06: disables Reserve button when pharmacy stock is 0', () => {
    render(
      <MemoryRouter>
        <PharmacyAvailabilityTable
          pharmacies={[
            {
              pharmacyId: 'p-1',
              pharmacyName: 'Zero Stock Pharmacy',
              pharmacyAddress: 'KG 1 Ave',
              phone: '+250788000000',
              lat: -1.94,
              lng: 30.06,
              distance: 1.0,
              stock: 0,
              price: 1000,
              rating: 4.5,
              isOpen: true,
              insuranceAccepted: [],
            },
          ]}
          medicineId="m-1"
          sortBy="proximity"
          onSortChange={vi.fn()}
          onReserve={vi.fn()}
          onSelectPharmacy={vi.fn()}
          bookmarkedPharmacies={[]}
          onToggleBookmarkPharmacy={vi.fn()}
          selectedInsurance="None"
          onInsuranceChange={vi.fn()}
          providers={[]}
        />
      </MemoryRouter>,
    )

    const reserveBtn = screen.getByRole('button', { name: /reserve/i })
    expect(reserveBtn).toBeDisabled()
  })

  it('PHA-T01: blocks unapproved (PENDING) pharmacy from inventory management', async () => {
    useAuthStore.setState({
      user: {
        id: 'owner-pending',
        name: 'Pending Owner',
        email: 'pending@pharmacy.rw',
        role: 'PHARMACY_OWNER',
        pharmacyId: 'p-pending',
        pharmacy: { id: 'p-pending', name: 'Pending Pharmacy', status: 'PENDING' },
      } as any,
      isAuthenticated: true,
    })

    render(
      <MemoryRouter>
        <PharmacyInventory />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText(/pending/i)).toBeInTheDocument()
    })
  })

  it('SEC-04: hides pharmacy audit logs from PHARMACIST on dashboard while allowing PHARMACY_OWNER', async () => {
    useAuthStore.setState({
      user: {
        id: 'pharm-staff-1',
        name: 'Staff Pharmacist',
        email: 'pharmacist@pharmacy.rw',
        role: 'PHARMACIST',
        pharmacyId: 'p-1',
        pharmacy: { id: 'p-1', name: 'Test Pharmacy', status: 'APPROVED' },
      } as any,
      isAuthenticated: true,
    })

    const { unmount } = render(
      <MemoryRouter>
        <PharmacyDashboard />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /^recent activity$/i })).not.toBeInTheDocument()
    })
    expect(PharmacyApi.getAuditLogs).not.toHaveBeenCalled()
    unmount()

    vi.clearAllMocks()
    useAuthStore.setState({
      user: {
        id: 'owner-1',
        name: 'Pharmacy Owner',
        email: 'owner@pharmacy.rw',
        role: 'PHARMACY_OWNER',
        pharmacyId: 'p-1',
        pharmacy: { id: 'p-1', name: 'Test Pharmacy', status: 'APPROVED' },
      } as any,
      isAuthenticated: true,
    })

    render(
      <MemoryRouter>
        <PharmacyDashboard />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(PharmacyApi.getAuditLogs).toHaveBeenCalledWith('p-1', 5)
      expect(screen.getByRole('heading', { name: /^recent activity$/i })).toBeInTheDocument()
    })
  })
})
