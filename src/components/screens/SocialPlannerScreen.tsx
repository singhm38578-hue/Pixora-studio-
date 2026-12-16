import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Hash,
  Info,
  Layers,
  List,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { SocialPlatform, SocialPost, SocialPostStatus } from '../../types/workspace';

const PLATFORMS: { id: SocialPlatform; label: string; short: string; color: string }[] = [
  { id: 'instagram-post', label: 'Instagram Post', short: 'IG Post', color: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30' },
  { id: 'instagram-story', label: 'Instagram Story', short: 'IG Story', color: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30' },
  { id: 'facebook', label: 'Facebook', short: 'Facebook', color: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30' },
  { id: 'youtube', label: 'YouTube', short: 'YouTube', color: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30' },
  { id: 'whatsapp-status', label: 'WhatsApp Status', short: 'WhatsApp', color: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30' },
  { id: 'linkedin', label: 'LinkedIn', short: 'LinkedIn', color: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30' },
];

const STATUS_META: Record<SocialPostStatus, { label: string; badge: string; dot: string }> = {
  draft: {
    label: 'Draft',
    badge: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-500/15 dark:text-zinc-300 dark:border-zinc-500/30',
    dot: 'bg-zinc-500 dark:bg-zinc-400',
  },
  planned: {
    label: 'Planned',
    badge: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    dot: 'bg-violet-600 dark:bg-violet-400',
  },
  published: {
    label: 'Published',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    dot: 'bg-rose-600 dark:bg-rose-400',
  },
};

function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayKey(): string {
  return formatDateKey(new Date());
}

function getMonthDays(year: number, month: number): (Date | null)[] {
  const firstDay = new Date(year, month, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

interface PostFormState {
  id: string | null;
  title: string;
  platform: SocialPlatform;
  scheduledDate: string;
  scheduledTime: string;
  status: SocialPostStatus;
  caption: string;
  hashtagsText: string;
  linkedProjectId: string;
  brandProfileId: string;
  notes: string;
}

function makeEmptyForm(defaultDate: string, activeBrandId: string): PostFormState {
  return {
    id: null,
    title: '',
    platform: 'instagram-post',
    scheduledDate: defaultDate,
    scheduledTime: '10:00',
    status: 'planned',
    caption: '',
    hashtagsText: '',
    linkedProjectId: '',
    brandProfileId: activeBrandId || '',
    notes: '',
  };
}

export const SocialPlannerScreen: React.FC = () => {
  const {
    socialPosts,
    createSocialPost,
    updateSocialPost,
    deleteSocialPost,
    projects,
    brandProfiles,
    activeBrandId,
    openProjectInEditor,
    navigate,
    plannerDraftPrefill,
    clearPlannerDraftPrefill,
  } = useWorkspace();

  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [statusFilter, setStatusFilter] = useState<'all' | SocialPostStatus>('all');
  const [platformFilter, setPlatformFilter] = useState<'all' | SocialPlatform>('all');

  const today = useMemo(() => new Date(), []);
  const [calendarYear, setCalendarYear] = useState(today.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(getTodayKey());

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<PostFormState>(() => makeEmptyForm(getTodayKey(), activeBrandId));
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Consume draft prefill from AI Content Writer
  useEffect(() => {
    if (!plannerDraftPrefill) return;
    setForm({
      id: null,
      title: plannerDraftPrefill.title || 'New Campaign Post',
      platform: 'instagram-post',
      scheduledDate: getTodayKey(),
      scheduledTime: '10:00',
      status: 'draft',
      caption: plannerDraftPrefill.caption || '',
      hashtagsText: plannerDraftPrefill.hashtags || '',
      linkedProjectId: plannerDraftPrefill.linkedProjectId || '',
      brandProfileId: activeBrandId || '',
      notes: '',
    });
    setFormError(null);
    setIsFormOpen(true);
    clearPlannerDraftPrefill();
  }, [plannerDraftPrefill, activeBrandId, clearPlannerDraftPrefill]);

  const projectMap = useMemo(() => {
    const map = new Map(projects.map((p) => [p.id, p]));
    return map;
  }, [projects]);

  const brandMap = useMemo(() => {
    const map = new Map(brandProfiles.map((b) => [b.id, b]));
    return map;
  }, [brandProfiles]);

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | SocialPostStatus, number> = {
      all: socialPosts.length,
      draft: 0,
      planned: 0,
      published: 0,
      cancelled: 0,
    };
    for (const post of socialPosts) {
      counts[post.status] += 1;
    }
    return counts;
  }, [socialPosts]);

  const filteredPosts = useMemo(() => {
    return socialPosts
      .filter((post) => {
        if (statusFilter !== 'all' && post.status !== statusFilter) return false;
        if (platformFilter !== 'all' && post.platform !== platformFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const aKey = `${a.scheduledDate} ${a.scheduledTime || '00:00'}`;
        const bKey = `${b.scheduledDate} ${b.scheduledTime || '00:00'}`;
        return aKey.localeCompare(bKey);
      });
  }, [socialPosts, statusFilter, platformFilter]);

  const postsByDate = useMemo(() => {
    const grouped = new Map<string, SocialPost[]>();
    for (const post of filteredPosts) {
      const existing = grouped.get(post.scheduledDate) || [];
      existing.push(post);
      grouped.set(post.scheduledDate, existing);
    }
    return grouped;
  }, [filteredPosts]);

  const calendarCells = useMemo(() => getMonthDays(calendarYear, calendarMonth), [calendarYear, calendarMonth]);
  const monthLabel = useMemo(() => {
    return new Date(calendarYear, calendarMonth, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }, [calendarYear, calendarMonth]);

  const selectedDayPosts = postsByDate.get(selectedDateKey) || [];

  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(11);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(0);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  };

  const openCreateForm = (dateKey?: string) => {
    setForm(makeEmptyForm(dateKey || selectedDateKey || getTodayKey(), activeBrandId));
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (post: SocialPost) => {
    setForm({
      id: post.id,
      title: post.title,
      platform: post.platform,
      scheduledDate: post.scheduledDate,
      scheduledTime: post.scheduledTime || '10:00',
      status: post.status,
      caption: post.caption,
      hashtagsText: post.hashtags || '',
      linkedProjectId: post.linkedProjectId || '',
      brandProfileId: post.brandProfileId || '',
      notes: post.notes || '',
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) {
      setFormError('Please enter a post title.');
      return;
    }
    if (!form.scheduledDate) {
      setFormError('Please pick a schedule date.');
      return;
    }

    const normalizedHashtags = form.hashtagsText
      .split(/[\s,]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
      .slice(0, 30)
      .join(' ');

    const payload = {
      title,
      platform: form.platform,
      scheduledDate: form.scheduledDate,
      scheduledTime: form.scheduledTime || '10:00',
      status: form.status,
      caption: form.caption.trim(),
      hashtags: normalizedHashtags,
      linkedProjectId: form.linkedProjectId || null,
      brandProfileId: form.brandProfileId || null,
      notes: form.notes.trim() || undefined,
    };

    if (form.id) {
      updateSocialPost(form.id, payload);
    } else {
      createSocialPost(payload);
    }

    setSelectedDateKey(form.scheduledDate);
    setIsFormOpen(false);
    setFormError(null);
  };

  const handleCopyPostCopy = async (post: SocialPost) => {
    const fullText = [post.caption, post.hashtags].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(fullText || post.title);
      setCopiedId(post.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === post.id ? null : curr)), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const renderPostCard = (post: SocialPost) => {
    const platformMeta = PLATFORMS.find((p) => p.id === post.platform) || PLATFORMS[0];
    const statusMeta = STATUS_META[post.status];
    const linkedProject = post.linkedProjectId ? projectMap.get(post.linkedProjectId) : undefined;
    const brandProfile = post.brandProfileId ? brandMap.get(post.brandProfileId) : undefined;

    return (
      <div
        key={post.id}
        data-testid={`planner-post-card-${post.id}`}
        className="rounded-xl border border-[#E4E4E8] bg-white p-4 space-y-3 hover:border-[#6D28D9]/40 transition-colors dark:border-[#272732] dark:bg-[#15151B] dark:hover:border-white/20"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${platformMeta.color}`}>
                {platformMeta.short}
              </span>
              <span className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${statusMeta.badge}`}>
                {statusMeta.label}
              </span>
              {brandProfile && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-[#E4E4E8] bg-[#F4F4F6] text-[#52525B] dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                  {brandProfile.brandName}
                </span>
              )}
            </div>
            <h3 className="text-sm font-semibold text-[#18181B] truncate dark:text-[#F4F4F5]">{post.title}</h3>
            <p className="text-xs text-[#71717A] flex items-center gap-1.5 dark:text-[#8A8A98]">
              <Clock className="w-3.5 h-3.5 text-[#71717A] dark:text-[#8A8A98]" />
              {post.scheduledDate} at {post.scheduledTime || '10:00'}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <select
              aria-label={`Change status for ${post.title}`}
              value={post.status}
              onChange={(e) => updateSocialPost(post.id, { status: e.target.value as SocialPostStatus })}
              className="text-xs bg-[#FAFAFB] border border-[#E4E4E8] rounded-lg px-2 py-1 text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:bg-[#0D0D11] dark:border-[#272732] dark:text-[#F4F4F5] dark:focus:border-violet-500"
            >
              <option value="draft">Draft</option>
              <option value="planned">Planned</option>
              <option value="published">Published</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <button
              type="button"
              onClick={() => openEditForm(post)}
              title="Edit post"
              className="p-1.5 rounded-lg text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F6] transition-colors dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/10"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => deleteSocialPost(post.id)}
              title="Delete post"
              className="p-1.5 rounded-lg text-[#71717A] hover:text-rose-600 hover:bg-rose-50 transition-colors dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/10"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {post.caption && (
          <p className="text-xs text-[#52525B] whitespace-pre-line line-clamp-3 leading-relaxed dark:text-[#B4B4C0]">
            {post.caption}
          </p>
        )}

        {post.hashtags.trim().length > 0 && (() => {
          const tags = post.hashtags.split(/[\s,]+/).filter(Boolean);
          return (
            <div className="flex flex-wrap gap-1.5">
              {tags.slice(0, 8).map((tag, idx) => (
                <span key={`${tag}-${idx}`} className="text-[11px] text-[#6D28D9] bg-[#F5F3FF] px-2 py-0.5 rounded dark:text-violet-300/90 dark:bg-violet-500/10">
                  {tag}
                </span>
              ))}
              {tags.length > 8 && (
                <span className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">+{tags.length - 8} more</span>
              )}
            </div>
          );
        })()}

        {linkedProject && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E4E8] bg-[#FAFAFB] p-2 dark:border-[#272732] dark:bg-[#0D0D11]">
            <div className="flex items-center gap-2.5 min-w-0">
              {linkedProject.thumbnailDataUrl ? (
                <img
                  src={linkedProject.thumbnailDataUrl}
                  alt={linkedProject.title}
                  className="w-10 h-10 rounded-md object-cover border border-[#E4E4E8] shrink-0 dark:border-[#272732]"
                />
              ) : (
                <div className="w-10 h-10 rounded-md bg-[#F5F3FF] flex items-center justify-center shrink-0 dark:bg-violet-500/15">
                  <Layers className="w-4 h-4 text-[#6D28D9] dark:text-violet-400" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">Linked PIXORA Design</p>
                <p className="text-xs font-medium text-[#18181B] truncate dark:text-[#F4F4F5]">{linkedProject.title}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openProjectInEditor(linkedProject.id)}
              className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-[#6D28D9] hover:text-[#5B21B6] px-2.5 py-1.5 rounded-lg bg-[#F5F3FF] hover:bg-[#EDE9FE] transition-colors dark:text-violet-300 dark:hover:text-violet-200 dark:bg-violet-500/10 dark:hover:bg-violet-500/20"
            >
              Open
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-1 border-t border-[#E4E4E8] dark:border-white/5">
          <span className="text-[11px] text-[#71717A] dark:text-[#8A8A98]">
            {post.notes ? post.notes.slice(0, 60) : 'Manual publishing workflow'}
          </span>
          <button
            type="button"
            onClick={() => handleCopyPostCopy(post)}
            className="inline-flex items-center gap-1 text-xs text-[#52525B] hover:text-[#18181B] transition-colors dark:text-slate-300 dark:hover:text-white"
          >
            {copiedId === post.id ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Caption
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E4E8] pb-5 dark:border-[#272732]">
        <div>
          <div className="flex items-center gap-2 text-[#6D28D9] dark:text-[#A78BFA] text-xs font-semibold uppercase tracking-wider mb-1">
            <CalendarDays className="w-4 h-4" />
            Content Calendar &amp; Campaign Tracker
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B] tracking-tight dark:text-[#F4F4F5]">
            Social Media Planner
          </h1>
          <p className="text-sm text-[#52525B] mt-1 dark:text-[#B4B4C0]">
            Plan posts on a monthly calendar, link your saved PIXORA designs, and track every campaign from draft to published.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('writer')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E8] bg-white hover:bg-[#F4F4F6] text-xs font-medium text-[#18181B] transition-colors dark:border-[#272732] dark:bg-[#15151B] dark:hover:bg-[#1C1C24] dark:text-[#F4F4F5]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#6D28D9] dark:text-violet-400" />
            AI Content Writer
          </button>
          <button
            type="button"
            data-testid="planner-new-post-btn"
            onClick={() => openCreateForm()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-xs sm:text-sm font-semibold text-white transition-colors dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
          >
            <Plus className="w-4 h-4" />
            Plan New Post
          </button>
        </div>
      </div>

      {/* Honest Disclosure Banner */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-3 dark:border-amber-500/25 dark:bg-amber-500/10">
        <Info className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
        <p className="text-xs text-amber-900 dark:text-amber-100/90 leading-relaxed">
          <strong className="font-semibold text-amber-950 dark:text-amber-200">Planning &amp; Tracking Workspace:</strong> Automatic publishing directly to Instagram, Facebook, YouTube, WhatsApp, or LinkedIn is not enabled (external platform publishing requires official OAuth apps and API review). Use this planner to schedule dates, link your PIXORA designs, copy captions, and mark posts as published once posted.
        </p>
      </div>

      {/* Filters & View Mode Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'draft', 'planned', 'published', 'cancelled'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                statusFilter === status
                  ? 'bg-[#6D28D9] text-white border-[#6D28D9] dark:bg-violet-600 dark:border-violet-500'
                  : 'bg-white text-[#52525B] border-[#E4E4E8] hover:border-[#D4D4DC] hover:text-[#18181B] dark:bg-[#15151B] dark:text-[#B4B4C0] dark:border-[#272732] dark:hover:border-white/20'
              }`}
            >
              {status === 'all' ? 'All' : STATUS_META[status].label} ({statusCounts[status]})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by platform"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value as 'all' | SocialPlatform)}
            className="text-xs bg-white border border-[#E4E4E8] rounded-lg px-3 py-1.5 text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:bg-[#15151B] dark:border-[#272732] dark:text-[#F4F4F5] dark:focus:border-violet-500"
          >
            <option value="all">All Platforms</option>
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-[#E4E4E8] bg-white p-0.5 dark:border-[#272732] dark:bg-[#15151B]">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-[#6D28D9] text-white dark:bg-violet-600'
                  : 'text-[#52525B] hover:text-[#18181B] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Calendar
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#6D28D9] text-white dark:bg-violet-600'
                  : 'text-[#52525B] hover:text-[#18181B] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Calendar or List */}
      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Calendar Grid */}
          <div className="lg:col-span-8 rounded-2xl border border-[#E4E4E8] bg-white p-4 sm:p-5 dark:border-[#272732] dark:bg-[#15151B]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base sm:text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">{monthLabel}</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCalendarYear(now.getFullYear());
                    setCalendarMonth(now.getMonth());
                    setSelectedDateKey(formatDateKey(now));
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#E4E4E8] text-xs text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:text-white dark:hover:bg-white/5"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Previous month"
                  className="p-1.5 rounded-lg border border-[#E4E4E8] text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:text-white dark:hover:bg-white/5"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  className="p-1.5 rounded-lg border border-[#E4E4E8] text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:text-white dark:hover:bg-white/5"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[#71717A] mb-2 dark:text-[#8A8A98]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <div key={day} className="py-1">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {calendarCells.map((cellDate, idx) => {
                if (!cellDate) {
                  return <div key={`empty-${idx}`} className="min-h-[64px] sm:min-h-[82px] rounded-lg bg-[#FAFAFB] dark:bg-white/[0.02]" />;
                }
                const key = formatDateKey(cellDate);
                const dayPosts = postsByDate.get(key) || [];
                const isSelected = key === selectedDateKey;
                const isToday = key === getTodayKey();

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDateKey(key)}
                    className={`min-h-[64px] sm:min-h-[82px] rounded-lg p-1.5 text-left border transition-colors flex flex-col justify-between ${
                      isSelected
                        ? 'border-[#6D28D9] bg-[#F5F3FF] dark:border-violet-500 dark:bg-violet-500/15'
                        : 'border-[#E4E4E8] bg-[#FAFAFB] hover:border-[#D4D4DC] dark:border-[#272732] dark:bg-[#0D0D11] dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-medium ${
                          isToday
                            ? 'text-[#6D28D9] font-bold dark:text-violet-300'
                            : isSelected
                              ? 'text-[#5B21B6] dark:text-white'
                              : 'text-[#18181B] dark:text-slate-300'
                        }`}
                      >
                        {cellDate.getDate()}
                      </span>
                      {dayPosts.length > 0 && (
                        <span className="text-[10px] font-semibold text-[#6D28D9] bg-[#EDE9FE] px-1.5 rounded dark:text-violet-300 dark:bg-violet-500/20">
                          {dayPosts.length}
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5 w-full overflow-hidden">
                      {dayPosts.slice(0, 2).map((p) => (
                        <div key={p.id} className="flex items-center gap-1 truncate">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_META[p.status].dot}`} />
                          <span className="text-[10px] text-[#52525B] truncate dark:text-slate-300">{p.title}</span>
                        </div>
                      ))}
                      {dayPosts.length > 2 && (
                        <span className="text-[10px] text-[#71717A] dark:text-slate-500">+{dayPosts.length - 2} more</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Agenda */}
          <div className="lg:col-span-4 rounded-2xl border border-[#E4E4E8] bg-white p-4 sm:p-5 flex flex-col gap-4 dark:border-[#272732] dark:bg-[#15151B]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-[#71717A] dark:text-[#8A8A98]">Selected Date</p>
                <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">{selectedDateKey}</h3>
              </div>
              <button
                type="button"
                onClick={() => openCreateForm(selectedDateKey)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE] text-xs font-medium transition-colors dark:bg-violet-600/20 dark:text-violet-300 dark:hover:bg-violet-600/30"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {selectedDayPosts.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 border border-dashed border-[#D4D4DC] rounded-xl dark:border-white/10">
                <CalendarIcon className="w-8 h-8 text-[#71717A] mb-2 dark:text-slate-600" />
                <p className="text-sm font-medium text-[#18181B] dark:text-slate-300">No posts planned for {selectedDateKey}</p>
                <p className="text-xs text-[#71717A] mt-1 dark:text-[#8A8A98]">
                  Schedule a post and link a saved PIXORA design so your campaign stays organized.
                </p>
                <button
                  type="button"
                  onClick={() => openCreateForm(selectedDateKey)}
                  className="mt-4 px-3.5 py-2 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] text-xs font-semibold text-white transition-colors dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                >
                  Schedule Post
                </button>
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto max-h-[540px] pr-1">
                {selectedDayPosts.map(renderPostCard)}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPosts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D4DC] bg-white py-14 px-6 text-center dark:border-white/10 dark:bg-[#15151B]">
              <CalendarDays className="w-10 h-10 text-[#71717A] mx-auto mb-3 dark:text-slate-600" />
              <h3 className="text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">No planned posts match this filter</h3>
              <p className="text-xs text-[#71717A] mt-1 max-w-md mx-auto dark:text-[#8A8A98]">
                Create your first post plan or generate captions with the AI Content Writer and send them straight here.
              </p>
              <button
                type="button"
                onClick={() => openCreateForm()}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-xs font-semibold text-white dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
              >
                <Plus className="w-4 h-4" />
                Plan New Post
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPosts.map(renderPostCard)}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Post Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl border border-[#E4E4E8] bg-white p-5 sm:p-6 shadow-2xl my-auto dark:border-[#272732] dark:bg-[#15151B]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                {form.id ? 'Edit Planned Post' : 'Plan New Social Post'}
              </h2>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F6] dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Post Title *</label>
                <input
                  type="text"
                  data-testid="planner-title-input"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g., Weekend 20% Off Shop Offer"
                  className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-violet-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Platform</label>
                  <select
                    value={form.platform}
                    onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value as SocialPlatform }))}
                    className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:focus:border-violet-500"
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Status</label>
                  <select
                    data-testid="planner-status-select"
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as SocialPostStatus }))}
                    className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:focus:border-violet-500"
                  >
                    <option value="draft">Draft</option>
                    <option value="planned">Planned</option>
                    <option value="published">Published</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Scheduled Date *</label>
                  <input
                    type="date"
                    value={form.scheduledDate}
                    onChange={(e) => setForm((f) => ({ ...f, scheduledDate: e.target.value }))}
                    className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Time</label>
                  <input
                    type="time"
                    value={form.scheduledTime}
                    onChange={(e) => setForm((f) => ({ ...f, scheduledTime: e.target.value }))}
                    className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:focus:border-violet-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Link Saved PIXORA Design</label>
                  <select
                    data-testid="planner-project-select"
                    value={form.linkedProjectId}
                    onChange={(e) => setForm((f) => ({ ...f, linkedProjectId: e.target.value }))}
                    className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:focus:border-violet-500"
                  >
                    <option value="">No linked design</option>
                    {projects.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.title} ({proj.width}×{proj.height})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Brand Profile</label>
                  <select
                    value={form.brandProfileId}
                    onChange={(e) => setForm((f) => ({ ...f, brandProfileId: e.target.value }))}
                    className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:focus:border-violet-500"
                  >
                    <option value="">None</option>
                    {brandProfiles.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.brandName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Post Caption</label>
                <textarea
                  rows={3}
                  data-testid="planner-caption-input"
                  value={form.caption}
                  onChange={(e) => setForm((f) => ({ ...f, caption: e.target.value }))}
                  placeholder="Write your promotional copy or paste from AI Content Writer..."
                  className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#6D28D9] resize-y dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1 flex items-center gap-1 dark:text-[#B4B4C0]">
                  <Hash className="w-3.5 h-3.5 text-[#6D28D9] dark:text-violet-400" />
                  Hashtags (space or comma separated)
                </label>
                <input
                  type="text"
                  value={form.hashtagsText}
                  onChange={(e) => setForm((f) => ({ ...f, hashtagsText: e.target.value }))}
                  placeholder="#ShopLocal #FestiveSale #PixoraStudio"
                  className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1 dark:text-[#B4B4C0]">Internal Notes</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Optional reminder, boost budget, or link in bio..."
                  className="w-full rounded-xl border border-[#E4E4E8] bg-[#FAFAFB] px-3 py-2 text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none focus:border-[#6D28D9] dark:border-[#272732] dark:bg-[#0D0D11] dark:text-[#F4F4F5] dark:placeholder:text-[#8A8A98] dark:focus:border-violet-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E8] text-xs font-medium text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F6] dark:border-[#272732] dark:text-[#B4B4C0] dark:hover:text-white dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="planner-save-btn"
                  className="px-5 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-xs sm:text-sm font-semibold text-white transition-colors dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6]"
                >
                  {form.id ? 'Save Changes' : 'Save Post Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SocialPlannerScreen;
