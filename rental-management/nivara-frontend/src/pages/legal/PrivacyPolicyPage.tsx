import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { NivaraLogo } from '../../components/ui/NivaraLogo';
import { SwitchMode } from '../../components/ui/SwitchMode';

const SECTIONS = [
  {
    title: '1. Information We Collect',
    body: 'When you register or use Nivara, we collect account information such as your name, email address, phone number, role, and authentication provider details (including Google OAuth profile identifiers when you sign in with Google). We also store property listings, rental applications, lease agreements, maintenance requests, and billing records that you submit on the platform.',
  },
  {
    title: '2. How We Use Your Information',
    body: 'We use your information to authenticate your account, enforce role-based access control, display publicly listed rental units to prospective tenants, process rental applications and leases, generate rent charges and payment ledgers, send in-app notifications and rent reminders, and coordinate maintenance work orders.',
  },
  {
    title: '3. Payment Processing & Security',
    body: 'Online rent payments are handled via Razorpay Standard Checkout. Nivara stores payment status, transaction references, Razorpay order/payment IDs, and ledger entries for accounting and receipt history, and never stores raw credit/debit card numbers or UPI PINs on its servers.',
  },
  {
    title: '4. Marketplace Visibility & Data Sharing',
    body: 'Public property discovery endpoints display only approved listing details (property name, address, type, description, images, unit availability, and rent range) without exposing private owner credentials or internal records. Personal contact details and lease records are shared only with authorized parties (such as the property owner or assigned manager for your unit).',
  },
  {
    title: '5. Uploaded Photos & Documents',
    body: 'Property photographs, site plans, and maintenance attachments uploaded by authorized users are stored securely on the server and served according to your access permissions.',
  },
  {
    title: '6. Data Security & Retention',
    body: 'Passwords and invitation passcodes are stored using strong one-way cryptographic hashing (BCrypt), and authenticated API requests are secured using signed JWT tokens. We retain lease, billing, and payment ledger records as required for operational, accounting, and legal compliance.',
  },
  {
    title: '7. Your Choices & Contact',
    body: 'You can review and update your profile details at any time from your Profile & Account page. If you have questions about your data or wish to request account updates, contact your property administrator or Nivara support.',
  },
];

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#F6F4EE] text-[#172F3B] transition-colors duration-200 dark:bg-[#111318] dark:text-[#f4f4f6]">
      <header className="border-b border-[#e5e3dc] bg-white/95 backdrop-blur-md dark:border-[#2c313d] dark:bg-[#181b22]/95">
        <div className="mx-auto flex h-[68px] max-w-4xl items-center justify-between px-5 sm:px-8">
          <Link to="/" aria-label="Nivara home">
            <NivaraLogo size="md" />
          </Link>
          <div className="flex items-center gap-4">
            <SwitchMode width={64} height={32} />
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52666b] transition hover:text-[#172F3B] dark:text-[#b4bac5] dark:hover:text-white"
            >
              <ArrowLeft size={14} />
              <span>Back to Sign Up</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="rounded-2xl border border-[#e5e3dc] bg-white p-6 shadow-sm sm:p-10 dark:border-[#2c313d] dark:bg-[#181b22]">
          <div className="flex items-center gap-3 border-b border-[#eeece6] pb-6 dark:border-[#2c313d]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#edf0e9] text-[#526b4d] dark:bg-[#252b35] dark:text-[#9bb592]">
              <ShieldCheck size={20} />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#708268]">
                Nivara Legal
              </p>
              <h1 className="font-display text-2xl font-semibold sm:text-3xl">Privacy Policy</h1>
            </div>
          </div>

          <p className="mt-4 text-xs text-[#68777a] dark:text-[#b4bac5]">
            Last updated: November 28, 2026
          </p>

          <div className="mt-8 space-y-6">
            {SECTIONS.map((section) => (
              <section key={section.title}>
                <h2 className="font-display text-lg font-semibold text-[#172F3B] dark:text-[#f4f4f6]">
                  {section.title}
                </h2>
                <p className="mt-2 text-sm leading-7 text-[#52666b] dark:text-[#b4bac5]">
                  {section.body}
                </p>
              </section>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#eeece6] pt-6 text-xs text-[#68777a] dark:border-[#2c313d] dark:text-[#b4bac5]">
            <span>© {new Date().getFullYear()} Nivara</span>
            <Link
              to="/terms"
              className="font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268] dark:text-[#f4f4f6]"
            >
              Read Terms of Service →
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

