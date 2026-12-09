import { useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSearch,
  FileText,
  Flame,
  GitCompare,
  Globe,
  HelpCircle,
  Keyboard,
  Lock,
  Menu,
  Moon,
  Play,
  Rocket,
  Scale,
  ScanText,
  Search,
  Server,
  ShieldCheck,
  Sun,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import type { DashboardMetrics, DocumentRecord, PlatformConfig } from '../types.ts';
import { DEFAULT_PLATFORM_CONFIG } from '../types.ts';
import type { NavTab } from './Sidebar.tsx';
import { BkLogo } from './BkLogo.tsx';
import { HeroScannerStage } from './HeroScannerStage.tsx';
import { PartnerLogosStrip } from './PartnerLogosStrip.tsx';
import { InteractiveDataEntryPreview } from './InteractiveDataEntryPreview.tsx';
import { DocumentProcessingMatrix } from './DocumentProcessingMatrix.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import usecaseFinanceImg from '../assets/images/usecase_finance_1796670012022.jpg';
import usecaseLegalImg from '../assets/images/usecase_legal_1796670012751.jpg';
import usecaseEnterpriseImg from '../assets/images/usecase_enterprise_1796670012195.jpg';
import usecaseHealthcareImg from '../assets/images/usecase_healthcare_1796670014517.jpg';
import earthHorizonImg from '../assets/images/earth_network_horizon_1796673879207.jpg';
import { VerticalFeatureShowcase } from './VerticalFeatureShowcase.tsx';
import { RoiEfficiencyCalculator } from './RoiEfficiencyCalculator.tsx';
import { AuthModal } from './AuthModal.tsx';

export interface CmsBranding {
  siteName?: string;
  tagline?: string;
  heroTitle?: string;
  heroSubtitle?: string;
}

interface LandingPageProps {
  metrics: DashboardMetrics | null;
  documents: DocumentRecord[];
  onEnterDashboard: (tab?: NavTab) => void;
  onOpenAuth?: (mode: 'signin' | 'signup') => void;
  onInspectDocument: (doc: DocumentRecord) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  lang: 'en' | 'bn';
  onToggleLang: () => void;
  cmsBranding?: CmsBranding | null;
  platformConfig?: PlatformConfig;
}

type ModalType =
  | 'demo'
  | 'pricing'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'security'
  | 'features'
  | 'solutions'
  | 'resources'
  | null;

export function LandingPage({
  metrics,
  documents,
  onEnterDashboard,
  onOpenAuth,
  onInspectDocument,
  darkMode,
  onToggleDarkMode,
  lang,
  onToggleLang,
  cmsBranding,
  platformConfig = DEFAULT_PLATFORM_CONFIG,
}: LandingPageProps) {
  const { user, signInWithGoogle, signOutUser } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSuccess, setNewsletterSuccess] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [previewTab, setPreviewTab] = useState<'overview' | 'data_entry' | 'cross_verify' | 'analytics'>('overview');
  const [previewSearch, setPreviewSearch] = useState('');

  const hp = platformConfig?.homepage ?? DEFAULT_PLATFORM_CONFIG.homepage;
  const pricing = platformConfig?.pricing ?? DEFAULT_PLATFORM_CONFIG.pricing;
  const effectiveDescription = hp.heroDescription || cmsBranding?.heroSubtitle || DEFAULT_PLATFORM_CONFIG.homepage.heroDescription;
  const effectiveTagline = hp.tagline || cmsBranding?.tagline || DEFAULT_PLATFORM_CONFIG.homepage.tagline;

  const openAuth = (mode: 'signin' | 'signup' = 'signin') => {
    if (onOpenAuth) {
      onOpenAuth(mode);
      return;
    }
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const totalDocs = metrics?.totalDocuments ?? 48250;
  const successRate = metrics?.successRate ?? 98.7;
  const avgProcessing = ((metrics?.avgProcessingTimeMs ?? 2400) / 1000).toFixed(1);
  const reviewRate = metrics?.requiresReviewRate ?? 1.3;

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    if (newsletterEmail.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newsletterEmail)) {
      setNewsletterSuccess(true);
      setTimeout(() => setNewsletterSuccess(false), 5000);
      setNewsletterEmail('');
    }
  };

  const workflowSteps = [
    {
      num: 1,
      title: 'Upload Documents',
      desc: 'PDF, JPG, PNG, TIFF, DOCX, XLSX, CSV',
      tab: 'upload' as NavTab,
      icon: UploadCloud,
    },
    {
      num: 2,
      title: 'BK Data Entry',
      desc: 'Blur recovery & multilingual layout copy',
      tab: 'data_entry' as NavTab,
      icon: Keyboard,
    },
    {
      num: 3,
      title: 'Extract & Validate',
      desc: 'Structured JSON & invariant math audit',
      tab: 'validation' as NavTab,
      icon: ShieldCheck,
    },
    {
      num: 4,
      title: 'Compare Documents',
      desc: 'PDF-PDF & PDF-Excel reconciliation',
      tab: 'cross_verify' as NavTab,
      icon: Scale,
    },
    {
      num: 5,
      title: 'Search Instantly',
      desc: 'Hybrid semantic & keyword retrieval',
      tab: 'search' as NavTab,
      icon: FileSearch,
    },
    {
      num: 6,
      title: 'Get Insights',
      desc: 'Throughput metrics & export reports',
      tab: 'analytics' as NavTab,
      icon: BarChart3,
    },
  ];

  const useCases = [
    {
      title: 'Finance & Accounting',
      desc: 'Automate invoice processing & reconciliation',
      img: usecaseFinanceImg,
      tab: 'cross_verify' as NavTab,
    },
    {
      title: 'Legal & Compliance',
      desc: 'Verify and organize critical documents',
      img: usecaseLegalImg,
      tab: 'validation' as NavTab,
    },
    {
      title: 'Enterprise Operations',
      desc: 'Optimize workflows across departments',
      img: usecaseEnterpriseImg,
      tab: 'upload' as NavTab,
    },
    {
      title: 'Healthcare',
      desc: 'Manage medical records with confidence',
      img: usecaseHealthcareImg,
      tab: 'search' as NavTab,
    },
  ];

  const scrollToSection = (targetId: string) => {
    if (targetId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen overflow-x-hidden bg-[#F0F5FF] text-slate-900 transition-colors duration-200 dark:bg-[#03091E] dark:text-slate-100">
      {/* 1. TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#040C24]/95 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-[1360px] items-center justify-between gap-4 px-4 sm:gap-6 sm:px-6">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => scrollToSection('top')}
            className="shrink-0 cursor-pointer focus-visible:outline-none"
          >
            <BkLogo size={34} lightText />
          </button>

          {/* Center Navigation Links */}
          <nav className="hidden items-center gap-5 text-sm font-medium text-slate-200 lg:flex">
            <button
              type="button"
              onClick={() => scrollToSection('top')}
              className="relative cursor-pointer whitespace-nowrap shrink-0 text-white after:absolute after:-bottom-2 after:left-0 after:h-0.5 after:w-full after:bg-[#0066FF]"
            >
              Home
            </button>

            {hp.navLinks.features && (
              <button
                type="button"
                onClick={() => setActiveModal('features')}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors hover:text-white"
              >
                <span>Features</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
            )}

            {hp.navLinks.solutions && (
              <button
                type="button"
                onClick={() => setActiveModal('solutions')}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors hover:text-white"
              >
                <span>Solutions</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
            )}

            {hp.navLinks.pricing && (
              <button
                type="button"
                onClick={() => scrollToSection('pricing')}
                className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-white"
              >
                Pricing
              </button>
            )}

            {hp.navLinks.faq && hp.sections.showFaqSection && (
              <button
                type="button"
                onClick={() => scrollToSection('faq')}
                className="cursor-pointer whitespace-nowrap shrink-0 transition-colors hover:text-white"
              >
                FAQ
              </button>
            )}

            {hp.navLinks.resources && (
              <button
                type="button"
                onClick={() => setActiveModal('resources')}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors hover:text-white"
              >
                <span>Resources</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
            )}

            {hp.navLinks.about && (
              <button
                type="button"
                onClick={() => setActiveModal('about')}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
              >
                About
              </button>
            )}
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-3">
            {/* Language Selector Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
              >
                <Globe className="h-4 w-4 text-slate-300" />
                <span>{lang === 'en' ? 'EN' : 'BN'}</span>
                <ChevronDown className="h-3 w-3 text-slate-400" />
              </button>
              {langMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-32 rounded-xl border border-white/15 bg-[#071746] py-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      if (lang !== 'en') onToggleLang();
                      setLangMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-xs ${
                      lang === 'en' ? 'bg-[#0066FF] text-white font-bold' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>English (EN)</span>
                    {lang === 'en' && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (lang !== 'bn') onToggleLang();
                      setLangMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-xs ${
                      lang === 'bn' ? 'bg-[#0066FF] text-white font-bold' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>বাংলা (BN)</span>
                    {lang === 'bn' && <Check className="h-3.5 w-3.5" />}
                  </button>
                </div>
              )}
            </div>

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-slate-200 transition-colors hover:bg-white/10"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Sign In Button / User Avatar */}
            {user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="max-w-[120px] truncate text-xs font-medium text-slate-300">
                  {user.displayName || user.email?.split('@')[0]}
                </span>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              hp.navLinks.signInButton && (
                <button
                  type="button"
                  onClick={() => openAuth('signin')}
                  className="hidden rounded-xl border border-white/25 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 sm:inline-flex whitespace-nowrap"
                >
                  Sign In
                </button>
              )
            )}

            {/* Primary CTA: "Get Started Free ➔" */}
            {hp.navLinks.getStartedButton && (
              <button
                type="button"
                onClick={() => {
                  if (user) {
                    onEnterDashboard('upload');
                  } else {
                    openAuth('signup');
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-[#0066FF]/35 transition-all hover:bg-[#0052D6] sm:px-5 sm:py-2.5 whitespace-nowrap"
              >
                <span>{user ? 'Open Dashboard' : 'Get Started Free'}</span>
                <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            )}

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-slate-200 lg:hidden"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileNavOpen && (
          <div className="border-t border-white/10 bg-[#050F2C] px-5 py-4 lg:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  scrollToSection('top');
                }}
                className="py-1 text-left cursor-pointer"
              >
                Home
              </button>
              {hp.navLinks.features && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setActiveModal('features');
                  }}
                  className="flex items-center justify-between py-1 text-left"
                >
                  <span>Features</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              )}
              {hp.navLinks.solutions && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setActiveModal('solutions');
                  }}
                  className="flex items-center justify-between py-1 text-left"
                >
                  <span>Solutions</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              )}
              {hp.navLinks.pricing && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    scrollToSection('pricing');
                  }}
                  className="py-1 text-left cursor-pointer"
                >
                  Pricing
                </button>
              )}
              {hp.navLinks.faq && hp.sections.showFaqSection && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    scrollToSection('faq');
                  }}
                  className="py-1 text-left cursor-pointer"
                >
                  FAQ
                </button>
              )}
              {hp.navLinks.about && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setActiveModal('about');
                  }}
                  className="py-1 text-left"
                >
                  About
                </button>
              )}
              {!user && hp.navLinks.signInButton && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    openAuth('signin');
                  }}
                  className="mt-1 rounded-xl border border-white/20 px-4 py-2 text-center text-xs font-semibold text-white"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 2. HERO SECTION */}
      <section
        id="top"
        className="relative overflow-hidden bg-gradient-to-br from-[#040C24] via-[#071848] to-[#0A246A] pb-24 pt-14 text-white sm:pb-28 sm:pt-18 lg:min-h-[700px] lg:pt-20"
      >
        {/* Subtle Animated Architectural Grid */}
        <div
          aria-hidden="true"
          className="animate-grid-drift pointer-events-none absolute -inset-12 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(56, 189, 248, 0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.2) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        {/* Ambient Optical Glows */}
        <div
          aria-hidden="true"
          className="animate-ambient-float pointer-events-none absolute -left-20 top-12 h-96 w-96 rounded-full bg-[#0066FF]/25 blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 bottom-10 h-[480px] w-[480px] rounded-full bg-[#00D2FF]/15 blur-[140px]"
        />

        <div className="relative mx-auto grid max-w-[1360px] grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          {/* Hero Left Column: Headline, Subtitle, CTAs & 3 Trust Metrics */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            {/* Clean Typographic Eyebrow */}
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#38BDF8]">
              <Zap className="h-3.5 w-3.5 text-[#00E5FF]" />
              <span>{hp.badgeText}</span>
            </div>

            {/* Main Headline */}
            <h1 className="mt-4 font-display text-[clamp(2.75rem,5.5vw,4.5rem)] font-extrabold leading-[1.04] tracking-tight text-white">
              {hp.heroHeadline}{' '}
              <span className="italic bg-gradient-to-r from-[#2E88FF] to-[#00D2FF] bg-clip-text text-transparent">
                {hp.heroAccentWord}
              </span>
            </h1>

            {/* Sub-headline */}
            <div className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {hp.heroSubheadline}{' '}
              <span className="text-[#00D2FF]">{hp.heroAccentSubheadline}</span>
            </div>

            {/* Description Copy */}
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {effectiveDescription}
            </p>

            {/* Dual CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  if (user) {
                    onEnterDashboard('upload');
                  } else {
                    openAuth('signup');
                  }
                }}
                className="group inline-flex items-center gap-2.5 rounded-xl bg-[#0066FF] px-6 py-3.5 text-sm font-bold text-white shadow-xl shadow-[#0066FF]/35 transition-all hover:bg-[#0052D6]"
              >
                <Rocket className="h-4 w-4" />
                <span>{hp.primaryCtaText}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('demo')}
                className="inline-flex items-center gap-2.5 rounded-xl border border-white/20 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/15"
              >
                <Play className="h-4 w-4 text-[#00E5FF] fill-[#00E5FF]" />
                <span>{hp.secondaryCtaText}</span>
              </button>
            </div>

            {/* 3 Trust Metrics Directly Below CTAs */}
            {hp.sections.showHeroStats && (
              <div className="mt-10 flex flex-wrap items-center gap-8 border-t border-white/10 pt-7">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0066FF]/20 text-[#38BDF8]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold tabular-nums text-white">99.9%</div>
                    <div className="text-xs text-slate-300">Accuracy</div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0066FF]/20 text-[#38BDF8]">
                    <Flame className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold tabular-nums text-white">10x</div>
                    <div className="text-xs text-slate-300">Faster Processing</div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0066FF]/20 text-[#38BDF8]">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold text-white">Enterprise-Grade</div>
                    <div className="text-xs text-slate-300">Security</div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>

          {/* Hero Right Column: Interactive 3D Holographic Scanning Stage */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <HeroScannerStage lang={lang} />
          </motion.div>
        </div>
      </section>

      {/* 3. TRUSTED BY LEADING ORGANIZATIONS STRIP */}
      {hp.sections.showPartnerLogos && <PartnerLogosStrip />}

      {/* 4. COMPLETE DOCUMENT INTELLIGENCE SOLUTION (6 Interlinked Steps) */}
      {hp.sections.showWorkflowSteps && (
        <section id="features" className="mx-auto max-w-[1360px] px-4 py-16 sm:px-6 sm:py-20">
          <div className="text-center">
            <div className="text-xs font-semibold tracking-wide text-[#0066FF] dark:text-sky-400">
              End-to-End Pipeline
            </div>

            <h2 className="mt-2 font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance]">
              Complete <span className="text-[#0066FF]">Document Intelligence</span> Solution
            </h2>

            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 sm:text-base">
              From raw scans and blurry files to verified spreadsheets, DOCX, and structured decisions.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
            {workflowSteps.map((step, idx) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="relative flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => onEnterDashboard(step.tab)}
                    className="group relative flex h-full w-full flex-col items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-5 text-center shadow-xs transition-all duration-150 hover:-translate-y-1 hover:border-[#0066FF] hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500"
                  >
                    <div className="flex flex-col items-center">
                      <span className="mb-3 flex h-7 w-7 items-center justify-center rounded-full bg-[#0066FF] font-mono text-xs font-bold tabular-nums text-white shadow-xs">
                        0{step.num}
                      </span>

                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EBF3FF] text-[#0066FF] transition-colors group-hover:bg-[#0066FF] group-hover:text-white dark:bg-blue-950/70 dark:text-sky-400">
                        <Icon className="h-7 w-7 stroke-[2]" />
                      </div>

                      <h3 className="mt-4 font-display text-sm font-bold text-slate-900 dark:text-white">
                        {step.title}
                      </h3>

                      <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {step.desc}
                      </p>
                    </div>

                    <span className="mt-4 inline-flex items-center gap-1 text-[11px] font-bold text-[#0066FF] opacity-80 transition-opacity group-hover:opacity-100 dark:text-sky-400">
                      <span>Open tool</span>
                      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>

                  {idx < workflowSteps.length - 1 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 text-slate-300 dark:text-slate-700 lg:block"
                    >
                      <ArrowRight className="h-4 w-4 stroke-[2]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4B. INTERACTIVE BK DATA ENTRY RECOVERY & RECONSTRUCTION LAB */}
      <InteractiveDataEntryPreview lang={lang} onSelectTab={onEnterDashboard} />

      {/* 4C. UNIVERSAL FORMAT PROCESSING MATRIX & ENGINE COMPARISON */}
      <DocumentProcessingMatrix onSelectTab={onEnterDashboard} />

      {/* Dynamic Vertical Feature Slideshow Showcase */}
      {hp.sections.showFeatureShowcase && <VerticalFeatureShowcase onSelectTab={onEnterDashboard} />}

      {/* 5. INTERACTIVE WORKSPACE PREVIEW & PERFORMANCE HIGHLIGHTS */}
      {hp.sections.showDashboardPreview && (
      <section
        id="dashboard-preview"
        className="border-y border-slate-200/90 bg-[#F4F8FD] py-20 dark:border-slate-800/80 dark:bg-[#020718] sm:py-24"
      >
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          {/* Left Column: Interactive Live Dashboard Preview */}
          <div className="relative lg:col-span-7">
            <div className="mb-3 text-xs font-semibold tracking-wide text-[#0066FF] dark:text-sky-400">
              Interactive Workspace Preview · Click tabs to explore
            </div>

            <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-950">
              <div className="grid grid-cols-1 md:grid-cols-12">
                {/* Interactive Mini Sidebar */}
                <div className="flex flex-col justify-between bg-[#071333] p-4 text-xs text-slate-300 md:col-span-4">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2 font-bold text-white">
                      <BkLogo size={24} lightText />
                    </div>

                    <div className="grid grid-cols-2 gap-1 md:grid-cols-1">
                      {(
                        [
                          { id: 'overview', label: 'Overview', icon: BarChart3 },
                          { id: 'data_entry', label: 'BK Data Entry', icon: Keyboard },
                          { id: 'cross_verify', label: 'Cross-Verify', icon: GitCompare },
                          { id: 'analytics', label: 'Analytics', icon: ScanText },
                        ] as const
                      ).map((item) => {
                        const ItemIcon = item.icon;
                        const active = previewTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setPreviewTab(item.id)}
                            className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#0066FF] text-white'
                                : 'text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <ItemIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-6 hidden items-center gap-2 border-t border-white/10 pt-3 text-[11px] md:flex">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                      <Server className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-white">Multi-Engine AI</div>
                      <div className="text-[10px] text-emerald-400">Gemini 4 + Fallback</div>
                    </div>
                  </div>
                </div>

                {/* Interactive Main Preview Viewport */}
                <div className="space-y-4 p-5 md:col-span-8">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <div className="flex flex-1 items-center gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-900">
                      <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <input
                        type="text"
                        value={previewSearch}
                        onChange={(e) => setPreviewSearch(e.target.value)}
                        placeholder="Filter preview records (e.g. INV, Freight, Metro)..."
                        aria-label="Filter preview documents"
                        className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-200"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onEnterDashboard(previewTab === 'overview' ? 'dashboard' : previewTab)}
                      className="rounded-lg bg-[#0066FF]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#0066FF] hover:bg-[#0066FF]/20 whitespace-nowrap shrink-0 dark:text-sky-400"
                    >
                      Open App
                    </button>
                  </div>

                  <div>
                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {previewTab === 'overview'
                        ? 'Document Processing Hub'
                        : previewTab === 'data_entry'
                          ? 'BK Data Entry · Reconstruction Queue'
                          : previewTab === 'cross_verify'
                            ? 'PDF ↔ Excel Ledger Audit'
                            : 'Throughput & Confidence Telemetry'}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {previewTab === 'data_entry'
                        ? 'Non-destructive image enhancement & multilingual human verification'
                        : 'Live multi-format pipeline throughput and accuracy metrics'}
                    </p>
                  </div>

                  {/* KPI Strip */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center gap-1.5 text-[#0066FF]">
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate text-[10px] text-slate-500">Documents</span>
                      </div>
                      <div className="mt-1 font-display text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {totalDocs.toLocaleString()}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center gap-1.5 text-[#10B981]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate text-[10px] text-slate-500">Accuracy</span>
                      </div>
                      <div className="mt-1 font-display text-sm font-bold tabular-nums text-[#10B981]">
                        {successRate}%
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center gap-1.5 text-[#F59E0B]">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate text-[10px] text-slate-500">Avg Latency</span>
                      </div>
                      <div className="mt-1 font-display text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {avgProcessing}s
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-center gap-1.5 text-[#EF4444]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate text-[10px] text-slate-500">Review Rate</span>
                      </div>
                      <div className="mt-1 font-display text-sm font-bold tabular-nums text-[#EF4444]">
                        {reviewRate}%
                      </div>
                    </div>
                  </div>

                  {/* Interactive Trend Chart & Breakdown / Live Sample Rows */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:col-span-7">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-200">
                        <span>
                          {previewTab === 'data_entry'
                            ? 'OCR Confidence Recovery Curve'
                            : 'Processing Throughput Trend'}
                        </span>
                        <span className="font-mono text-[10px] text-[#0066FF] tabular-nums">+24%</span>
                      </div>
                      <svg viewBox="0 0 280 96" className="mt-2 h-24 w-full" aria-hidden="true">
                        {[20, 48, 76].map((y) => (
                          <line
                            key={y}
                            x1="12"
                            y1={y}
                            x2="274"
                            y2={y}
                            stroke="currentColor"
                            className="text-slate-100 dark:text-slate-800"
                            strokeWidth="1"
                          />
                        ))}
                        <motion.path
                          key={previewTab}
                          d={
                            previewTab === 'data_entry'
                              ? 'M 15 78 C 55 62, 95 44, 138 36 C 180 28, 225 20, 272 14'
                              : previewTab === 'cross_verify'
                                ? 'M 15 72 C 60 68, 90 58, 138 42 C 185 26, 230 28, 272 18'
                                : 'M 15 80 C 60 72, 95 52, 138 56 C 180 60, 215 30, 272 16'
                          }
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                          fill="none"
                          stroke="#0066FF"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                        <motion.path
                          key={`${previewTab}-sec`}
                          d="M 15 86 C 65 80, 105 68, 145 70 C 190 72, 220 46, 272 30"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                          fill="none"
                          stroke="#10B981"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:col-span-5">
                      <div className="mb-2 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                        Recent Queue Activity
                      </div>
                      <div className="space-y-1.5 text-[10px]">
                        {(documents.length > 0
                          ? documents
                              .filter((d) =>
                                !previewSearch.trim()
                                  ? true
                                  : d.filename.toLowerCase().includes(previewSearch.toLowerCase())
                              )
                              .slice(0, 3)
                              .map((d) => ({
                                id: d.id,
                                label: d.filename,
                                meta: `${d.fileType} · ${d.status}`,
                                docRef: d as DocumentRecord | null,
                              }))
                          : [
                              { id: 's1', label: 'INV-2026-0842.pdf', meta: 'Verified · 99.9%', docRef: null },
                              { id: 's2', label: 'Dhaka_Voucher_BN.png', meta: 'BK Data Entry · 99.4%', docRef: null },
                              { id: 's3', label: 'Freight_Ledger.xlsx', meta: 'Matched · 100%', docRef: null },
                            ].filter((r) =>
                              !previewSearch.trim()
                                ? true
                                : r.label.toLowerCase().includes(previewSearch.toLowerCase())
                            )
                        ).map((row) => (
                          <button
                            key={row.id}
                            type="button"
                            onClick={() =>
                              row.docRef ? onInspectDocument(row.docRef) : onEnterDashboard(previewTab === 'overview' ? 'documents' : previewTab)
                            }
                            className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-left transition-colors hover:bg-blue-50 dark:bg-slate-800/70 dark:hover:bg-slate-800"
                          >
                            <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                              {row.label}
                            </span>
                            <span className="ml-2 shrink-0 font-mono text-[9px] text-[#0066FF] dark:text-sky-400">
                              {row.meta}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: "Built for Performance, Designed for Scale" */}
          <div className="lg:col-span-5">
            <div className="text-xs font-semibold tracking-wide text-[#0066FF] dark:text-sky-300">
              Why Choose BK ScanAI
            </div>

            <h2 className="mt-2 font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance]">
              Built for Performance,{' '}
              <span className="text-[#0066FF]">Designed for Scale</span>
            </h2>

            <ul className="mt-7 space-y-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 sm:text-base">
              {[
                'Ultra-High Accuracy with Multimodal Vision AI',
                'Support for 1,000+ Page Chunked PDFs',
                'BK Data Entry with Non-Destructive Blur Recovery',
                'Smart Math Validation & Duplicate Detection',
                'Multilingual Support (English, Bengali, Arabic, Hindi)',
                'Export to DOCX, XLSX, Unicode PDF, JSON & TXT',
              ].map((item) => (
                <li key={item} className="flex items-center gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0066FF] text-white">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8">
              <button
                type="button"
                onClick={() => onEnterDashboard('dashboard')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#0066FF]/30 transition-all hover:bg-[#0052D6] whitespace-nowrap"
              >
                <span>Explore Full Workspace</span>
                <ArrowRight className="h-4 w-4 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* Interactive ROI & Efficiency Calculator */}
      {hp.sections.showRoiCalculator && <RoiEfficiencyCalculator onSelectTab={onEnterDashboard} />}

      {/* 6. "POWERING A SMARTER DIGITAL WORKPLACE" (4 Cards Grid) */}
      {hp.sections.showUseCases && (
      <section id="solutions" className="mx-auto max-w-[1360px] px-4 py-20 sm:px-6 sm:py-24">
        {/* Top Badge, Headline & "Discover Use Cases ➔" Button */}
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div>
            <div className="text-xs font-semibold tracking-wide text-[#0066FF] dark:text-sky-400">
              Industry Solutions
            </div>

            <h2 className="mt-2 font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance]">
              Powering a Smarter <span className="text-[#0066FF]">Digital Workplace</span>
            </h2>

            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
              From finance and accounting to compliance and operations, BK ScanAI helps organizations
              streamline document workflows and make data-driven decisions.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onEnterDashboard('documents')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-5 py-3 text-xs font-bold text-white shadow-md shadow-[#0066FF]/25 transition-all hover:bg-[#0052D6] whitespace-nowrap shrink-0"
          >
            <span>Discover Use Cases</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 4 Cards Grid (Finance, Legal, Enterprise, Healthcare) */}
        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {useCases.map((uc) => (
            <button
              key={uc.title}
              type="button"
              onClick={() => onEnterDashboard(uc.tab)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-left shadow-xs transition-all duration-200 hover:-translate-y-1.5 hover:border-[#0066FF] hover:shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
              {/* Card Image */}
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <img
                  src={uc.img}
                  alt={uc.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>

              {/* Title, Description & Action Footer */}
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {uc.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {uc.desc}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-bold text-[#0066FF] dark:text-sky-400">
                  <span>Launch workflow</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
      )}

      {/* Dedicated Homepage Subscription Pricing Matrix */}
      {hp.sections.showPricingSection && (
      <section id="pricing" className="mx-auto max-w-[1360px] px-4 py-20 sm:px-6 sm:py-24">
        <div className="text-center">
          <div className="text-xs font-semibold tracking-wide text-[#0066FF] dark:text-sky-400">
            Transparent Licensing
          </div>

          <h2 className="mt-2 font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance]">
            Activate Your <span className="text-[#0066FF]">Document Intelligence</span> License
          </h2>

          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 sm:text-base">
            Instant activation inside your workspace dashboard with live document quotas and Cloud SQL persistence.
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-6 inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-[#0066FF] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                billingCycle === 'annual'
                  ? 'bg-[#0066FF] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Yearly Billing (Save up to 34%)
            </button>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {/* 1. Starter Plan */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-7 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Starter Pilot
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Free Pilot
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Ideal for testing, development, and pilot evaluation runs.
              </p>
              <div className="mt-6 flex items-baseline gap-1 border-b border-slate-100 pb-6 dark:border-slate-800">
                <span className="font-display text-4xl font-black text-slate-900 dark:text-white">
                  ${pricing.starterMonthly}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {billingCycle === 'annual' ? '/ month (billed yearly)' : '/ month'}
                </span>
              </div>
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <Zap className="h-4 w-4 text-[#0066FF]" />
                <span>{pricing.starterDocs.toLocaleString()} documents / month</span>
              </div>
              <ul className="mt-6 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>Max 10 pages per PDF</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>Digital PDF & standard image OCR</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>Basic REST API endpoints</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>Standard community support</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onEnterDashboard('subscription')}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <span>Activate Starter in Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* 2. Professional Plan (Recommended) */}
          <div className="relative flex flex-col justify-between rounded-3xl border-2 border-[#0066FF] bg-white p-7 shadow-xl shadow-[#0066FF]/10 dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Professional Team
                </span>
                <span className="text-xs font-bold text-[#0066FF] dark:text-sky-400">
                  Most Popular
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                For finance, accounting, and high-volume enterprise operations.
              </p>
              <div className="mt-6 flex items-baseline gap-1 border-b border-slate-100 pb-6 dark:border-slate-800">
                <span className="font-display text-4xl font-black text-slate-900 dark:text-white">
                  ${billingCycle === 'annual' ? pricing.proAnnual : pricing.proMonthly}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {billingCycle === 'annual'
                    ? `/ month (billed $${pricing.proAnnual * 12}/yr)`
                    : '/ month'}
                </span>
              </div>
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-blue-50 p-2.5 text-xs font-semibold text-[#0066FF] dark:bg-blue-950/60 dark:text-sky-300">
                <Zap className="h-4 w-4 text-[#0066FF]" />
                <span>{pricing.proDocs.toLocaleString()} documents / month</span>
              </div>
              <ul className="mt-6 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>1,000+ page chunked PDF streaming</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>PDF ↔ Excel Cross-Verification</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>Cloud SQL PostgreSQL persistence</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>High-speed multimodal OCR queue & SSE</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>Priority 24/7 technical support</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onEnterDashboard('subscription')}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0066FF] py-3 text-xs font-bold text-white shadow-lg shadow-[#0066FF]/30 transition-colors hover:bg-[#0052D6]"
            >
              <span>Activate Professional in Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* 3. Enterprise Elite */}
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-7 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Enterprise Elite
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Dedicated
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Custom clusters, isolated VPC deployments, and custom schemas.
              </p>
              <div className="mt-6 flex items-baseline gap-1 border-b border-slate-100 pb-6 dark:border-slate-800">
                <span className="font-display text-4xl font-black text-slate-900 dark:text-white">
                  ${billingCycle === 'annual' ? pricing.enterpriseAnnual : pricing.enterpriseMonthly}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {billingCycle === 'annual'
                    ? `/ month (billed $${pricing.enterpriseAnnual * 12}/yr)`
                    : '/ month'}
                </span>
              </div>
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <Zap className="h-4 w-4 text-[#0066FF]" />
                <span>
                  {pricing.enterpriseDocs >= 100000
                    ? 'Unlimited documents & volume'
                    : `${pricing.enterpriseDocs.toLocaleString()} documents / month`}
                </span>
              </div>
              <ul className="mt-6 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>Dedicated OCR worker cluster</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>VPC isolation & on-premise deployment</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>Custom ERP integrations (SAP, NetSuite)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                  <span>99.99% uptime guarantee & custom SLA</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onEnterDashboard('subscription')}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <span>Activate Enterprise in Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
      )}

      {/* 6B. DYNAMIC FAQ ACCORDION SECTION */}
      {hp.sections.showFaqSection && (hp.faqs?.length ?? 0) > 0 && (
        <section id="faq" className="mx-auto max-w-[1000px] px-4 pb-20 pt-4 sm:px-6">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066FF] dark:text-sky-400">
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Frequently Asked Questions</span>
            </div>

            <h2 className="mt-2 font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Everything You Need to <span className="text-[#0066FF]">Know</span>
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Answers on supported file formats, 1,000+ page PDFs, math auditing, and AI security.
            </p>
          </div>

          <div className="mt-10 space-y-3">
            {hp.faqs.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={`${faq.question}-${idx}`}
                  className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white transition-colors dark:border-slate-800 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-white sm:text-base">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#0066FF]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-100 px-5 py-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300 sm:text-sm">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. "READY TO TRANSFORM YOUR DOCUMENT WORKFLOW?" (Earth Horizon Cyber Banner) */}
      {hp.sections.showGlobalCtaBanner && (
      <section className="mx-auto max-w-[1360px] px-4 pb-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#030A1C] via-[#06153B] to-[#0D2E7C] p-8 text-white shadow-2xl sm:p-12">
          {/* Earth Horizon Image Backdrop with Neural Cyber Grid (Exact match to Mockup) */}
          <div className="pointer-events-none absolute inset-0 opacity-45 mix-blend-screen">
            <img
              src={earthHorizonImg}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover object-left"
            />
          </div>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#030A1C]/90 via-[#06153B]/70 to-[#0D2E7C]/80" />

          {/* Banner Content */}
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-black sm:text-3xl lg:text-4xl [text-wrap:balance]">
                Ready to Transform Your Document Workflow?
              </h2>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                Join thousands of businesses using {hp.siteName} for smarter, faster and error-free
                document processing.
              </p>
            </div>

            {/* White Pill Button: "Get Started Free ➔" */}
            <button
              type="button"
              onClick={() => (user ? onEnterDashboard('upload') : openAuth('signup'))}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-xs font-bold text-[#0066FF] shadow-xl shadow-black/25 transition-all hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <span>Get Started Free</span>
              <ArrowRight className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </section>
      )}

      {/* 8. FOOTER (Deep Obsidian / Black Navy Matching Reference Image) */}
      <footer className="border-t border-white/10 bg-[#03081A] py-14 text-slate-300">
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-10 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-12">
          {/* Column 1: Brand & Tagline */}
          <div className="lg:col-span-3">
            <BkLogo size={32} lightText />
            <p className="mt-3 text-xs text-slate-400">{effectiveTagline}</p>
            {hp.supportEmail && (
              <a
                href={`mailto:${hp.supportEmail}`}
                className="mt-2 inline-block text-xs font-medium text-sky-400 hover:underline"
              >
                {hp.supportEmail}
              </a>
            )}
          </div>

          {/* Column 2: Product */}
          <div className="space-y-2.5 text-xs lg:col-span-2">
            <div className="font-bold text-white">Product</div>
            <button
              type="button"
              onClick={() => onEnterDashboard('dashboard')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('pricing')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => onEnterDashboard('cross_verify')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Integrations
            </button>
            <button
              type="button"
              onClick={() => onEnterDashboard('analytics')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              API Docs
            </button>
          </div>

          {/* Column 3: Resources */}
          <div className="space-y-2.5 text-xs lg:col-span-2">
            <div className="font-bold text-white">Resources</div>
            <button
              type="button"
              onClick={() => onEnterDashboard('analytics')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Documentation
            </button>
            <button
              type="button"
              onClick={() => onEnterDashboard('validation')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Guides
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('about')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Blog
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('about')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Support
            </button>
          </div>

          {/* Column 4: Company */}
          <div className="space-y-2.5 text-xs lg:col-span-2">
            <div className="font-bold text-white">Company</div>
            <button
              type="button"
              onClick={() => setActiveModal('about')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('about')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Careers
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('about')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('about')}
              className="block text-slate-400 transition-colors hover:text-white"
            >
              Partners
            </button>
          </div>

          {/* Column 5: Stay Updated (Input with blue arrow button + Social icons) */}
          <div className="lg:col-span-3">
            {hp.sections.showFooterNewsletter && (
              <>
                <div className="text-xs font-bold text-white">Stay Updated</div>
                <p className="mt-1.5 text-xs text-slate-400">Get the latest updates and insights.</p>

                {/* Newsletter Input with Integrated Blue Arrow Button */}
                <form onSubmit={handleNewsletter} className="relative mt-3">
                  <input
                    type="email"
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Enter your email"
                    aria-label="Email address"
                    className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 pl-3.5 pr-12 text-xs text-white placeholder:text-slate-500 focus:border-[#0066FF] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="absolute right-1.5 top-1.5 flex h-7 w-8 items-center justify-center rounded-lg bg-[#0066FF] text-white transition-colors hover:bg-[#0052D6]"
                    aria-label="Submit newsletter"
                  >
                    <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>
                </form>
                {newsletterSuccess && (
                  <div className="mt-2 text-[11px] text-[#00E5FF]">
                    Thank you! You are subscribed to BK ScanAI releases.
                  </div>
                )}
              </>
            )}

            {/* Social Icons Row: YouTube, LinkedIn, GitHub, X (Twitter) */}
            <div className="mt-5 flex items-center gap-4 text-slate-400">
              {/* YouTube */}
              <a
                href="https://youtube.com"
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-white"
                aria-label="YouTube"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
              </a>

              {/* LinkedIn */}
              <a
                href="https://linkedin.com"
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-white"
                aria-label="LinkedIn"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 8.76a1.64 1.64 0 1 0 0-3.28 1.64 1.64 0 0 0 0 3.28M5.07 18.5h2.79v-8.37H5.07v8.37z" />
                </svg>
              </a>

              {/* GitHub */}
              <a
                href="https://github.com"
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-white"
                aria-label="GitHub"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
              </a>

              {/* X (Twitter) */}
              <a
                href="https://x.com"
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-white"
                aria-label="X"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Language Bar (Matching Mockup) */}
        <div className="mx-auto mt-10 flex max-w-[1360px] flex-wrap items-center justify-between gap-4 border-t border-white/10 px-4 pt-6 text-xs text-slate-400 sm:px-6">
          <div>{hp.footerCopyright || '© 2026 BK ScanAI. All rights reserved.'}</div>

          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveModal('privacy')}
              className="transition-colors hover:text-white"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('terms')}
              className="transition-colors hover:text-white"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('security')}
              className="transition-colors hover:text-white"
            >
              Security
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'English' : 'বাংলা'}</span>
              <ChevronDown className="h-3 w-3" />
            </button>
          </div>
        </div>
      </footer>

      {/* 9. INTERACTIVE MODALS FOR CONNECTED OPTIONS */}

      {/* Modal: Interactive Walkthrough Demo */}
      {activeModal === 'demo' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl border border-white/20 bg-[#071336] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <Play className="h-5 w-5 text-[#00E5FF] fill-[#00E5FF]" />
                <h3 className="font-display text-lg font-bold">Interactive Platform Walkthrough</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <p className="text-sm text-slate-300">
                Experience how BK ScanAI ingests multi-format invoices, 1000-page PDF packets, and
                Excel workbooks, runs arithmetic checks, and reconciles variances in seconds.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterDashboard('upload');
                  }}
                  className="rounded-xl border border-white/15 bg-white/5 p-3.5 text-left hover:border-[#0066FF] hover:bg-white/10"
                >
                  <UploadCloud className="h-5 w-5 text-[#0066FF]" />
                  <div className="mt-2 text-xs font-bold text-white">Upload Test Batch</div>
                  <div className="text-[10px] text-slate-400">PDF, XLS, JPG & CSV files</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterDashboard('cross_verify');
                  }}
                  className="rounded-xl border border-white/15 bg-white/5 p-3.5 text-left hover:border-[#0066FF] hover:bg-white/10"
                >
                  <Scale className="h-5 w-5 text-[#10B981]" />
                  <div className="mt-2 text-xs font-bold text-white">PDF ↔ Excel Match</div>
                  <div className="text-[10px] text-slate-400">Line item math audit</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterDashboard('analytics');
                  }}
                  className="rounded-xl border border-white/15 bg-white/5 p-3.5 text-left hover:border-[#0066FF] hover:bg-white/10"
                >
                  <BarChart3 className="h-5 w-5 text-[#F59E0B]" />
                  <div className="mt-2 text-xs font-bold text-white">Accuracy Metrics</div>
                  <div className="text-[10px] text-slate-400">99.9% precision reports</div>
                </button>
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  onEnterDashboard('dashboard');
                }}
                className="rounded-xl bg-[#0066FF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0052D6]"
              >
                Launch Live Dashboard Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Pricing Plans */}
      {activeModal === 'pricing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#071336]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-white/10">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  BK ScanAI Enterprise Plans
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select a tier or try the live developer workspace immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                {
                  id: 'starter',
                  name: 'Starter',
                  price: `$${pricing.starterMonthly}`,
                  sub: 'Free forever for pilots',
                  features: [
                    `${pricing.starterDocs.toLocaleString()} documents / month`,
                    'PDF & Images OCR',
                    'Standard REST API',
                  ],
                },
                {
                  id: 'pro',
                  name: 'Professional',
                  price: `$${billingCycle === 'annual' ? pricing.proAnnual : pricing.proMonthly}`,
                  sub:
                    billingCycle === 'annual'
                      ? `per month ($${pricing.proAnnual * 12}/yr)`
                      : 'per month',
                  popular: true,
                  features: [
                    `${pricing.proDocs.toLocaleString()} documents / month`,
                    '1000+ page chunked PDFs',
                    'PDF ↔ Excel Cross-Check',
                    'Cloud SQL PostgreSQL sync',
                  ],
                },
                {
                  id: 'enterprise',
                  name: 'Enterprise',
                  price: `$${
                    billingCycle === 'annual' ? pricing.enterpriseAnnual : pricing.enterpriseMonthly
                  }`,
                  sub:
                    billingCycle === 'annual'
                      ? `per month ($${pricing.enterpriseAnnual * 12}/yr)`
                      : 'per month',
                  features: [
                    pricing.enterpriseDocs >= 100000
                      ? 'Unlimited volume'
                      : `${pricing.enterpriseDocs.toLocaleString()} documents / month`,
                    'Custom SLA & dedicated OCR',
                    'On-premise / VPC deployment',
                    'Dedicated engineer support',
                  ],
                },
              ].map((tier) => (
                <div
                  key={tier.id}
                  className={`rounded-2xl border p-5 ${
                    tier.popular
                      ? 'border-[#0066FF] bg-blue-50/50 ring-2 ring-[#0066FF]/20 dark:bg-blue-950/40'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-white/5'
                  }`}
                >
                  {tier.popular && (
                    <span className="rounded-full bg-[#0066FF] px-2.5 py-0.5 text-[10px] font-bold text-white">
                      Recommended
                    </span>
                  )}
                  <div className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {tier.name}
                  </div>
                  <div className="mt-1 font-mono text-2xl font-black text-slate-900 dark:text-white">
                    {tier.price}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{tier.sub}</div>
                  <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-[#0066FF]" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onEnterDashboard('subscription');
                    }}
                    className={`mt-5 w-full rounded-xl py-2 text-xs font-bold transition-colors ${
                      tier.popular
                        ? 'bg-[#0066FF] text-white hover:bg-[#0052D6]'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                    }`}
                  >
                    Select Plan
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Features Popover */}
      {activeModal === 'features' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-white/20 bg-[#071336] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="font-display text-lg font-bold">BK ScanAI Core Engine Capabilities</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              {[
                { title: 'Chunked PDF Ingestion', tab: 'upload' as NavTab },
                { title: 'Multimodal Vision OCR', tab: 'documents' as NavTab },
                { title: 'Multi-Sheet XLSX & CSV', tab: 'upload' as NavTab },
                { title: 'Arithmetic Tax Auditing', tab: 'validation' as NavTab },
                { title: 'PDF ↔ Excel Cross-Check', tab: 'cross_verify' as NavTab },
                { title: 'Semantic Vector Retrieval', tab: 'search' as NavTab },
                { title: 'Cloud SQL PostgreSQL Sync', tab: 'analytics' as NavTab },
                { title: 'Multi-Provider AI Failover', tab: 'analytics' as NavTab },
              ].map((feat) => (
                <button
                  key={feat.title}
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterDashboard(feat.tab);
                  }}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3 text-left hover:border-[#0066FF] hover:bg-white/10"
                >
                  <span className="font-semibold text-slate-200">{feat.title}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#0066FF]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Solutions Popover */}
      {activeModal === 'solutions' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-white/20 bg-[#071336] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="font-display text-lg font-bold">Industry Solutions</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {useCases.map((uc) => (
                <button
                  key={uc.title}
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    onEnterDashboard(uc.tab);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3.5 text-left hover:border-[#0066FF] hover:bg-white/10"
                >
                  <div>
                    <div className="font-display text-sm font-bold text-white">{uc.title}</div>
                    <div className="text-xs text-slate-400">{uc.desc}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#0066FF]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Resources Popover */}
      {activeModal === 'resources' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/20 bg-[#071336] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="font-display text-lg font-bold">Developer & Enterprise Resources</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  onEnterDashboard('analytics');
                }}
                className="flex w-full items-center justify-between rounded-xl bg-white/5 p-3 hover:bg-white/10"
              >
                <span>REST API Specification & Swagger Schema</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#0066FF]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  onEnterDashboard('validation');
                }}
                className="flex w-full items-center justify-between rounded-xl bg-white/5 p-3 hover:bg-white/10"
              >
                <span>Validation Rule Engine & Math Rules</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#0066FF]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  onEnterDashboard('cross_verify');
                }}
                className="flex w-full items-center justify-between rounded-xl bg-white/5 p-3 hover:bg-white/10"
              >
                <span>PDF ↔ Excel Cross-Verification Guide</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#0066FF]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: About Us */}
      {activeModal === 'about' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#071336]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-white/10">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                About BK ScanAI
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <p>
                BK ScanAI is an enterprise-grade document intelligence platform designed to eliminate
                manual data entry and financial calculation auditing across invoices, scanned PDFs,
                receipts, and spreadsheets.
              </p>
              <p>
                Engineered with dual-pipeline verification: digital text extraction for lightning-fast
                parsing, multimodal OCR for degraded scanned receipts, and automated cross-verification
                between PDF invoices and multi-sheet Excel ledgers.
              </p>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-white/5">
                <div className="font-bold text-slate-900 dark:text-white">Technology Stack:</div>
                <div className="mt-1 text-slate-500 dark:text-slate-400">
                  Cloud SQL PostgreSQL · Drizzle ORM · Gemini 4 Multimodal AI · Express & Node.js ·
                  React 19 & Tailwind CSS v4 · Workshop CMS
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-xl bg-[#0066FF] px-5 py-2 text-xs font-bold text-white hover:bg-[#0052D6]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Legal (Privacy, Terms, Security) */}
      {(activeModal === 'privacy' || activeModal === 'terms' || activeModal === 'security') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#071336]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-white/10">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white capitalize">
                {activeModal === 'privacy'
                  ? 'Privacy Policy'
                  : activeModal === 'terms'
                  ? 'Terms of Service'
                  : 'Enterprise Security Architecture'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {activeModal === 'security' ? (
                <>
                  <p>
                    <strong>Tenant Data Isolation:</strong> Every workspace document, extraction
                    record, and cross-verification run is cryptographically bound to the authenticated
                    user UID in Cloud SQL PostgreSQL.
                  </p>
                  <p>
                    <strong>Authentication:</strong> All secured API endpoints require Bearer JWT tokens
                    minted by Firebase Authentication.
                  </p>
                  <p>
                    <strong>Zero-Retention Policy Option:</strong> Extracted financial details can be
                    purged automatically after verification or scheduled per enterprise retention
                    schedules.
                  </p>
                </>
              ) : (
                <p>
                  BK ScanAI complies with enterprise data governance standards. Uploaded documents are
                  processed solely for the purpose of extraction, arithmetic verification, and search
                  indexing within your authorized tenant account.
                </p>
              )}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-xl bg-[#0066FF] px-5 py-2 text-xs font-bold text-white hover:bg-[#0052D6]"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Sign In & Sign Up Modal */}
      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={async () => {
          await signInWithGoogle();
        }}
        onSuccessAuth={() => {
          setAuthModalOpen(false);
          onEnterDashboard('dashboard');
        }}
      />
    </div>
    </MotionConfig>
  );
}
