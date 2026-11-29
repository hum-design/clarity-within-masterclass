import React, { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Lock, Mail, Search, X } from 'lucide-react';
import { HostDashboard } from './components/HostDashboard';
import {
  ASSETS,
  FAQ_ITEMS,
  FOCUS_OPTIONS,
  GIFTS,
  MASTERCLASS_CONFIG,
  RECENT_SIGNUPS_POOL,
  RECENT_TIME_LABELS,
  REGISTRATION_LIMITS,
  STORY_VIDEOS,
  TESTIMONIALS,
} from './data/masterclassData';
import { db, handleFirestoreError, OperationType } from './firebase';

type TabKey = 'class' | 'gifts' | 'comm' | 'call';

interface StoredConfirmation {
  firstName: string;
  maskedWa: string;
  registeredAt: string;
}

interface SessionRegistration extends StoredConfirmation {
  name: string;
  wa: string;
  email: string;
  focus: string;
}

const STORAGE_KEY = 'clarity_within_confirmation_v2';
const LEGACY_STORAGE_KEY = 'clarity_within_registration_v1';
const COOLDOWN_KEY = 'clarity_within_last_submit_ts';
const NEWSLETTER_COOLDOWN_KEY = 'clarity_within_newsletter_ts';
const SUBMIT_COOLDOWN_MS = 30_000;

function maskPhone(wa: string): string {
  const digits = wa.replace(/\D/g, '');
  if (digits.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

function sanitizeName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeWhatsapp(raw: string): string {
  const trimmed = raw.trim();
  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return `${hasLeadingPlus ? '+' : ''}${digits}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatCountdown(ms: number) {
  if (ms <= 0) return null;
  const totalSeconds = Math.floor(ms / 1000);
  return {
    days: pad2(Math.floor(totalSeconds / 86400)),
    hours: pad2(Math.floor((totalSeconds % 86400) / 3600)),
    mins: pad2(Math.floor((totalSeconds % 3600) / 60)),
    secs: pad2(totalSeconds % 60),
  };
}

function downloadIcsFile() {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The Divine Direction//Clarity Within Masterclass//EN',
    'BEGIN:VEVENT',
    'UID:clarity-within-20261129@thedivinedirection',
    'DTSTAMP:20261127T000000Z',
    'DTSTART:20261129T133000Z',
    'DTEND:20261129T143000Z',
    'SUMMARY:CLARITY WITHIN – Free Masterclass with Humaira Baig',
    'DESCRIPTION:Live online women-only masterclass with Humaira Baig (The Divine Direction™). Joining details will be shared after registration.',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'clarity-within-masterclass.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface FaqItemProps {
  question: string;
  answer: string;
  defaultOpen?: boolean;
  autoExpand?: boolean;
  prefersReducedMotion: boolean;
}

function FaqItem({
  question,
  answer,
  defaultOpen = false,
  autoExpand = false,
  prefersReducedMotion,
}: FaqItemProps) {
  const [domOpen, setDomOpen] = useState(defaultOpen || autoExpand);
  const [expanded, setExpanded] = useState(defaultOpen || autoExpand);
  const closeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const prevAutoExpandRef = useRef(autoExpand);

  const clearPendingTimers = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => clearPendingTimers, []);

  useEffect(() => {
    if (prevAutoExpandRef.current === autoExpand) return;
    prevAutoExpandRef.current = autoExpand;
    clearPendingTimers();
    if (autoExpand) {
      setDomOpen(true);
      setExpanded(true);
    } else {
      setExpanded(defaultOpen);
      setDomOpen(defaultOpen);
    }
  }, [autoExpand, defaultOpen]);

  const handleSummaryClick = (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    clearPendingTimers();

    if (prefersReducedMotion) {
      const next = !expanded;
      setExpanded(next);
      setDomOpen(next);
      return;
    }

    if (!expanded) {
      setDomOpen(true);
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = window.requestAnimationFrame(() => {
          setExpanded(true);
          rafRef.current = null;
        });
      });
    } else {
      setExpanded(false);
      closeTimerRef.current = window.setTimeout(() => {
        setDomOpen(false);
        closeTimerRef.current = null;
      }, 380);
    }
  };

  const handleTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (
      !expanded &&
      e.target === e.currentTarget &&
      e.propertyName === 'grid-template-rows'
    ) {
      clearPendingTimers();
      setDomOpen(false);
    }
  };

  const handleNativeToggle = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (e.currentTarget.open && !domOpen) {
      clearPendingTimers();
      setDomOpen(true);
      setExpanded(true);
    }
  };

  return (
    <details
      open={domOpen}
      data-expanded={expanded ? 'true' : 'false'}
      onToggle={handleNativeToggle}
    >
      <summary aria-expanded={expanded} onClick={handleSummaryClick}>
        {question}
      </summary>
      <div className="faq-panel" onTransitionEnd={handleTransitionEnd}>
        <div className="faq-panel-inner">
          <p>{answer}</p>
        </div>
      </div>
    </details>
  );
}

interface RecentToastState {
  name: string;
  city: string;
  action: string;
  timeAgo: string;
  initial: string;
}

interface RecentSignupToastProps {
  aboveSticky: boolean;
  onSelectRegister: () => void;
}

function pickRandomToast(excludeName?: string): RecentToastState {
  const candidates =
    RECENT_SIGNUPS_POOL.length > 1 && excludeName
      ? RECENT_SIGNUPS_POOL.filter((item) => item.name !== excludeName)
      : RECENT_SIGNUPS_POOL;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  const timeAgo =
    RECENT_TIME_LABELS[Math.floor(Math.random() * RECENT_TIME_LABELS.length)];
  return {
    name: chosen.name,
    city: chosen.city,
    action: chosen.action,
    timeAgo,
    initial: chosen.name.charAt(0).toUpperCase(),
  };
}

function RecentSignupToast({
  aboveSticky,
  onSelectRegister,
}: RecentSignupToastProps) {
  const [current, setCurrent] = useState<RecentToastState>(() =>
    pickRandomToast(),
  );
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const pausedRef = useRef(false);
  const lastNameRef = useRef(current.name);

  useEffect(() => {
    if (dismissed || RECENT_SIGNUPS_POOL.length === 0) return;

    let showTimer: number | null = null;
    let hideTimer: number | null = null;
    let cancelled = false;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      showTimer = window.setTimeout(() => {
        if (cancelled) return;
        if (document.hidden || pausedRef.current) {
          scheduleNext(2000);
          return;
        }
        const next = pickRandomToast(lastNameRef.current);
        lastNameRef.current = next.name;
        setCurrent(next);
        setVisible(true);

        const waitToHide = () => {
          hideTimer = window.setTimeout(() => {
            if (cancelled) return;
            if (pausedRef.current) {
              waitToHide();
              return;
            }
            setVisible(false);
            const gapMs = 6500 + Math.floor(Math.random() * 4500);
            scheduleNext(gapMs);
          }, 5000);
        };
        waitToHide();
      }, delayMs);
    };

    scheduleNext(3800);

    return () => {
      cancelled = true;
      if (showTimer !== null) window.clearTimeout(showTimer);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, [dismissed]);

  if (dismissed) return null;

  return (
    <aside
      className={`recent-toast ${visible ? 'show' : ''} ${aboveSticky ? 'above-sticky' : ''}`}
      aria-live="polite"
      aria-label="Recent registrations"
      aria-hidden={!visible}
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
    >
      <div className="recent-toast-badge" aria-hidden="true">
        {current.initial}
        <span className="recent-toast-dot" />
      </div>
      <button
        type="button"
        className="recent-toast-body"
        tabIndex={visible ? 0 : -1}
        onClick={onSelectRegister}
      >
        <span className="recent-toast-kicker">Recent Registration</span>
        <strong className="recent-toast-title">
          {current.name} from {current.city}
        </strong>
        <span className="recent-toast-meta">
          {current.action} · {current.timeAgo}
        </span>
      </button>
      <button
        type="button"
        className="recent-toast-close"
        aria-label="Dismiss recent registration notifications"
        tabIndex={visible ? 0 : -1}
        onClick={() => {
          setVisible(false);
          setDismissed(true);
        }}
      >
        ×
      </button>
    </aside>
  );
}

export default function App() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [countdown, setCountdown] = useState(() =>
    formatCountdown(MASTERCLASS_CONFIG.startUtcMs - Date.now()),
  );
  const [activeTab, setActiveTab] = useState<TabKey>('class');
  const [showSticky, setShowSticky] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(() =>
    typeof window !== 'undefined' && window.location.hash === '#admin',
  );
  const [faqQuery, setFaqQuery] = useState('');

  // Newsletter signup state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterBot, setNewsletterBot] = useState('');
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);
  const [newsletterError, setNewsletterError] = useState('');
  const [newsletterSaved, setNewsletterSaved] = useState(false);

  const trimmedFaqQuery = faqQuery.trim().toLowerCase();
  const filteredFaqs = useMemo(() => {
    if (!trimmedFaqQuery) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (faq) =>
        faq.q.toLowerCase().includes(trimmedFaqQuery) ||
        faq.a.toLowerCase().includes(trimmedFaqQuery),
    );
  }, [trimmedFaqQuery]);

  // Registration form state
  const [name, setName] = useState('');
  const [wa, setWa] = useState('');
  const [email, setEmail] = useState('');
  const [focus, setFocus] = useState('');
  const [womanChecked, setWomanChecked] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [botField, setBotField] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [registration, setRegistration] = useState<SessionRegistration | null>(
    () => {
      try {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return null;
        const parsed = JSON.parse(saved) as Partial<StoredConfirmation>;
        if (
          typeof parsed.firstName !== 'string' ||
          typeof parsed.maskedWa !== 'string'
        ) {
          return null;
        }
        return {
          firstName: parsed.firstName,
          maskedWa: parsed.maskedWa,
          registeredAt:
            typeof parsed.registeredAt === 'string' ? parsed.registeredAt : '',
          name: parsed.firstName,
          wa: '',
          email: '',
          focus: '',
        };
      } catch {
        return null;
      }
    },
  );

  const registerCardRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const petals = useMemo(() => {
    const sy = ['♥', '❀', '✿'];
    return Array.from({ length: 14 }, (_, i) => ({
      id: i,
      symbol: sy[i % 3],
      left: `${((i * 7.1 + 3) % 94).toFixed(1)}%`,
      size: `${12 + ((i * 5) % 16)}px`,
      duration: `${12 + ((i * 3) % 12)}s`,
      delay: `${-((i * 2.3) % 20)}s`,
    }));
  }, []);

  const confettiPieces = useMemo(() => {
    const cols = ['#d8286a', '#74f5ef', '#7a3a55', '#fbe3d8', '#ff6b9d'];
    return Array.from({ length: 60 }, (_, i) => ({
      id: i,
      left: `${((i * 17.3) % 100).toFixed(1)}%`,
      color: cols[i % 5],
      delay: `${((i * 0.07) % 0.6).toFixed(2)}s`,
      duration: `${(1.8 + ((i * 0.13) % 1.4)).toFixed(2)}s`,
    }));
  }, []);

  // Listen for #admin hash navigation
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#admin') {
        setDashboardOpen(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Reduced motion listener
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) =>
      setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Countdown ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(MASTERCLASS_CONFIG.startUtcMs - Date.now()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Scroll reveal observer
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>('.rv'));
    const show = (el: HTMLElement) => el.classList.add('in');

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              show(entry.target as HTMLElement);
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12 },
      );

      elements.forEach((el, i) => {
        el.style.transitionDelay = `${(i % 5) * 60}ms`;
        observer.observe(el);
      });

      const fallback = window.setTimeout(() => elements.forEach(show), 3500);
      return () => {
        observer.disconnect();
        window.clearTimeout(fallback);
      };
    }

    elements.forEach(show);
  }, []);

  // Sticky mobile CTA visibility
  useEffect(() => {
    const handleScroll = () => {
      const reg = registerCardRef.current;
      if (!reg) return;
      const rect = reg.getBoundingClientRect();
      setShowSticky(
        window.scrollY > 500 &&
          (rect.bottom < 0 || rect.top > window.innerHeight),
      );
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Auto-play muted video when visible
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !('IntersectionObserver' in window) || prefersReducedMotion)
      return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const p = video.play();
            if (p && typeof p.catch === 'function') {
              p.catch(() => {});
            }
          } else {
            video.pause();
          }
        });
      },
      { threshold: 0.6 },
    );

    observer.observe(video);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  // Testimonials carousel gentle auto-advance
  useEffect(() => {
    const tm = carouselRef.current;
    if (!tm || prefersReducedMotion) return;

    let stopped = false;
    let idx = 0;

    const stopAuto = () => {
      stopped = true;
    };

    const events: (keyof HTMLElementEventMap)[] = [
      'pointerdown',
      'wheel',
      'keydown',
      'touchstart',
    ];
    events.forEach((ev) => tm.addEventListener(ev, stopAuto, { passive: true }));

    const interval = window.setInterval(() => {
      if (stopped || document.hidden) return;
      const children = tm.children;
      if (!children.length) return;
      idx = (idx + 1) % children.length;
      const first = children[0] as HTMLElement;
      const target = children[idx] as HTMLElement;
      tm.scrollTo({
        left: target.offsetLeft - first.offsetLeft,
        behavior: 'smooth',
      });
    }, 4200);

    return () => {
      window.clearInterval(interval);
      events.forEach((ev) => tm.removeEventListener(ev, stopAuto));
    };
  }, [prefersReducedMotion]);

  const scrollToRegister = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    registerCardRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
    window.setTimeout(() => {
      if (!registration && nameInputRef.current) {
        nameInputRef.current.focus({ preventScroll: true });
      }
    }, 500);
  };

  const handleTabChange = (key: TabKey) => {
    setActiveTab(key);
    if (panelRef.current) {
      panelRef.current.style.animation = 'none';
      void panelRef.current.offsetWidth;
      panelRef.current.style.animation = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    try {
      const lastSubmitTs = Number(sessionStorage.getItem(COOLDOWN_KEY) || '0');
      if (lastSubmitTs && Date.now() - lastSubmitTs < SUBMIT_COOLDOWN_MS) {
        setErrorMsg('Please wait a few seconds before submitting again.');
        return;
      }
    } catch {
      // Ignore sessionStorage restrictions
    }

    const cleanName = sanitizeName(name);
    const cleanWa = sanitizeWhatsapp(wa);
    const cleanEmail = email.trim();
    const safeFocus = (FOCUS_OPTIONS as readonly string[]).includes(focus)
      ? focus
      : '';

    if (
      cleanName.length < REGISTRATION_LIMITS.nameMinLength ||
      cleanName.length > REGISTRATION_LIMITS.nameMaxLength ||
      !REGISTRATION_LIMITS.namePattern.test(cleanName)
    ) {
      setErrorMsg(
        'Please enter your name (2 to 100 characters, without < or > symbols).',
      );
      return;
    }
    if (
      cleanWa.length < REGISTRATION_LIMITS.whatsappMinLength ||
      cleanWa.length > REGISTRATION_LIMITS.whatsappMaxLength ||
      !REGISTRATION_LIMITS.whatsappPattern.test(cleanWa)
    ) {
      setErrorMsg(
        'Please enter a valid WhatsApp number (10 to 18 digits, optional leading +).',
      );
      return;
    }
    if (
      cleanEmail &&
      (cleanEmail.length > REGISTRATION_LIMITS.emailMaxLength ||
        !REGISTRATION_LIMITS.emailPattern.test(cleanEmail))
    ) {
      setErrorMsg(
        'That email does not look right. Check it or leave it empty.',
      );
      return;
    }
    if (!womanChecked) {
      setErrorMsg(
        'This masterclass is a women-only space. Please tick the first box to confirm.',
      );
      return;
    }
    if (!consentChecked) {
      setErrorMsg(
        'Please tick the box so we can send your joining details.',
      );
      return;
    }

    setErrorMsg('');
    setIsSubmitting(true);

    // Silent honeypot protection: ignore bot submissions without writing to Firestore
    if (!botField.trim()) {
      try {
        await addDoc(collection(db, 'registrations'), {
          name: cleanName,
          whatsapp: cleanWa,
          email: cleanEmail,
          focus: safeFocus,
          womenOnlyConfirmed: true,
          contactConsent: true,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        setIsSubmitting(false);
        const rawMsg = error instanceof Error ? error.message : String(error);
        if (rawMsg.toLowerCase().includes('quota exceeded')) {
          setErrorMsg(
            'Daily registration limit reached temporarily. Please try again tomorrow.',
          );
          return;
        }
        try {
          handleFirestoreError(error, OperationType.CREATE, 'registrations');
        } catch {
          setErrorMsg(
            'Could not save your registration right now. Please check your connection and try again.',
          );
        }
        return;
      }
    }

    setIsSubmitting(false);
    const firstName = cleanName.split(/\s+/)[0] || cleanName;
    const maskedWa = maskPhone(cleanWa);
    const registeredAt = new Date().toISOString();

    const sessionReg: SessionRegistration = {
      firstName,
      maskedWa,
      registeredAt,
      name: cleanName,
      wa: cleanWa,
      email: cleanEmail,
      focus: safeFocus,
    };
    const safeStored: StoredConfirmation = {
      firstName,
      maskedWa,
      registeredAt,
    };
    setRegistration(sessionReg);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(safeStored));
      sessionStorage.setItem(COOLDOWN_KEY, String(Date.now()));
    } catch {
      // Ignore storage quota issues
    }

    if (!prefersReducedMotion) {
      setShowConfetti(true);
      window.setTimeout(() => setShowConfetti(false), 4200);
    }

    registerCardRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  const handleResetRegistration = () => {
    setRegistration(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage issues
    }
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newsletterSubmitting) return;

    try {
      const lastTs = Number(sessionStorage.getItem(NEWSLETTER_COOLDOWN_KEY) || '0');
      if (lastTs && Date.now() - lastTs < SUBMIT_COOLDOWN_MS) {
        setNewsletterError('Please wait a few seconds before subscribing again.');
        return;
      }
    } catch {
      // Ignore sessionStorage restrictions
    }

    const cleanEmail = newsletterEmail.trim().toLowerCase();
    if (
      cleanEmail.length < REGISTRATION_LIMITS.emailMinLength ||
      cleanEmail.length > REGISTRATION_LIMITS.emailMaxLength ||
      !REGISTRATION_LIMITS.emailPattern.test(cleanEmail)
    ) {
      setNewsletterError('Please enter a valid email address.');
      return;
    }

    setNewsletterError('');
    setNewsletterSubmitting(true);

    if (!newsletterBot.trim()) {
      try {
        await addDoc(collection(db, 'newsletter'), {
          email: cleanEmail,
          subscribed: true,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        setNewsletterSubmitting(false);
        const rawMsg = error instanceof Error ? error.message : String(error);
        if (rawMsg.toLowerCase().includes('quota exceeded')) {
          setNewsletterError(
            'Daily signup limit reached temporarily. Please try again tomorrow.',
          );
          return;
        }
        try {
          handleFirestoreError(error, OperationType.CREATE, 'newsletter');
        } catch {
          setNewsletterError(
            'Could not save your email right now. Please check your connection and try again.',
          );
        }
        return;
      }
    }

    setNewsletterSubmitting(false);
    setNewsletterSaved(true);
    setNewsletterEmail('');
    try {
      sessionStorage.setItem(NEWSLETTER_COOLDOWN_KEY, String(Date.now()));
    } catch {
      // Ignore storage restrictions
    }
  };

  const whatsappDigits = (MASTERCLASS_CONFIG.whatsappNumber || '').replace(
    /\D/g,
    '',
  );
  const whatsappConfirmHref = useMemo(() => {
    if (!registration || !whatsappDigits) return '';
    const msg =
      `Hi, I want to register for the free CLARITY WITHIN masterclass (Sun 29 Nov, 7 PM IST).\n` +
      `Name: ${registration.name}\n` +
      `WhatsApp: ${registration.wa}` +
      (registration.email ? `\nEmail: ${registration.email}` : '') +
      (registration.focus ? `\nI want clarity on: ${registration.focus}` : '') +
      `\nI confirm I am a woman and understand this is a women-only space.\n` +
      `I agree to be contacted about the masterclass, goodies and an optional 1:1 conversation.`;
    return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(msg)}`;
  }, [registration, whatsappDigits]);

  const googleCalHref =
    'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
    encodeURIComponent('CLARITY WITHIN – Free Masterclass with Humaira Baig') +
    '&dates=20261129T133000Z/20261129T143000Z&details=' +
    encodeURIComponent(
      'Live online masterclass. Joining details will be shared after registration.',
    );

  const hasStepsBeforeCal = Boolean(
    whatsappDigits || MASTERCLASS_CONFIG.communityLink,
  );
  const calendarStepNum =
    (whatsappDigits ? 1 : 0) + (MASTERCLASS_CONFIG.communityLink ? 1 : 0) + 1;

  return (
    <>
      {showConfetti && (
        <div className="conf" aria-hidden="true">
          {confettiPieces.map((c) => (
            <i
              key={c.id}
              style={{
                left: c.left,
                background: c.color,
                animationDelay: c.delay,
                animationDuration: c.duration,
              }}
            />
          ))}
        </div>
      )}

      <header className="top">
        <div className="w">
          <a className="brand" href="#top">
            <img src={ASSETS.logo} alt="The Divine Direction logo" />
            <span>
              The Divine Direction™<small>Living in Purpose</small>
            </span>
          </a>
          <span className="free-pill">Free · Live · For women</span>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="blob b1" />
          <div className="blob b2" />
          {!prefersReducedMotion && (
            <div className="petals" aria-hidden="true">
              {petals.map((p) => (
                <span
                  key={p.id}
                  className="petal"
                  style={{
                    left: p.left,
                    fontSize: p.size,
                    animationDuration: p.duration,
                    animationDelay: p.delay,
                  }}
                >
                  {p.symbol}
                </span>
              ))}
            </div>
          )}

          <div className="w hero-grid">
            <div>
              <div className="eyebrow">
                A women-only safe space · Free 60-minute masterclass
              </div>
              <h1>
                <span className="brush">CLARITY</span> WITHIN
              </h1>
              <p className="ask">
                You know what you need to do. So what&apos;s stopping you?
              </p>

              <div className="calling">
                <div
                  className="eyebrow"
                  style={{ color: 'inherit', opacity: 0.9 }}
                >
                  Exclusively for women
                </div>
                <h2>
                  Calling all powerful women who know they are meant for more.
                </h2>
                <p>
                  You have tried everything and still feel stuck. Now it is time
                  to invest that love and time in yourself, in the right way,
                  and upgrade to the best version of you.
                </p>
                <div className="safe">
                  <span>No judgement</span>
                  <span>No fear of what others will say</span>
                  <span>No pressure to impress anyone</span>
                </div>
              </div>

              <p className="hook">
                You make plans. You set goals. You collect information. You tell
                yourself that things will be different.
                <br />
                <br />
                <b>
                  But sometimes, the same thoughts, doubts and patterns keep
                  returning.
                </b>
                <br />
                <br />
                What if, before trying to change everything, you took time to
                understand yourself? Join <b>Humaira Baig</b> for a guided
                introduction to self-awareness and more conscious everyday
                choices.
              </p>

              <div className="facts">
                <div className="fact">
                  <span>Date</span>
                  <b>Sunday, 29 November 2026</b>
                </div>
                <div className="fact">
                  <span>Time</span>
                  <b>7:00 PM – 8:00 PM IST</b>
                </div>
                <div className="fact">
                  <span>Format</span>
                  <b>Live online</b>
                </div>
                <div className="fact">
                  <span>Fee</span>
                  <b>Free</b>
                </div>
                <div className="fact">
                  <span>Open to</span>
                  <b>Women only</b>
                </div>
                <div className="fact">
                  <span>Includes</span>
                  <b>Free goodies</b>
                </div>
              </div>

              <a
                className="btn pulse mob"
                style={{ marginTop: 22 }}
                href="#register"
                onClick={scrollToRegister}
              >
                REGISTER FOR FREE
              </a>

              <div className="cd-label">
                {countdown ? 'Starts in' : 'The masterclass has started'}
              </div>
              {countdown && (
                <div className="count" aria-live="off">
                  <div className="cd">
                    <b>{countdown.days}</b>
                    <span>Days</span>
                  </div>
                  <div className="cd">
                    <b>{countdown.hours}</b>
                    <span>Hours</span>
                  </div>
                  <div className="cd">
                    <b>{countdown.mins}</b>
                    <span>Mins</span>
                  </div>
                  <div className="cd">
                    <b>{countdown.secs}</b>
                    <span>Secs</span>
                  </div>
                </div>
              )}
            </div>

            <div className="card" id="register" ref={registerCardRef}>
              {!registration ? (
                <form
                  id="form"
                  name="registration"
                  onSubmit={handleSubmit}
                  noValidate
                >
                  <p hidden style={{ display: 'none' }}>
                    <label>
                      Leave this empty:{' '}
                      <input
                        name="bot-field"
                        tabIndex={-1}
                        autoComplete="off"
                        value={botField}
                        onChange={(e) => setBotField(e.target.value)}
                      />
                    </label>
                  </p>

                  <h2>Save your free seat</h2>
                  <p className="sub">
                    A women-only space. Takes under a minute. Joining details
                    come to you after you register.
                  </p>

                  <label htmlFor="name">Your name</label>
                  <input
                    ref={nameInputRef}
                    id="name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    maxLength={REGISTRATION_LIMITS.nameMaxLength}
                    placeholder="e.g. Aisha Khan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />

                  <label htmlFor="wa">WhatsApp number</label>
                  <input
                    id="wa"
                    name="whatsapp"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    maxLength={REGISTRATION_LIMITS.whatsappMaxLength}
                    placeholder="e.g. 98xxxxxxxx"
                    value={wa}
                    onChange={(e) => setWa(e.target.value)}
                  />

                  <label htmlFor="email">
                    Email{' '}
                    <span style={{ fontWeight: 400, color: 'var(--muted)' }}>
                      (optional)
                    </span>
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    maxLength={REGISTRATION_LIMITS.emailMaxLength}
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />

                  <label htmlFor="focus">
                    What would you most like clarity on?
                  </label>
                  <select
                    id="focus"
                    name="focus"
                    value={focus}
                    onChange={(e) => setFocus(e.target.value)}
                  >
                    <option value="">Choose one</option>
                    {FOCUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>

                  <label className="check" htmlFor="woman">
                    <input
                      id="woman"
                      name="women_only_confirmed"
                      value="yes"
                      type="checkbox"
                      checked={womanChecked}
                      onChange={(e) => setWomanChecked(e.target.checked)}
                    />
                    <span>
                      I am a woman, and I understand this masterclass is a
                      women-only space.
                    </span>
                  </label>

                  <label className="check" htmlFor="consent">
                    <input
                      id="consent"
                      name="contact_consent"
                      value="yes"
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                    />
                    <span>
                      I agree to be contacted on WhatsApp or email about this
                      masterclass, my free goodies, and an optional 1:1
                      conversation.
                    </span>
                  </label>

                  <div className="err" role="alert">
                    {errorMsg}
                  </div>

                  <button
                    className="btn pulse"
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'SAVING YOUR SEAT...' : 'REGISTER FOR FREE'}
                  </button>
                  <p className="fine">No payment. No card. Free to attend.</p>
                </form>
              ) : (
                <div className="ok">
                  <span className="tag">
                    {hasStepsBeforeCal ? 'Almost done' : 'Seat reserved'}
                  </span>
                  <h2>{registration.firstName}, you&apos;re in!</h2>
                  <p className="sub">
                    {hasStepsBeforeCal
                      ? 'Finish these quick steps so nothing slips.'
                      : 'Save the date so you do not miss the live session.'}
                  </p>
                  <ol className="steps">
                    {whatsappDigits && (
                      <li>
                        <i>1</i>
                        <div>
                          <b>Confirm your seat on WhatsApp.</b>
                          <br />
                          <span className="sub">
                            This sends your details to Humaira&apos;s team so
                            they can share the joining link.
                          </span>
                          <br />
                          <a
                            className="btn"
                            href={whatsappConfirmHref}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Confirm on WhatsApp
                          </a>
                        </div>
                      </li>
                    )}

                    {MASTERCLASS_CONFIG.communityLink && (
                      <li>
                        <i>{whatsappDigits ? 2 : 1}</i>
                        <div>
                          <b>Join the free community.</b>
                          <br />
                          <span className="sub">
                            Get your goodies and reminders there.
                          </span>
                          <br />
                          <a
                            className="btn alt"
                            href={MASTERCLASS_CONFIG.communityLink}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Join WhatsApp community
                          </a>
                        </div>
                      </li>
                    )}

                    <li>
                      <i>{calendarStepNum}</i>
                      <div>
                        <b>Add it to your calendar.</b>
                        <br />
                        <span className="sub">
                          Sunday, 29 November 2026 · 7:00 PM – 8:00 PM IST
                        </span>
                        <br />
                        <a
                          className="btn alt"
                          href={googleCalHref}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Add to Google Calendar
                        </a>
                        <button
                          type="button"
                          className="btn alt"
                          onClick={downloadIcsFile}
                        >
                          Download calendar invite (.ics)
                        </button>
                      </div>
                    </li>
                  </ol>
                  <p className="fine">
                    {whatsappDigits
                      ? 'Your seat is confirmed once you send the WhatsApp message.'
                      : `Registered for ${registration.maskedWa}. Joining details will be shared with you soon.`}
                  </p>
                  <p className="fine" style={{ marginTop: 14 }}>
                    <button
                      type="button"
                      onClick={handleResetRegistration}
                      style={{
                        background: 'none',
                        border: 0,
                        color: 'var(--plum)',
                        textDecoration: 'underline',
                        cursor: 'pointer',
                        font: 'inherit',
                        fontWeight: 700,
                      }}
                    >
                      Register with different details
                    </button>
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="safespace">
          <div className="w">
            <div className="eyebrow rv">A safe space, only for women</div>
            <h2 className="sec-title rv">
              Come as you are. Leave a little more yourself.
            </h2>
            <div className="pillars">
              <div className="pl4 rv">
                <i aria-hidden="true">♡</i>
                <h3>No judgement</h3>
                <p>
                  Nobody here is grading you. You are welcome exactly as you are
                  today.
                </p>
              </div>
              <div className="pl4 rv">
                <i aria-hidden="true">✦</i>
                <h3>No fear of &ldquo;what will they say&rdquo;</h3>
                <p>
                  A room of women who understand. What you reflect on stays
                  yours.
                </p>
              </div>
              <div className="pl4 rv">
                <i aria-hidden="true">☺</i>
                <h3>No pressure to impress</h3>
                <p>
                  No performing, no proving. You can simply listen, reflect and
                  take notes.
                </p>
              </div>
              <div className="pl4 rv">
                <i aria-hidden="true">↑</i>
                <h3>Space to grow</h3>
                <p>
                  Time to look inward and step into the most powerful version of
                  yourself.
                </p>
              </div>
            </div>
            <p className="power rv">
              You are not behind. You are not broken. You are a powerful woman
              who has been giving everything to everyone else.
            </p>
          </div>
        </section>

        <section className="loop">
          <div className="w">
            <div className="rv">
              <div className="eyebrow">Sound familiar?</div>
              <h2 className="sec-title">
                Knowing what to do is not the same as doing it.
              </h2>
              <p className="lead">
                Most of us are not short of advice, plans or motivation. The
                same thoughts just keep coming back and quietly steer our
                choices.
              </p>
              <p className="big">
                This session helps you notice the loop. That is where change
                starts.
              </p>
              <div className="pq rv">
                <p>
                  The realizations hit like a brick. At least I&apos;m aware now
                  and I don&apos;t see myself the same way.
                </p>
                <cite>21-Day Challenge participant</cite>
              </div>
            </div>

            <div className="bubbles rv" aria-hidden="true">
              <div className="bubble">&ldquo;I&apos;ll start on Monday.&rdquo;</div>
              <div className="bubble">&ldquo;What if I get it wrong?&rdquo;</div>
              <div className="bubble">&ldquo;Not the right time.&rdquo;</div>
              <div className="bubble">&ldquo;I know what to do…&rdquo;</div>
            </div>
          </div>
        </section>

        <section>
          <div className="w">
            <div className="eyebrow rv">What will we explore?</div>
            <h2 className="sec-title rv">In 60 minutes, we will explore</h2>
            <div className="grid5" id="explore">
              {[
                'The gap between knowing what to do and taking action.',
                'How recurring thoughts and patterns can influence choices.',
                'Why it is useful to take an honest look at different areas of life.',
                'How awareness can help you identify what needs attention.',
                'A simple three-step approach you can use again and again.',
              ].map((item) => (
                <div key={item} className="it rv">
                  <span className="tick" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  </span>
                  <p>{item}</p>
                </div>
              ))}
            </div>

            <div className="three rv">
              <div className="st">
                <div className="ic" aria-hidden="true">
                  👁
                </div>
                <h3>Awareness</h3>
                <p>Notice what is really going on.</p>
              </div>
              <div className="arrow" aria-hidden="true">
                →
              </div>
              <div className="st">
                <div className="ic" aria-hidden="true">
                  💡
                </div>
                <h3>Understanding</h3>
                <p>See why the pattern keeps repeating.</p>
              </div>
              <div className="arrow" aria-hidden="true">
                →
              </div>
              <div className="st">
                <div className="ic" aria-hidden="true">
                  🌱
                </div>
                <h3>Action</h3>
                <p>Take one more conscious step.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="who">
          <div className="w">
            <div className="eyebrow rv">Who is this for? Women only</div>
            <h2 className="sec-title rv">This session is for women who…</h2>
            <ul>
              <li className="rv">
                Have goals but struggle to follow through consistently, and feel
                stuck even after trying everything.
              </li>
              <li className="rv">Find yourself overthinking decisions.</li>
              <li className="rv">Want to understand your priorities better.</li>
              <li className="rv">
                Feel that your personal goals keep getting postponed.
              </li>
              <li className="rv">
                Want to begin the coming year with greater self-awareness.
              </li>
            </ul>
            <p className="reassure rv">
              You don&apos;t need to have everything figured out before joining.
            </p>
            <div className="pq rv">
              <p>
                This was exactly the topic I had needed for so long. I could
                relate to each and every word.
              </p>
              <cite>Dr. Farnaz A. · Masterclass participant</cite>
            </div>
          </div>
        </section>

        <section id="perks">
          <div className="w">
            <div className="eyebrow rv">When you register</div>
            <h2 className="sec-title rv">More than a one-hour session</h2>

            <div className="tabs rv" role="tablist" aria-label="What you get">
              <button
                type="button"
                className="tab"
                role="tab"
                id="t-class"
                aria-selected={activeTab === 'class'}
                aria-controls="panel"
                onClick={() => handleTabChange('class')}
              >
                The masterclass
              </button>
              <button
                type="button"
                className="tab"
                role="tab"
                id="t-gifts"
                aria-selected={activeTab === 'gifts'}
                aria-controls="panel"
                onClick={() => handleTabChange('gifts')}
              >
                Free goodies 🎁
              </button>
              <button
                type="button"
                className="tab"
                role="tab"
                id="t-comm"
                aria-selected={activeTab === 'comm'}
                aria-controls="panel"
                onClick={() => handleTabChange('comm')}
              >
                Free WhatsApp community
              </button>
              <button
                type="button"
                className="tab"
                role="tab"
                id="t-call"
                aria-selected={activeTab === 'call'}
                aria-controls="panel"
                onClick={() => handleTabChange('call')}
              >
                1:1 conversation
              </button>
            </div>

            <div
              ref={panelRef}
              className="panel"
              id="panel"
              role="tabpanel"
              aria-labelledby={`t-${activeTab}`}
            >
              {activeTab === 'class' && (
                <>
                  <span className="tag">Live · 60 minutes</span>
                  <h3>A guided hour of self-awareness</h3>
                  <p className="lead">
                    Explore why you stall even when you know what to do, and
                    learn the simple Awareness → Understanding → Action
                    approach. Listen, reflect and take notes at your own pace.
                  </p>
                  <ul className="pl">
                    <li>Live online with Humaira Baig</li>
                    <li>Sunday, 29 November 2026, 7:00 PM – 8:00 PM IST</li>
                    <li>No need to share anything private</li>
                  </ul>
                </>
              )}

              {activeTab === 'gifts' && (
                <>
                  <span className="tag">Free for registered participants</span>
                  <h3>Your free Clarity Starter Kit</h3>
                  <p className="lead">
                    A 6-page printable kit to use before, during and after the
                    masterclass. About 30 minutes in total. Shared with you in
                    the WhatsApp community.
                  </p>
                  <div className="gift">
                    {GIFTS.map((g) => (
                      <div key={g.title}>
                        <b>🎁 {g.title}</b>
                        <span>{g.desc}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeTab === 'comm' && (
                <>
                  <span className="tag">Free to join</span>
                  <h3>Join the free WhatsApp community</h3>
                  <p className="lead">
                    After you register, you are added to a free, supportive
                    community of women on the same path. Reminders and your
                    goodies are shared there.
                  </p>
                  <ul className="pl">
                    <li>Session reminder before we go live</li>
                    <li>Your free goodies in one place</li>
                    <li>Gentle prompts and reflections through the week</li>
                    <li>A safe, judgement-free circle of women</li>
                  </ul>
                  {registration && MASTERCLASS_CONFIG.communityLink ? (
                    <a
                      className="btn"
                      href={MASTERCLASS_CONFIG.communityLink}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Join WhatsApp community
                    </a>
                  ) : (
                    <a
                      className="btn"
                      href="#register"
                      onClick={scrollToRegister}
                    >
                      Register to join
                    </a>
                  )}
                </>
              )}

              {activeTab === 'call' && (
                <>
                  <span className="tag">Optional · after you register</span>
                  <h3>A short 1:1 conversation</h3>
                  <p className="lead">
                    This is not a webinar. After you register, you may be
                    invited to a one-to-one conversation to talk about where you
                    are right now and to hear how Humaira works with people, if
                    more support would suit you.
                  </p>
                  <ul className="pl">
                    <li>A personal conversation, not a group pitch</li>
                    <li>No obligation and no pressure to continue</li>
                    <li>You decide what happens next</li>
                  </ul>
                  <a
                    className="btn"
                    href="#register"
                    onClick={scrollToRegister}
                  >
                    Register for free
                  </a>
                </>
              )}
            </div>

            <div className="pq rv">
              <p>
                My challenges haven&apos;t disappeared, but my mindset has
                changed. I now know what I need to do, and it&apos;s time to
                take action.
              </p>
              <cite>Coaching client</cite>
            </div>
          </div>
        </section>

        <section id="proof">
          <div className="w">
            <div className="eyebrow rv">
              From Humaira&apos;s earlier community sessions
            </div>
            <h2 className="sec-title rv">What participants say</h2>

            <div className="vid rv">
              <video
                ref={videoRef}
                id="gist"
                src={ASSETS.video}
                poster={ASSETS.videoPoster}
                controls
                playsInline
                muted
                loop
                preload="metadata"
                aria-label="Video: what people experienced"
              />
              <div>
                <h3 style={{ fontSize: '1.4rem' }}>40 seconds. Their words.</h3>
                <p style={{ color: 'var(--muted)', marginTop: 8 }}>
                  Tap the speaker for the music. Then swipe through what others
                  said.
                </p>
                <div className="car-wrap">
                  <div
                    ref={carouselRef}
                    className="car"
                    id="tm"
                    tabIndex={0}
                    aria-label="Participant testimonials, scroll sideways"
                  >
                    {TESTIMONIALS.map((item) => (
                      <div key={item.n + item.p} className="tc">
                        <span className="pn">{item.p}</span>
                        <p>&ldquo;{item.q}&rdquo;</p>
                        <b>— {item.n}</b>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="rv" style={{ marginTop: 28 }}>
              <p style={{ fontWeight: 700, marginBottom: 12 }}>
                Watch their stories
              </p>
              <div className="vgrid">
                {STORY_VIDEOS.map((id, i) => (
                  <a
                    key={id}
                    href={`https://www.youtube.com/shorts/${id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    ▶ Story {i + 1}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="host">
          <div className="w">
            <div className="pic rv">
              <img
                src={ASSETS.hostPortrait}
                alt="Illustrated portrait of Humaira Baig"
              />
            </div>
            <div className="rv">
              <div className="eyebrow">Meet your host</div>
              <h2>Humaira Baig</h2>
              <div className="role">
                Founder, The Divine Direction™ | Living in Purpose
              </div>
              <p className="t">
                An educator and life coach with over 20 years of teaching
                experience and training in coaching, NLP and emotional
                wellbeing.
              </p>
              <p className="t">
                Her work focuses on helping people build self-awareness,
                recognise recurring patterns and make more conscious choices.
              </p>
              <div className="creds">
                <span>Educator</span>
                <span>Life coach</span>
                <span>NLP trained</span>
                <span>Emotional wellbeing</span>
              </div>
            </div>
          </div>
        </section>

        <section>
          <div className="w">
            <div className="note rv">
              <div className="eyebrow">A note about participation</div>
              <p>
                You are welcome to listen, reflect and take notes. You will not
                be required to share private experiences publicly.
              </p>
              <p>
                This is a coaching and personal-development masterclass, not
                therapy or a substitute for psychological or medical treatment.
              </p>
            </div>

            <h2 className="sec-title rv" style={{ marginTop: 48 }}>
              Questions, answered
            </h2>
            <div className="faq-search-wrap rv">
              <label className="faq-search-box" htmlFor="faq-search">
                <Search size={18} aria-hidden="true" />
                <input
                  id="faq-search"
                  type="search"
                  placeholder="Search questions (e.g. free, women, 1:1, replay)..."
                  aria-label="Search frequently asked questions"
                  value={faqQuery}
                  onChange={(e) => setFaqQuery(e.target.value)}
                />
                {faqQuery && (
                  <button
                    type="button"
                    className="faq-search-clear"
                    aria-label="Clear FAQ search"
                    onClick={() => setFaqQuery('')}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </label>
              {trimmedFaqQuery && (
                <p className="faq-search-meta" aria-live="polite">
                  Showing {filteredFaqs.length} of {FAQ_ITEMS.length} questions
                </p>
              )}
            </div>
            <div className="rv">
              {filteredFaqs.length > 0 ? (
                filteredFaqs.map((faq) => (
                  <FaqItem
                    key={faq.q}
                    question={faq.q}
                    answer={faq.a}
                    defaultOpen={Boolean(faq.open)}
                    autoExpand={Boolean(trimmedFaqQuery)}
                    prefersReducedMotion={prefersReducedMotion}
                  />
                ))
              ) : (
                <div className="faq-empty" role="status">
                  <p>
                    No questions matched &ldquo;{faqQuery.trim()}&rdquo;.
                  </p>
                  <button
                    type="button"
                    className="btn alt"
                    onClick={() => setFaqQuery('')}
                  >
                    Show all questions
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="final">
          <div className="w rv">
            <div className="eyebrow" style={{ color: 'var(--aqua)' }}>
              Ready to begin?
            </div>
            <h2>CLARITY WITHIN</h2>
            <p style={{ font: '700 1.25rem var(--display)', marginTop: 14 }}>
              Calling all powerful women who know they are meant for more. It is
              time to invest in yourself, in the right way.
            </p>
            <p className="meta">
              Sunday, 29 November 2026 · 7:00 PM – 8:00 PM IST
            </p>
            <a className="btn pulse" href="#register" onClick={scrollToRegister}>
              REGISTER FOR FREE
            </a>
            <p>
              Complete the registration form to receive the joining details.
            </p>
          </div>
        </section>

        <section className="newsletter" id="newsletter">
          <div className="w">
            <div className="nl-card rv">
              <div className="nl-copy">
                <div className="eyebrow">Stay in the loop</div>
                <h2>Gentle clarity notes, straight to your inbox</h2>
                <p>
                  Receive occasional reflections, self-awareness prompts, and
                  early invites to future women-only sessions from Humaira Baig.
                  No spam, unsubscribe anytime.
                </p>
              </div>

              {newsletterSaved ? (
                <div className="nl-success" role="status">
                  <CheckCircle2 size={22} aria-hidden="true" />
                  <div>
                    <strong>You&apos;re subscribed!</strong>
                    <p>
                      Thank you for joining The Divine Direction™ newsletter.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="nl-reset"
                    onClick={() => setNewsletterSaved(false)}
                  >
                    Add another email
                  </button>
                </div>
              ) : (
                <form
                  className="nl-form"
                  onSubmit={handleNewsletterSubmit}
                  noValidate
                >
                  <p hidden style={{ display: 'none' }}>
                    <label>
                      Leave this empty:{' '}
                      <input
                        name="newsletter-bot-field"
                        tabIndex={-1}
                        autoComplete="off"
                        value={newsletterBot}
                        onChange={(e) => setNewsletterBot(e.target.value)}
                      />
                    </label>
                  </p>
                  <div className="nl-row">
                    <label className="nl-input-wrap" htmlFor="newsletter-email">
                      <Mail size={18} aria-hidden="true" />
                      <input
                        id="newsletter-email"
                        name="newsletter_email"
                        type="email"
                        autoComplete="email"
                        maxLength={REGISTRATION_LIMITS.emailMaxLength}
                        placeholder="Enter your email address"
                        aria-label="Email address for newsletter"
                        value={newsletterEmail}
                        onChange={(e) => setNewsletterEmail(e.target.value)}
                      />
                    </label>
                    <button
                      type="submit"
                      className="btn"
                      disabled={newsletterSubmitting}
                    >
                      {newsletterSubmitting ? 'SAVING...' : 'SUBSCRIBE'}
                    </button>
                  </div>
                  {newsletterError && (
                    <div className="err" role="alert">
                      {newsletterError}
                    </div>
                  )}
                  <p className="nl-fine">
                    Free notes on self-awareness &amp; mindful living. Your email
                    stays private.
                  </p>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer>
        <img src={ASSETS.logo} alt="The Divine Direction logo" />
        <div>The Divine Direction™ | Living in Purpose</div>
        <button
          type="button"
          className="footer-host-link"
          onClick={() => setDashboardOpen(true)}
        >
          <Lock size={13} aria-hidden="true" />
          Host Dashboard
        </button>
      </footer>

      <RecentSignupToast
        aboveSticky={showSticky}
        onSelectRegister={() => scrollToRegister()}
      />

      <div className={`sticky ${showSticky ? 'show' : ''}`}>
        <div>
          <b>Clarity Within · Free</b>Sun 29 Nov, 7 PM IST
        </div>
        <a className="btn" href="#register" onClick={scrollToRegister}>
          Register free
        </a>
      </div>

      <HostDashboard
        isOpen={dashboardOpen}
        onClose={() => {
          setDashboardOpen(false);
          if (window.location.hash === '#admin') {
            window.history.replaceState(null, '', window.location.pathname);
          }
        }}
      />
    </>
  );
}
