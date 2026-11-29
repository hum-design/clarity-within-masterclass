import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  Download,
  Lock,
  LogOut,
  Mail,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ASSETS,
  FOCUS_OPTIONS,
  MASTERCLASS_CONFIG,
  REGISTRATION_LIMITS,
} from '../data/masterclassData';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';

interface RegistrationRecord {
  id: string;
  name: string;
  whatsapp: string;
  email: string;
  focus: string;
  womenOnlyConfirmed: boolean;
  contactConsent: boolean;
  createdAtMs: number;
}

interface NewsletterRecord {
  id: string;
  email: string;
  subscribed: boolean;
  createdAtMs: number;
}

type DashboardTab = 'registrations' | 'newsletter';

interface HostDashboardProps {
  isOpen: boolean;
  onClose: () => void;
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

function formatDateIst(ms: number): string {
  if (!ms) return 'Pending...';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function HostDashboard({ isOpen, onClose }: HostDashboardProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>('registrations');
  const [records, setRecords] = useState<RegistrationRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [subscribers, setSubscribers] = useState<NewsletterRecord[]>([]);
  const [loadingSubscribers, setLoadingSubscribers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusFilter, setFocusFilter] = useState('ALL');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const isAuthorizedHost = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === MASTERCLASS_CONFIG.hostEmail.toLowerCase(),
  );

  // Close modal on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Attach real-time Firestore listener ONLY when open, auth is ready, and user is verified host
  useEffect(() => {
    if (!isOpen || !authReady || !isAuthorizedHost) {
      setRecords([]);
      setLoadingRecords(false);
      return;
    }

    setLoadingRecords(true);
    const registrationsQuery = query(
      collection(db, 'registrations'),
      where('womenOnlyConfirmed', '==', true),
    );

    const unsubscribeRegs = onSnapshot(
      registrationsQuery,
      (snapshot) => {
        const items: RegistrationRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          let createdAtMs = 0;
          if (data.createdAt instanceof Timestamp) {
            createdAtMs = data.createdAt.toMillis();
          } else if (
            data.createdAt &&
            typeof data.createdAt.toMillis === 'function'
          ) {
            createdAtMs = data.createdAt.toMillis();
          }
          return {
            id: docSnap.id,
            name: typeof data.name === 'string' ? data.name : '',
            whatsapp: typeof data.whatsapp === 'string' ? data.whatsapp : '',
            email: typeof data.email === 'string' ? data.email : '',
            focus: typeof data.focus === 'string' ? data.focus : '',
            womenOnlyConfirmed: Boolean(data.womenOnlyConfirmed),
            contactConsent: Boolean(data.contactConsent),
            createdAtMs,
          };
        });

        items.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setRecords(items);
        setLoadingRecords(false);
      },
      (error) => {
        setLoadingRecords(false);
        try {
          handleFirestoreError(error, OperationType.LIST, 'registrations');
        } catch (wrapped) {
          setFatalError(
            wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
          );
        }
      },
    );

    setLoadingSubscribers(true);
    const newsletterQuery = query(
      collection(db, 'newsletter'),
      where('subscribed', '==', true),
    );

    const unsubscribeNewsletter = onSnapshot(
      newsletterQuery,
      (snapshot) => {
        const items: NewsletterRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          let createdAtMs = 0;
          if (data.createdAt instanceof Timestamp) {
            createdAtMs = data.createdAt.toMillis();
          } else if (
            data.createdAt &&
            typeof data.createdAt.toMillis === 'function'
          ) {
            createdAtMs = data.createdAt.toMillis();
          }
          return {
            id: docSnap.id,
            email: typeof data.email === 'string' ? data.email : '',
            subscribed: Boolean(data.subscribed),
            createdAtMs,
          };
        });

        items.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setSubscribers(items);
        setLoadingSubscribers(false);
      },
      (error) => {
        setLoadingSubscribers(false);
        try {
          handleFirestoreError(error, OperationType.LIST, 'newsletter');
        } catch (wrapped) {
          setFatalError(
            wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
          );
        }
      },
    );

    return () => {
      unsubscribeRegs();
      unsubscribeNewsletter();
    };
  }, [isOpen, authReady, isAuthorizedHost]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (focusFilter !== 'ALL') {
        if (focusFilter === 'UNSPECIFIED') {
          if (rec.focus) return false;
        } else if (rec.focus !== focusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.whatsapp.toLowerCase().includes(q) ||
        rec.email.toLowerCase().includes(q) ||
        rec.focus.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, focusFilter]);

  const filteredSubscribers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter((sub) => sub.email.toLowerCase().includes(q));
  }, [subscribers, searchQuery]);

  const stats = useMemo(() => {
    const withEmail = records.filter((r) => Boolean(r.email)).length;
    const focusCounts = new Map<string, number>();
    for (const rec of records) {
      if (!rec.focus) continue;
      focusCounts.set(rec.focus, (focusCounts.get(rec.focus) || 0) + 1);
    }
    let topFocus = '—';
    let topCount = 0;
    focusCounts.forEach((count, key) => {
      if (count > topCount) {
        topCount = count;
        topFocus = key;
      }
    });
    return {
      total: records.length,
      withEmail,
      topFocus,
    };
  }, [records]);

  const handleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in did not complete. Please allow popups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    setPendingDeleteId(null);
    await signOut(auth);
  };

  const handleConfirmDelete = async (
    collectionName: 'registrations' | 'newsletter',
    id: string,
  ) => {
    setDeletingId(id);
    setActionMessage('');
    const path = `${collectionName}/${id}`;
    try {
      await deleteDoc(doc(db, collectionName, id));
      setPendingDeleteId(null);
      setActionMessage(
        collectionName === 'newsletter'
          ? 'Newsletter subscriber removed.'
          : 'Registration removed.',
      );
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, path);
      } catch (wrapped) {
        setFatalError(
          wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
        );
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    let csv = '';
    let filename = '';

    if (activeTab === 'newsletter') {
      const headers = ['Email', 'Subscribed At (IST)'];
      const rows = filteredSubscribers.map((sub) => [
        escapeCsvCell(sub.email),
        escapeCsvCell(formatDateIst(sub.createdAtMs)),
      ]);
      csv = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) => r.join(',')),
      ].join('\r\n');
      filename = `clarity-within-newsletter-${dateStamp}.csv`;
    } else {
      const headers = [
        'Name',
        'WhatsApp',
        'Email',
        'Clarity Focus',
        'Women-Only Confirmed',
        'Contact Consent',
        'Registered At (IST)',
      ];
      const rows = filteredRecords.map((rec) => [
        escapeCsvCell(rec.name),
        escapeCsvCell(rec.whatsapp),
        escapeCsvCell(rec.email),
        escapeCsvCell(rec.focus || 'Not specified'),
        escapeCsvCell(rec.womenOnlyConfirmed ? 'Yes' : 'No'),
        escapeCsvCell(rec.contactConsent ? 'Yes' : 'No'),
        escapeCsvCell(formatDateIst(rec.createdAtMs)),
      ]);
      csv = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) => r.join(',')),
      ].join('\r\n');
      filename = `clarity-within-registrations-${dateStamp}.csv`;
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <div
      className="hd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Host Dashboard"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hd-shell">
        <div className="hd-header">
          <div className="hd-brand">
            <img src={ASSETS.logo} alt="The Divine Direction logo" />
            <div>
              <span className="eyebrow">Private Host Dashboard</span>
              <h2>Clarity Within Registrations</h2>
            </div>
          </div>
          <div className="hd-header-actions">
            {user && (
              <button
                type="button"
                className="hd-icon-btn"
                onClick={handleSignOut}
                title="Sign out"
              >
                <LogOut size={16} />
                <span>Sign out</span>
              </button>
            )}
            <button
              type="button"
              className="hd-close-btn"
              onClick={onClose}
              aria-label="Close Host Dashboard"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="hd-body">
          {!authReady ? (
            <div className="hd-gate">
              <p className="sub">Checking host session...</p>
            </div>
          ) : !user ? (
            <div className="hd-gate">
              <div className="hd-gate-icon" aria-hidden="true">
                <Lock size={26} />
              </div>
              <h3>Host Sign-In</h3>
              <p className="sub">
                Attendee registrations are private and protected by database
                security rules. Sign in with the authorized host Google account
                to view and export signups.
              </p>
              {authError && (
                <div className="err" role="alert">
                  {authError}
                </div>
              )}
              <button
                type="button"
                className="btn"
                onClick={handleSignIn}
                disabled={signingIn}
              >
                {signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
              </button>
            </div>
          ) : !isAuthorizedHost ? (
            <div className="hd-gate">
              <div className="hd-gate-icon" aria-hidden="true">
                <Lock size={26} />
              </div>
              <h3>Host access only</h3>
              <p className="sub">
                You are signed in as <strong>{user.email}</strong>, which does
                not have host access to this dashboard. Please switch to the
                authorized host account.
              </p>
              <div className="hd-gate-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={handleSignIn}
                  disabled={signingIn}
                >
                  Switch Google account
                </button>
                <button
                  type="button"
                  className="btn alt"
                  onClick={handleSignOut}
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="hd-signed-bar">
                <span className="hd-verified">
                  <ShieldCheck size={16} />
                  Signed in as <strong>{user.email}</strong>
                </span>
                <button
                  type="button"
                  className="btn alt hd-export-btn"
                  onClick={handleExportCsv}
                  disabled={
                    activeTab === 'newsletter'
                      ? filteredSubscribers.length === 0
                      : filteredRecords.length === 0
                  }
                >
                  <Download size={16} />
                  Export CSV (
                  {activeTab === 'newsletter'
                    ? filteredSubscribers.length
                    : filteredRecords.length}
                  )
                </button>
              </div>

              <div className="hd-tabs" role="tablist" aria-label="Dashboard sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'registrations'}
                  className={`hd-tab ${activeTab === 'registrations' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTab('registrations');
                    setPendingDeleteId(null);
                    setActionMessage('');
                  }}
                >
                  <Users size={15} aria-hidden="true" />
                  Registrations ({records.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'newsletter'}
                  className={`hd-tab ${activeTab === 'newsletter' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTab('newsletter');
                    setPendingDeleteId(null);
                    setActionMessage('');
                  }}
                >
                  <Mail size={15} aria-hidden="true" />
                  Newsletter ({subscribers.length})
                </button>
              </div>

              <div className="hd-stats">
                <div className="hd-stat">
                  <span>Total Seats Reserved</span>
                  <b>{stats.total}</b>
                </div>
                <div className="hd-stat">
                  <span>Newsletter Subscribers</span>
                  <b>{subscribers.length}</b>
                </div>
                <div className="hd-stat">
                  <span>Top Clarity Focus</span>
                  <b className="hd-stat-text">{stats.topFocus}</b>
                </div>
              </div>

              <div className="hd-controls">
                <label
                  className="hd-search"
                  aria-label={
                    activeTab === 'newsletter'
                      ? 'Search newsletter emails'
                      : 'Search registrations'
                  }
                >
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder={
                      activeTab === 'newsletter'
                        ? 'Search subscriber email...'
                        : 'Search name, WhatsApp, email, or focus...'
                    }
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </label>

                {activeTab === 'registrations' && (
                  <select
                    className="hd-select"
                    aria-label="Filter by clarity focus"
                    value={focusFilter}
                    onChange={(e) => setFocusFilter(e.target.value)}
                  >
                    <option value="ALL">All focus areas</option>
                    {FOCUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value="UNSPECIFIED">Not specified</option>
                  </select>
                )}
              </div>

              {actionMessage && (
                <p className="hd-feedback" role="status">
                  {actionMessage}
                </p>
              )}

              {activeTab === 'registrations' ? (
                loadingRecords ? (
                  <div className="hd-empty">
                    <p>Loading live registrations...</p>
                  </div>
                ) : filteredRecords.length === 0 ? (
                  <div className="hd-empty">
                    <Users size={28} aria-hidden="true" />
                    <p>
                      {records.length === 0
                        ? 'No registrations yet. New seats saved on the landing page will appear here live.'
                        : 'No registrations match your current search or filter.'}
                    </p>
                  </div>
                ) : (
                  <div className="hd-table-wrap">
                    <table className="hd-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>WhatsApp</th>
                          <th>Email</th>
                          <th>Clarity Focus</th>
                          <th>Registered (IST)</th>
                          <th aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRecords.map((rec) => {
                          const waDigits = rec.whatsapp.replace(/\D/g, '');
                          const hasSafeWa = /^[0-9]{10,18}$/.test(waDigits);
                          const hasSafeEmail =
                            Boolean(rec.email) &&
                            REGISTRATION_LIMITS.emailPattern.test(rec.email);
                          const isConfirming = pendingDeleteId === rec.id;
                          const isDeleting = deletingId === rec.id;
                          return (
                            <tr key={rec.id}>
                              <td data-label="Name">
                                <strong>{rec.name}</strong>
                              </td>
                              <td data-label="WhatsApp">
                                {hasSafeWa ? (
                                  <a
                                    className="hd-wa-link"
                                    href={`https://wa.me/${waDigits}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    {rec.whatsapp}
                                  </a>
                                ) : (
                                  rec.whatsapp
                                )}
                              </td>
                              <td data-label="Email">
                                {hasSafeEmail ? (
                                  <a
                                    className="hd-wa-link"
                                    href={`mailto:${encodeURIComponent(rec.email)}`}
                                  >
                                    {rec.email}
                                  </a>
                                ) : rec.email ? (
                                  rec.email
                                ) : (
                                  <span className="hd-muted">—</span>
                                )}
                              </td>
                              <td data-label="Clarity Focus">
                                {rec.focus ? (
                                  <span className="hd-focus-pill">{rec.focus}</span>
                                ) : (
                                  <span className="hd-muted">Not specified</span>
                                )}
                              </td>
                              <td data-label="Registered">
                                <span className="hd-date">
                                  {formatDateIst(rec.createdAtMs)}
                                </span>
                              </td>
                              <td className="hd-action-cell">
                                {isConfirming ? (
                                  <div className="hd-confirm-row">
                                    <button
                                      type="button"
                                      className="hd-danger-btn"
                                      disabled={isDeleting}
                                      onClick={() =>
                                        handleConfirmDelete('registrations', rec.id)
                                      }
                                    >
                                      {isDeleting ? 'Removing...' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      className="hd-ghost-btn"
                                      disabled={isDeleting}
                                      onClick={() => setPendingDeleteId(null)}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="hd-trash-btn"
                                    aria-label={`Remove ${rec.name}`}
                                    onClick={() => setPendingDeleteId(rec.id)}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : loadingSubscribers ? (
                <div className="hd-empty">
                  <p>Loading newsletter subscribers...</p>
                </div>
              ) : filteredSubscribers.length === 0 ? (
                <div className="hd-empty">
                  <Mail size={28} aria-hidden="true" />
                  <p>
                    {subscribers.length === 0
                      ? 'No newsletter signups yet. New email signups will appear here live.'
                      : 'No newsletter emails match your search.'}
                  </p>
                </div>
              ) : (
                <div className="hd-table-wrap">
                  <table className="hd-table">
                    <thead>
                      <tr>
                        <th>Email Address</th>
                        <th>Subscribed (IST)</th>
                        <th aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSubscribers.map((sub) => {
                        const hasSafeEmail =
                          Boolean(sub.email) &&
                          REGISTRATION_LIMITS.emailPattern.test(sub.email);
                        const isConfirming = pendingDeleteId === sub.id;
                        const isDeleting = deletingId === sub.id;
                        return (
                          <tr key={sub.id}>
                            <td data-label="Email">
                              {hasSafeEmail ? (
                                <a
                                  className="hd-wa-link"
                                  href={`mailto:${encodeURIComponent(sub.email)}`}
                                >
                                  {sub.email}
                                </a>
                              ) : (
                                sub.email
                              )}
                            </td>
                            <td data-label="Subscribed">
                              <span className="hd-date">
                                {formatDateIst(sub.createdAtMs)}
                              </span>
                            </td>
                            <td className="hd-action-cell">
                              {isConfirming ? (
                                <div className="hd-confirm-row">
                                  <button
                                    type="button"
                                    className="hd-danger-btn"
                                    disabled={isDeleting}
                                    onClick={() =>
                                      handleConfirmDelete('newsletter', sub.id)
                                    }
                                  >
                                    {isDeleting ? 'Removing...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    className="hd-ghost-btn"
                                    disabled={isDeleting}
                                    onClick={() => setPendingDeleteId(null)}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="hd-trash-btn"
                                  aria-label={`Remove ${sub.email}`}
                                  onClick={() => setPendingDeleteId(sub.id)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
