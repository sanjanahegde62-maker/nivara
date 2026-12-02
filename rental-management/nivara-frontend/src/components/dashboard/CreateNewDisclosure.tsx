import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  DoorOpen,
  FileText,
  Plus,
  Wrench,
  X,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { propertyService } from '../../services/propertyService';
import { applicationService } from '../../services/applicationService';
import type { ApplicationResponse, PropertyResponse } from '../../types/api';
import PropertyFormModal from '../../pages/properties/PropertyFormModal';
import UnitFormModal from '../../pages/properties/UnitFormModal';
import CreateLeaseModal from '../../pages/leases/CreateLeaseModal';
import CreateMaintenanceModal from '../../pages/maintenance/CreateMaintenanceModal';
import RentReminderModal from '../../pages/reminders/RentReminderModal';

interface Props {
  role: 'OWNER' | 'MANAGER';
  onCreated: () => void;
}

export default function CreateNewDisclosure({ role, onCreated }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Active sub-modals
  const [showPropertyModal, setShowPropertyModal] = useState(false);
  const [showUnitModal, setShowUnitModal] = useState(false);
  const [showUnitPropertyPicker, setShowUnitPropertyPicker] = useState(false);
  const [selectedPropertyForUnit, setSelectedPropertyForUnit] = useState<number | null>(null);

  const [showLeaseModal, setShowLeaseModal] = useState(false);
  const [showLeaseApplicationPicker, setShowLeaseApplicationPicker] = useState(false);
  const [approvedApplications, setApprovedApplications] = useState<ApplicationResponse[]>([]);
  const [selectedApplicationForLease, setSelectedApplicationForLease] = useState<ApplicationResponse | null>(null);

  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);

  // Cached properties for Unit creation
  const [properties, setProperties] = useState<PropertyResponse[]>([]);

  // Close on Escape or click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleAction = async (action: 'property' | 'unit' | 'lease' | 'maintenance' | 'reminder') => {
    setIsOpen(false);

    if (action === 'property') {
      setShowPropertyModal(true);
    } else if (action === 'unit') {
      try {
        const props = await propertyService.list();
        setProperties(props);
        if (props.length === 0) {
          setShowPropertyModal(true);
        } else if (props.length === 1) {
          setSelectedPropertyForUnit(props[0].id);
          setShowUnitModal(true);
        } else {
          setShowUnitPropertyPicker(true);
        }
      } catch {
        // Fallback
        setShowPropertyModal(true);
      }
    } else if (action === 'lease') {
      try {
        const apps = await applicationService.propertyApplications();
        const approved = apps.filter((a) => a.status.toUpperCase() === 'APPROVED');
        setApprovedApplications(approved);
        setShowLeaseApplicationPicker(true);
      } catch {
        navigate('/applications');
      }
    } else if (action === 'maintenance') {
      setShowMaintenanceModal(true);
    } else if (action === 'reminder') {
      setShowReminderModal(true);
    }
  };

  const actions = [
    ...(role === 'OWNER'
      ? [
          {
            id: 'property' as const,
            label: 'Property',
            description: 'Add a new property to your portfolio',
            icon: Building2,
          },
          {
            id: 'unit' as const,
            label: 'Unit',
            description: 'Add a rental unit to an existing property',
            icon: DoorOpen,
          },
        ]
      : []),
    {
      id: 'lease' as const,
      label: 'Lease',
      description: 'Create an agreement from approved tenant application',
      icon: FileText,
    },
    {
      id: 'maintenance' as const,
      label: 'Maintenance',
      description: 'File a new service or repair ticket',
      icon: Wrench,
    },
    {
      id: 'reminder' as const,
      label: 'Rent Reminder',
      description: 'Schedule automated tenant rent notification',
      icon: Bell,
    },
  ];

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <AnimatePresence initial={false} mode="wait">
        {!isOpen ? (
          <motion.button
            key="pill-button"
            type="button"
            layoutId="create-new-container"
            onClick={() => setIsOpen(true)}
            aria-label="Create New"
            aria-haspopup="dialog"
            aria-expanded={false}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#172F3B] px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#254251] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#172F3B]"
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          >
            <Plus size={16} strokeWidth={2.2} />
            <span>Create New</span>
          </motion.button>
        ) : (
          <motion.div
            key="expanded-card"
            layoutId="create-new-container"
            role="dialog"
            aria-label="Create New Quick Actions"
            aria-modal="true"
            className="absolute right-0 top-0 z-50 w-80 sm:w-[380px] rounded-2xl border border-[#e5e3dc] bg-white p-5 shadow-2xl"
            transition={{ type: 'spring', stiffness: 350, damping: 26 }}
          >
            <div className="flex items-center justify-between border-b border-[#eeece6] pb-3.5">
              <span className="font-display text-base font-medium tracking-tight text-[#172F3B]">
                Create New
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#7a8684] transition hover:bg-[#f1efe9] hover:text-[#172F3B]"
              >
                <X size={16} />
              </button>
            </div>

            <div className={`mt-4 grid gap-2.5 ${actions.length > 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
              {actions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => void handleAction(act.id)}
                    className="group flex flex-col items-center justify-center rounded-xl border border-[#eeece6] bg-[#faf9f5] p-3 text-center transition-all hover:border-[#b8c5b3] hover:bg-[#edf1eb] hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-[#526b5a] shadow-xs transition group-hover:scale-105 group-hover:bg-[#172F3B] group-hover:text-white">
                      <Icon size={20} strokeWidth={1.8} />
                    </span>
                    <span className="mt-2.5 text-xs font-semibold text-[#172F3B] group-hover:text-[#172F3B]">
                      {act.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Property Modal */}
      {showPropertyModal && (
        <PropertyFormModal
          existing={null}
          onClose={() => setShowPropertyModal(false)}
          onSaved={() => {
            setShowPropertyModal(false);
            onCreated();
          }}
        />
      )}

      {/* Property Picker for Unit creation */}
      {showUnitPropertyPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172F3B]/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-lg border border-[#e5e3dc] bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-medium text-[#172F3B]">
                Select Property for Unit
              </h3>
              <button
                type="button"
                onClick={() => setShowUnitPropertyPicker(false)}
                className="text-[#7a8684] hover:text-[#172F3B]"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mb-3 text-xs text-[#707e7b]">Choose which property this unit belongs to:</p>
            <div data-lenis-prevent className="max-h-60 overflow-y-auto divide-y divide-[#eeece6] border border-[#eeece6] rounded-sm">
              {properties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPropertyForUnit(p.id);
                    setShowUnitPropertyPicker(false);
                    setShowUnitModal(true);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-[#172F3B] transition hover:bg-[#faf9f5]"
                >
                  {p.name}
                  <p className="text-[11px] font-normal text-[#808d8a] truncate">{p.address}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Unit Form Modal */}
      {showUnitModal && selectedPropertyForUnit !== null && (
        <UnitFormModal
          propertyId={selectedPropertyForUnit}
          existing={null}
          onClose={() => {
            setShowUnitModal(false);
            setSelectedPropertyForUnit(null);
          }}
          onSaved={() => {
            setShowUnitModal(false);
            setSelectedPropertyForUnit(null);
            onCreated();
          }}
        />
      )}

      {/* Application Picker for Lease creation */}
      {showLeaseApplicationPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#172F3B]/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-lg border border-[#e5e3dc] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-[#526b5a]" />
                <h3 className="font-display text-base font-medium text-[#172F3B]">
                  Create Lease Agreement
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaseApplicationPicker(false)}
                className="text-[#7a8684] hover:text-[#172F3B]"
              >
                <X size={18} />
              </button>
            </div>

            {approvedApplications.length === 0 ? (
              <div className="py-4 text-center">
                <AlertCircle size={28} className="mx-auto mb-2 text-[#9da9a5]" />
                <p className="text-sm font-semibold text-[#172F3B]">
                  No Approved Applications Found
                </p>
                <p className="mt-1 text-xs text-[#707e7b]">
                  In Nivara, a lease agreement is created from an approved tenant application. Please
                  review and approve an application first.
                </p>
                <div className="mt-5 flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowLeaseApplicationPicker(false)}
                    className="btn-secondary px-3.5 py-1.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowLeaseApplicationPicker(false);
                      navigate('/applications');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-sm bg-[#172F3B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#284653]"
                  >
                    Go to Applications <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <p className="mb-3 text-xs text-[#707e7b]">
                  Select an approved application to generate its lease agreement:
                </p>
                <div data-lenis-prevent className="max-h-60 overflow-y-auto divide-y divide-[#eeece6] border border-[#eeece6] rounded-sm mb-4">
                  {approvedApplications.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        setSelectedApplicationForLease(app);
                        setShowLeaseApplicationPicker(false);
                        setShowLeaseModal(true);
                      }}
                      className="w-full px-3.5 py-2.5 text-left transition hover:bg-[#faf9f5]"
                    >
                      <p className="text-xs font-semibold text-[#172F3B]">{app.tenantName}</p>
                      <p className="text-[11px] text-[#707e7b]">
                        {app.propertyName} · Unit {app.unitNumber}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Lease Modal */}
      {showLeaseModal && selectedApplicationForLease && (
        <CreateLeaseModal
          application={selectedApplicationForLease}
          onClose={() => {
            setShowLeaseModal(false);
            setSelectedApplicationForLease(null);
          }}
          onCreated={() => {
            setShowLeaseModal(false);
            setSelectedApplicationForLease(null);
            onCreated();
          }}
        />
      )}

      {/* Maintenance Request Modal */}
      {showMaintenanceModal && (
        <CreateMaintenanceModal
          onClose={() => setShowMaintenanceModal(false)}
          onCreated={() => {
            setShowMaintenanceModal(false);
            onCreated();
          }}
        />
      )}

      {/* Rent Reminder Modal */}
      {showReminderModal && (
        <RentReminderModal
          onClose={() => setShowReminderModal(false)}
          onSaved={() => {
            setShowReminderModal(false);
            onCreated();
          }}
        />
      )}
    </div>
  );
}
