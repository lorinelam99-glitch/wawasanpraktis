import { useEffect, useId, useState } from 'react';
import { Check, Mail } from 'lucide-react';
import type { User } from 'firebase/auth';
import { SITE_INFO } from '../data/seedPosts';
import { subscribeEmailNewsletter } from '../lib/firebase';
import {
  NEWSLETTER_TOPICS,
  isValidSubscriberEmail,
  type NewsletterSource,
  type NewsletterTopic,
} from '../utils/retentionLogic';
import { formatCategoryByLang, type SiteLang } from '../utils/i18n';
import type { BlogCategory } from '../types/blog';

const STORAGE_SUBSCRIBED_EMAIL = 'wp_newsletter_email_v1';

function readStoredEmail(): string {
  try {
    return localStorage.getItem(STORAGE_SUBSCRIBED_EMAIL) || '';
  } catch {
    return '';
  }
}

function saveStoredEmail(email: string): void {
  try {
    if (email) {
      localStorage.setItem(STORAGE_SUBSCRIBED_EMAIL, email);
    } else {
      localStorage.removeItem(STORAGE_SUBSCRIBED_EMAIL);
    }
  } catch {
    // ignore storage errors
  }
}

interface NewsletterFormProps {
  variant: 'band' | 'inline';
  source: NewsletterSource;
  defaultTopic?: NewsletterTopic;
  user: User | null;
  lang?: SiteLang;
}

export function NewsletterForm({
  variant,
  source,
  defaultTopic = 'Semua Topik',
  user,
  lang = 'id',
}: NewsletterFormProps) {
  const isEn = lang === 'en';
  const emailFieldId = useId();
  const topicFieldId = useId();

  const [savedEmail, setSavedEmail] = useState<string>(() => readStoredEmail());
  const [email, setEmail] = useState<string>(() => readStoredEmail() || user?.email || '');
  const [topic, setTopic] = useState<NewsletterTopic>(defaultTopic);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>(() =>
    readStoredEmail() ? 'done' : 'idle'
  );
  const [message, setMessage] = useState('');

  useEffect(() => {
    setTopic(defaultTopic);
  }, [defaultTopic]);

  useEffect(() => {
    if (!email && user?.email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  const formatTopicOption = (t: NewsletterTopic): string => {
    if (t === 'Semua Topik') {
      return isEn ? 'All Finance Topics' : 'Semua Topik Keuangan';
    }
    return formatCategoryByLang(t as BlogCategory, lang, t);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidSubscriberEmail(email)) {
      setStatus('error');
      setMessage(
        isEn
          ? 'Please enter a valid email address.'
          : 'Masukkan alamat email yang valid (contoh: nama@email.com).'
      );
      return;
    }

    setStatus('loading');
    setMessage('');
    try {
      const result = await subscribeEmailNewsletter({
        email,
        name: user?.displayName || '',
        topic,
        source,
      });
      saveStoredEmail(result.email);
      setSavedEmail(result.email);
      setEmail(result.email);
      setStatus('done');
      setMessage(
        result.status === 'already_subscribed'
          ? isEn
            ? `${result.email} is already subscribed to our updates.`
            : `${result.email} sudah terdaftar di buletin Wawasan Praktis.`
          : isEn
            ? `Subscribed! New ${formatTopicOption(topic).toLowerCase()} guides will be sent to ${result.email}.`
            : `Berhasil terdaftar! Ringkasan artikel baru (${topic}) akan dikirim ke ${result.email}.`
      );
    } catch (err) {
      setStatus('error');
      setMessage(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not save your subscription right now. Please try again.'
            : 'Gagal menyimpan langganan saat ini. Coba lagi sebentar.'
      );
    }
  };

  const handleReset = () => {
    saveStoredEmail('');
    setSavedEmail('');
    setStatus('idle');
    setMessage('');
  };

  if (variant === 'inline') {
    return (
      <section
        aria-label={isEn ? 'Article newsletter subscription' : 'Langganan buletin artikel'}
        className="mt-12 rounded-2xl bg-[#EEF4F8] dark:bg-[#0B1928] border border-[#D5DFE8] dark:border-[#1A2D40] p-6 sm:p-7 print:hidden"
      >
        <div className="flex items-start gap-3 mb-4">
          <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#132638] border border-[#D5DFE8] dark:border-[#1E344A] text-[#0B4F7A] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
            <Mail className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]">
              {isEn ? 'Weekly Finance Digest' : 'Buletin Artikel Baru'}
            </p>
            <h2 className="font-display text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] leading-snug mt-0.5">
              {isEn
                ? 'Get practical finance essays right when they publish'
                : 'Terima panduan keuangan praktis langsung di email Anda'}
            </h2>
          </div>
        </div>

        {status === 'done' && savedEmail ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p
              role="status"
              className="text-sm text-[#0B4F7A] dark:text-[#2DD4BF] flex items-center gap-2"
            >
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {message ||
                  (isEn
                    ? `Subscribed with ${savedEmail}.`
                    : `Terdaftar dengan email ${savedEmail}.`)}
              </span>
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-medium text-[#4A6073] dark:text-[#8FA5B8] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] underline underline-offset-4 cursor-pointer"
            >
              {isEn ? 'Use another email' : 'Ganti email'}
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label htmlFor={emailFieldId} className="sr-only">
                  {isEn ? 'Email address' : 'Alamat email'}
                </label>
                <input
                  id={emailFieldId}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (status === 'error') {
                      setStatus('idle');
                      setMessage('');
                    }
                  }}
                  placeholder={isEn ? 'yourname@email.com' : 'nama@email.com'}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#07111B] border border-[#C6D5E2] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor={topicFieldId} className="sr-only">
                  {isEn ? 'Preferred topic' : 'Topik pilihan'}
                </label>
                <select
                  id={topicFieldId}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as NewsletterTopic)}
                  className="w-full px-3 py-2.5 text-xs bg-white dark:bg-[#07111B] border border-[#C6D5E2] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                >
                  {NEWSLETTER_TOPICS.map((t) => (
                    <option key={t} value={t}>
                      {formatTopicOption(t)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="btn-press w-full px-4 py-2.5 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-60 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  {status === 'loading'
                    ? isEn
                      ? 'Saving...'
                      : 'Menyimpan...'
                    : isEn
                      ? 'Subscribe'
                      : 'Langganan'}
                </button>
              </div>
            </div>
            {message && (
              <p
                role={status === 'error' ? 'alert' : 'status'}
                className={`text-xs ${
                  status === 'error'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                }`}
              >
                {message}
              </p>
            )}
            <p className="text-[11.5px] text-[#4A6073] dark:text-[#8FA5B8]">
              {isEn
                ? 'Free, no login required, zero spam. Unsubscribe anytime.'
                : 'Gratis, tanpa perlu masuk akun, tanpa spam. Bisa berhenti kapan saja.'}
            </p>
          </form>
        )}
      </section>
    );
  }

  // Full-width tonal band on HomeView
  return (
    <section
      aria-labelledby="buletin-beranda-heading"
      className="bg-[#EEF4F8] dark:bg-[#0B1928] border-y border-[#D5DFE8] dark:border-[#1A2D40]"
    >
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-14 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="min-w-0 lg:col-span-6 space-y-2.5">
          <p className="text-xs font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]">
            {isEn ? 'Newsletter' : 'Buletin Berkala'}
          </p>
          <h2
            id="buletin-beranda-heading"
            className="font-display text-2xl sm:text-[2rem] font-semibold leading-tight tracking-[-0.02em] text-[#0B1B2B] dark:text-[#F0F6FA]"
          >
            {isEn
              ? 'Clear personal finance summaries straight to your inbox'
              : 'Ringkasan wawasan finansial langsung ke email Anda'}
          </h2>
          <p className="text-sm sm:text-[15px] text-[#475D70] dark:text-[#96ACBF] leading-relaxed max-w-lg">
            {isEn
              ? `Enter your email to get notified whenever new practical guides publish on ${SITE_INFO.domain}. No account needed, no spam.`
              : `Masukkan email Anda untuk menerima pemberitahuan saat catatan baru terbit di ${SITE_INFO.domain}. Tanpa perlu login, tanpa spam.`}
          </p>
        </div>

        <div className="min-w-0 lg:col-span-6">
          {status === 'done' && savedEmail ? (
            <div className="rounded-xl bg-white/85 dark:bg-[#0F1E2E] border border-[#C6D5E2] dark:border-[#1E344A] p-5 space-y-2">
              <p
                role="status"
                className="text-sm font-medium text-[#0B4F7A] dark:text-[#2DD4BF] flex items-start gap-2.5"
              >
                <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {message ||
                    (isEn
                      ? `You are subscribed with ${savedEmail}.`
                      : `Email ${savedEmail} sudah terdaftar di buletin Wawasan Praktis.`)}
                </span>
              </p>
              <div className="pl-6">
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-medium text-[#4A6073] dark:text-[#8FA5B8] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] underline underline-offset-4 cursor-pointer"
                >
                  {isEn ? 'Subscribe with a different email' : 'Daftarkan alamat email lain'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-7">
                  <label htmlFor={emailFieldId} className="sr-only">
                    {isEn ? 'Email address' : 'Alamat email'}
                  </label>
                  <input
                    id={emailFieldId}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (status === 'error') {
                        setStatus('idle');
                        setMessage('');
                      }
                    }}
                    placeholder={isEn ? 'Enter your email address...' : 'Masukkan alamat email Anda...'}
                    className="w-full px-4 py-3 text-sm bg-white dark:bg-[#07111B] border border-[#C6D5E2] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label htmlFor={topicFieldId} className="sr-only">
                    {isEn ? 'Preferred topic' : 'Topik minat'}
                  </label>
                  <select
                    id={topicFieldId}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value as NewsletterTopic)}
                    className="w-full px-3.5 py-3 text-sm bg-white dark:bg-[#07111B] border border-[#C6D5E2] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                  >
                    {NEWSLETTER_TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {formatTopicOption(t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#475D70] dark:text-[#8FA5B8]">
                  {isEn ? 'Free updates · Unsubscribe anytime' : 'Gratis · Berhenti berlangganan kapan saja'}
                </span>
                <button
                  type="submit"
                  disabled={status === 'loading'}
                  className="btn-press px-6 py-2.5 text-sm font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] dark:text-[#04252C] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {status === 'loading'
                    ? isEn
                      ? 'Subscribing...'
                      : 'Mendaftarkan...'
                    : isEn
                      ? 'Subscribe to Newsletter'
                      : 'Daftar Buletin'}
                </button>
              </div>

              {message && (
                <p
                  role={status === 'error' ? 'alert' : 'status'}
                  className={`text-xs ${
                    status === 'error'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                  }`}
                >
                  {message}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
