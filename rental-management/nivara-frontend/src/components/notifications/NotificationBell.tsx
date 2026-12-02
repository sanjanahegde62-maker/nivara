import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Clock, ExternalLink } from 'lucide-react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { notificationService } from '../../services/notificationService';
import type { InAppNotificationResponse } from '../../types/api';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<InAppNotificationResponse[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const fetchUnreadCount = async () => {
    try {
      const count = await notificationService.getUnreadCount();
      setUnreadCount(count);
    } catch {
      // ignore in background
    }
  };

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const data = await notificationService.list();
      setNotifications(data);
      const unread = data.filter((n) => !n.isRead).length;
      setUnreadCount(unread);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchUnreadCount();
    const interval = setInterval(() => {
      void fetchUnreadCount();
    }, 15000);
    const handleFocus = () => {
      void fetchUnreadCount();
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  useEffect(() => {
    if (open) {
      void fetchNotifications();
    }
  }, [open]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleMarkAsRead = async (notification: InAppNotificationResponse) => {
    if (!notification.isRead) {
      try {
        await notificationService.markAsRead(notification.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }

    if (notification.actionUrl) {
      setOpen(false);
      navigate(notification.actionUrl);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const formatTime = (isoString: string) => {
    try {
      return formatDistanceToNow(parseISO(isoString), { addSuffix: true });
    } catch {
      return 'recently';
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-sm text-[#52666b] transition hover:bg-[#F6F4EE] hover:text-[#172F3B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#708268]"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#9b4e43] px-1 text-[9px] font-bold text-white shadow-sm animate-pulse">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-md border border-[#e5e3dc] bg-white shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#e5e3dc] bg-[#faf9f5] px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[#172F3B]">Notifications</h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#edf0e9] px-2 py-0.5 text-[10px] font-semibold text-[#607857]">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#526b5a] hover:text-[#172F3B] hover:underline"
              >
                <CheckCheck size={13} />
                Mark all read
              </button>
            )}
          </div>

          <div data-lenis-prevent className="max-h-[360px] overflow-y-auto divide-y divide-[#eeece6]">
            {loading ? (
              <div className="p-6 text-center text-xs text-[#84908d]">
                <div className="mx-auto mb-2 h-4 w-4 animate-spin rounded-full border-2 border-[#708268] border-t-transparent" />
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell size={24} className="mx-auto mb-2 text-[#b0bbb7]" />
                <p className="text-xs font-semibold text-[#344e56]">All caught up!</p>
                <p className="mt-1 text-[11px] text-[#84908d]">
                  You have no new alerts or rent reminders at this time.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => void handleMarkAsRead(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      void handleMarkAsRead(n);
                    }
                  }}
                  className={`group flex items-start gap-3 p-3.5 text-left transition-colors cursor-pointer ${n.isRead ? 'bg-white hover:bg-[#faf9f5]' : 'bg-[#f7f9f6] hover:bg-[#edf2ea]'
                    }`}
                >
                  <div className="mt-1">
                    {!n.isRead ? (
                      <span className="block h-2 w-2 rounded-full bg-[#526b5a]" />
                    ) : (
                      <span className="block h-2 w-2 rounded-full bg-transparent" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className={`text-xs font-semibold truncate ${n.isRead ? 'text-[#344e56]' : 'text-[#172F3B]'}`}>
                        {n.title}
                      </p>
                      <span className="flex items-center gap-1 text-[10px] text-[#84908d] shrink-0">
                        <Clock size={11} />
                        {formatTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#556366] line-clamp-2">
                      {n.message}
                    </p>
                    {n.actionUrl && (
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#526b5a] group-hover:text-[#172F3B]">
                        View details <ExternalLink size={10} />
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
