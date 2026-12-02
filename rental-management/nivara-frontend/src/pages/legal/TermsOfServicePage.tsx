import { Link } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import { NivaraLogo } from '../../components/ui/NivaraLogo';
import { SwitchMode } from '../../components/ui/SwitchMode';

const SECTIONS = [
  {
    title: '1. Acceptance of Terms',
    body: 'By accessing or using Nivara (including our property discovery marketplace, tenant portal, owner/manager workspace, and rent billing services), you agree to be bound by these Terms of Service. If you do not agree, do not use the platform.',
  },
  {
    title: '2. Accounts, Roles & Access Control',
    body: 'Nivara supports distinct workspace roles: Tenant, Property Owner, Property Manager, and Maintenance Staff. You are responsible for maintaining the confidentiality of your login credentials, Google sign-in session, and any unique team invite codes or passcodes issued to you. Property Managers and Maintenance Staff may only access properties and work orders explicitly assigned to them.',
  },
  {
    title: '3. Property Listings & Applications',
    body: 'Property Owners and authorized Managers are responsible for the accuracy of property descriptions, photographs, unit availability, and monthly rent amounts. Submitting a rental application through Nivara does not guarantee lease approval; owners retain full discretion to approve or decline applications.',
  },
  {
    title: '4. Leases, Rent Billing & Payments',
    body: 'Monthly rent charges, payment schedules, partial payments, and overdue notices are governed by the terms of the lease recorded on Nivara. Online rent payments are processed through integrated payment gateways (such as Razorpay) or recorded by authorized property managers. Payment receipts and ledger entries reflect confirmed transactions.',
  },
  {
    title: '5. Maintenance Requests',
    body: 'Tenants may submit maintenance requests with descriptions and supporting images for their leased units. Owners, Managers, and assigned Maintenance Staff use the platform to track, update, and resolve work orders in a timely manner.',
  },
  {
    title: '6. Prohibited Conduct',
    body: 'You agree not to misrepresent property ownership, submit fraudulent applications, attempt unauthorized access to other users’ private data, upload malicious files, or interfere with the availability and security of the Nivara platform.',
  },
  {
    title: '7. Limitation of Liability',
    body: 'Nivara provides software tools to facilitate rental discovery, lease administration, maintenance tracking, and rent collection. Nivara is not a party to rental agreements between owners and tenants and is not liable for disputes arising out of property conditions, lease performance, or third-party payment gateway outages.',
  },
  {
    title: '8. Changes & Contact',
    body: 'We may update these Terms of Service from time to time. Continued use of Nivara after updates constitutes acceptance of the revised terms. For questions regarding these terms, contact your workspace administrator or Nivara support.',
  },
];

export default function TermsOfServicePage() {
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
              <FileText size={20} />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#708268]">
                Nivara Legal
              </p>
              <h1 className="font-display text-2xl font-semibold sm:text-3xl">Terms of Service</h1>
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
              to="/privacy"
              className="font-semibold text-[#172F3B] underline decoration-[#a9b5a2] underline-offset-4 hover:text-[#708268] dark:text-[#f4f4f6]"
            >
              Read Privacy Policy →
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

