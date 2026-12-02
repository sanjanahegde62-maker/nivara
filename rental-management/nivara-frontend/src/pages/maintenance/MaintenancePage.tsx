import { useEffect, useState } from 'react';
import { maintenanceService } from '../../services/maintenanceService';
import { propertyService } from '../../services/propertyService';
import type { MaintenanceResponse, PropertyResponse } from '../../types/api';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge, { statusForMaintenance } from '../../components/ui/StatusBadge';
import { format } from 'date-fns';
import { Plus, AlertTriangle, UserPlus, CheckCircle, CheckCheck, Clock, UserCheck, Wrench } from 'lucide-react';
import CreateMaintenanceModal from './CreateMaintenanceModal';
import AssignStaffModal from './AssignStaffModal';
import StaffInviteModal from '../properties/StaffInviteModal';
import clsx from 'clsx';
import type { Role } from '../../types/api';
import PageHeader from '../../components/ui/PageHeader';
import FilterDisclosure, { type FilterItem } from '../../components/ui/FilterDisclosure';

const STATUS_FLOW = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];

/**
 * Returns whether the current role is allowed to advance from `currentStatus`
 * to the next status in the flow.
 *
 * Business rules (from MaintenanceRequestService):
 *   OPEN → ASSIGNED        : Handled via the assign endpoint (staffId required)
 *   ASSIGNED → IN_PROGRESS : MAINTENANCE_STAFF
 *   IN_PROGRESS → RESOLVED : MAINTENANCE_STAFF
 *   RESOLVED → CLOSED      : OWNER or MANAGER
 */
function canRoleAdvance(role: Role, currentStatus: string): boolean {
  switch (currentStatus) {
    case 'OPEN':
      return false;
    case 'ASSIGNED':
      return role === 'MAINTENANCE_STAFF';
    case 'IN_PROGRESS':
      return role === 'MAINTENANCE_STAFF';
    case 'RESOLVED':
      return role === 'OWNER' || role === 'MANAGER';
    default:
      return false;
  }
}

export default function MaintenancePage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<MaintenanceResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [assigningReq, setAssigningReq] = useState<MaintenanceResponse | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteProperties, setInviteProperties] = useState<PropertyResponse[]>([]);
  const [advancing, setAdvancing] = useState<number | null>(null);
  const [advanceError, setAdvanceError] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  async function handleOpenInviteStaff() {
    try {
      const list = inviteProperties.length > 0 ? inviteProperties : await propertyService.list();
      setInviteProperties(list);
      setShowInviteModal(true);
    } catch {
      setAdvanceError('Could not load properties to issue a staff invitation.');
    }
  }

  function load() {
    setLoading(true);
    setError('');
    maintenanceService
      .list()
      .then(setRequests)
      .catch(() => setError('Failed to load maintenance requests.'))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

  async function handleAdvance(req: MaintenanceResponse) {
    const idx = STATUS_FLOW.indexOf(req.status);
    if (idx < 0 || idx >= STATUS_FLOW.length - 1) return;
    const next = STATUS_FLOW[idx + 1];
    setAdvancing(req.id);
    setAdvanceError('');
    try {
      const updated = await maintenanceService.updateStatus(req.id, next);
      setRequests((prev) => prev.map((r) => (r.id === req.id ? updated : r)));
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Failed to update status.';
      setAdvanceError(msg);
    } finally {
      setAdvancing(null);
    }
  }

  const canCreate = user?.role === 'TENANT';
  const isOwnerOrManager = user?.role === 'OWNER' || user?.role === 'MANAGER';
  const isStaff = user?.role === 'MAINTENANCE_STAFF';

  const filterItems: FilterItem[] = [
    { id: 'ALL', label: 'All Requests', icon: Wrench, count: requests.length },
    { id: 'OPEN', label: 'Open', icon: AlertTriangle, count: requests.filter((r) => r.status === 'OPEN').length },
    { id: 'ASSIGNED', label: 'Assigned', icon: UserCheck, count: requests.filter((r) => r.status === 'ASSIGNED').length },
    { id: 'IN_PROGRESS', label: 'In Progress', icon: Clock, count: requests.filter((r) => r.status === 'IN_PROGRESS').length },
    { id: 'RESOLVED', label: 'Resolved', icon: CheckCircle, count: requests.filter((r) => r.status === 'RESOLVED').length },
    { id: 'CLOSED', label: 'Closed', icon: CheckCheck, count: requests.filter((r) => r.status === 'CLOSED').length },
  ];

  const filteredRequests = statusFilter === 'ALL'
    ? requests
    : requests.filter((r) => r.status === statusFilter);

  return (
    <div>
      <PageHeader
        title="Maintenance requests"
        description="Review service requests and move each task through its authorized next step."
        action={
          <div className="flex items-center gap-3">
            {requests.length > 0 && (
              <FilterDisclosure
                items={filterItems}
                activeId={statusFilter}
                onChange={setStatusFilter}
                title="Filter by status"
              />
            )}
            {user?.role === 'OWNER' && (
              <button
                type="button"
                onClick={() => void handleOpenInviteStaff()}
                className="inline-flex h-10 items-center gap-2 border border-[#d9ded9] bg-white px-4 text-sm font-semibold text-[#172F3B] transition hover:bg-[#F6F4EE]"
              >
                <UserPlus size={16} /> Invite staff
              </button>
            )}
            {canCreate && (
              <button
                onClick={() => setShowCreate(true)}
                className="inline-flex h-10 items-center gap-2 bg-[#172F3B] px-4 text-sm font-semibold text-white transition hover:bg-[#284653] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#708268]"
              >
                <Plus size={16} /> New request
              </button>
            )}
          </div>
        }
      />

      {loading && <LoadingSpinner />}
      {error && <ErrorMessage message={error} onRetry={load} />}

      {advanceError && (
        <div role="alert" className="mb-4 border border-[#e8c9c2] bg-[#fbefec] px-4 py-3 text-sm text-[#9b4e43]">
          {advanceError}
        </div>
      )}

      {!loading && !error && requests.length === 0 && (
        <EmptyState
          message={
            isStaff
              ? 'No maintenance requests assigned to you right now. New assignments will appear here.'
              : 'No maintenance requests found.'
          }
        />
      )}

      {!loading && !error && requests.length > 0 && filteredRequests.length === 0 && (
        <EmptyState message={`No maintenance requests found with status "${statusFilter.toLowerCase().replace('_', ' ')}".`} />
      )}

      {!loading && !error && filteredRequests.length > 0 && (
        <div className="space-y-3">
          {filteredRequests.map((req) => (
            <div
              key={req.id}
              className={clsx(
                'border bg-white p-4 transition-colors sm:p-5',
                req.slaBreached && req.status !== 'RESOLVED' && req.status !== 'CLOSED'
                  ? 'border-[#e8c9c2]'
                  : 'border-[#e7e5dc]'
              )}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={clsx(
                      'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center',
                      req.priority === 'HIGH'
                        ? 'bg-[#fbefec] text-[#9b4e43]'
                        : req.priority === 'MEDIUM'
                        ? 'bg-[#f5f0e5] text-[#866e43]'
                        : 'bg-[#edf2e9] text-[#526b4d]'
                    )}
                  >
                    <AlertTriangle size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[#172F3B]">{req.description}</p>
                      {req.slaBreached && req.status !== 'RESOLVED' && req.status !== 'CLOSED' && (
                        <span className="border border-[#e8c9c2] bg-[#fbefec] px-2 py-0.5 text-[10px] font-semibold text-[#9b4e43]">
                          Past SLA target
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#738080]">
                      <span className="font-medium text-[#344e56]">
                        {req.propertyName ? `${req.propertyName} · ` : ''}Unit {req.unitNumber || `#${req.unitId}`}
                      </span>
                      <span className="font-semibold text-[#52666b]">
                        {req.priority} Priority
                      </span>
                      <span>Created {format(new Date(req.createdAt), 'MMM d, yyyy')}</span>
                      {req.dueAt && (
                        <span>Due {format(new Date(req.dueAt), 'MMM d, yyyy')}</span>
                      )}
                      {req.assignedStaffName ? (
                        <span className="text-[#526b4d] font-medium">
                          Assigned to: {req.assignedStaffName}
                        </span>
                      ) : (
                        <span className="bg-[#fbefec] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b4e43]">
                          Unassigned
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto">
                  <StatusBadge label={req.status} variant={statusForMaintenance(req.status)} />

                  {/* Owner & Manager: Assign Staff */}
                  {isOwnerOrManager && req.status === 'OPEN' && (
                    <button
                      onClick={() => setAssigningReq(req)}
                      className="flex h-8 items-center gap-1.5 bg-[#172F3B] px-3 text-xs font-semibold text-white transition hover:bg-[#284653]"
                    >
                      <UserPlus size={13} /> Assign Staff
                    </button>
                  )}

                  {/* Owner & Manager: Reassign */}
                  {isOwnerOrManager && req.status === 'ASSIGNED' && (
                    <button
                      onClick={() => setAssigningReq(req)}
                      className="flex h-8 items-center gap-1 border border-[#d9ded9] bg-white px-2.5 text-xs font-semibold text-[#52666b] transition hover:bg-[#F6F4EE]"
                    >
                      <UserPlus size={13} /> Reassign
                    </button>
                  )}

                  {/* Staff & Owner Action Button (Advance) */}
                  {user?.role && canRoleAdvance(user.role, req.status) && (
                    <button
                      onClick={() => handleAdvance(req)}
                      disabled={advancing === req.id}
                      className="h-8 bg-[#172F3B] px-3 text-xs font-semibold text-white transition hover:bg-[#284653] disabled:opacity-50"
                    >
                      {advancing === req.id
                        ? '…'
                        : req.status === 'ASSIGNED'
                        ? 'Start Work'
                        : req.status === 'IN_PROGRESS'
                        ? 'Mark Resolved'
                        : req.status === 'RESOLVED'
                        ? 'Close Request'
                        : '→ Advance'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <CreateMaintenanceModal
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); load(); }}
        />
      )}

      {assigningReq && (
        <AssignStaffModal
          request={assigningReq}
          onClose={() => setAssigningReq(null)}
          onAssigned={(updated) => {
            setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
            setAssigningReq(null);
          }}
        />
      )}

      {showInviteModal && (
        <StaffInviteModal
          properties={inviteProperties}
          preselectedRole="MAINTENANCE_STAFF"
          onClose={() => setShowInviteModal(false)}
        />
      )}
    </div>
  );
}
