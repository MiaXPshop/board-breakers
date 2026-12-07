import React, { useEffect, useRef, useState } from 'react';
import { BOSS_CATALOG, BOSS_ORDER } from '../engine/characters';
import { FACTION_CATALOG, FACTION_ORDER, UNIT_CATALOG } from '../engine/factions';
import { FactionId, UnitId } from '../engine/types';
import { hapticFeedback, shareOrCopy, useBackHandler } from '../platform/device';
import {
  AVATAR_FRAMES,
  AvatarFrameId,
  isFrameUnlocked,
} from '../profile/avatarFrames';
import {
  MAX_NICKNAME_LENGTH,
  PlayerAvatarConfig,
  PlayerProfile,
  compressAvatarPhoto,
  playerProfile,
  utf8ByteLength,
} from '../profile/playerProfile';
import { achievementsManager, PLATINUM_ACHIEVEMENTS_TARGET } from '../stats/achievements';
import { playerStats } from '../stats/playerStats';
import {
  AlertCircle,
  Camera,
  Check,
  Copy,
  Crown,
  Frame,
  Lock,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { PlayerAvatar } from './PlayerAvatar';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

const BOSS_IDS = BOSS_ORDER;

export const ProfileModal: React.FC<ProfileModalProps> = ({ open, onClose }) => {
  const [profile, setProfile] = useState<PlayerProfile>(() => playerProfile.getProfile());
  const [nicknameDraft, setNicknameDraft] = useState(() => playerProfile.getProfile().nickname);
  const [nickError, setNickError] = useState<string | null>(null);
  const [nickSaved, setNickSaved] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [tab, setTab] = useState<'avatar' | 'frames'>('avatar');
  const [rosterFilter, setRosterFilter] = useState<FactionId | 'bosses'>('crossover');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [unlockedAchievements, setUnlockedAchievements] = useState<Set<string>>(
    () => new Set(achievementsManager.getUnlockedIds())
  );
  const [showChampionCrown, setShowChampionCrown] = useState<boolean>(
    () => playerStats.getStats().showChampionCrown
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(open, onClose, 32);

  useEffect(() => {
    if (!open) return;
    const current = playerProfile.getProfile();
    setProfile(current);
    setNicknameDraft(current.nickname);
    setNickError(null);
    setNickSaved(false);
    setPhotoError(null);
    setUnlockedAchievements(new Set(achievementsManager.getUnlockedIds()));
    setShowChampionCrown(playerStats.getStats().showChampionCrown);

    const unsubProfile = playerProfile.subscribe((next) => {
      setProfile(next);
    });
    const unsubAch = achievementsManager.subscribe(() => {
      setUnlockedAchievements(new Set(achievementsManager.getUnlockedIds()));
    });
    const unsubStats = playerStats.subscribe((nextStats) => {
      setShowChampionCrown(Boolean(nextStats.showChampionCrown));
    });
    return () => {
      unsubProfile();
      unsubAch();
      unsubStats();
    };
  }, [open]);

  if (!open) return null;

  const handleSaveNickname = (e: React.FormEvent) => {
    e.preventDefault();
    hapticFeedback('tap');
    const res = playerProfile.setNickname(nicknameDraft);
    if (!res.ok) {
      setNickError(res.error ?? 'Некорректное имя.');
      setNickSaved(false);
      return;
    }
    setNickError(null);
    setNickSaved(true);
    window.setTimeout(() => setNickSaved(false), 1800);
  };

  const handleCopyId = async () => {
    const res = await shareOrCopy({ text: profile.profileId }, { preferNativeShare: false });
    if (res === 'copied') {
      hapticFeedback('tap');
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    }
  };

  const handleSelectAvatar = (next: PlayerAvatarConfig) => {
    hapticFeedback('tap');
    setPhotoError(null);
    playerProfile.setAvatar(next);
  };

  const handlePhotoSelected = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const res = await compressAvatarPhoto(file);
      if (!res.ok || !res.dataUrl) {
        setPhotoError(res.error ?? 'Не удалось загрузить фото.');
        return;
      }
      hapticFeedback('ability');
      playerProfile.setAvatar({ kind: 'photo', dataUrl: res.dataUrl });
    } finally {
      setPhotoBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSelectFrame = (frameId: AvatarFrameId) => {
    if (!isFrameUnlocked(frameId, unlockedAchievements)) return;
    hapticFeedback('tap');
    playerProfile.setFrame(frameId);
  };

  const unitsForFilter: UnitId[] =
    rosterFilter === 'bosses'
      ? []
      : [
          ...FACTION_CATALOG[rosterFilter].rosterOrder,
          ...FACTION_CATALOG[rosterFilter].specialUnits.filter(
            (u) => !FACTION_CATALOG[rosterFilter].rosterOrder.includes(u)
          ),
        ];

  const currentPhotoKb =
    profile.avatar.kind === 'photo'
      ? Math.max(1, Math.round(utf8ByteLength(profile.avatar.dataUrl) / 1024))
      : null;

  const championCrownUnlocked = unlockedAchievements.size >= PLATINUM_ACHIEVEMENTS_TARGET;
  const effectiveCrownVisible = championCrownUnlocked && showChampionCrown;

  const handleToggleChampionCrown = () => {
    if (!championCrownUnlocked) return;
    hapticFeedback('ability');
    playerStats.setShowChampionCrown(!showChampionCrown);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2.5 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          hapticFeedback('tap');
          onClose();
        }
      }}
    >
      <div
        data-testid="profile-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Профиль игрока"
        className="arcade-scroll flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-bb-border bg-bb-card shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-bb-border px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-bb-accent/15 text-bb-accent ring-1 ring-bb-accent/40">
              <User className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-black text-bb-text sm:text-lg">
                Профиль игрока
              </h2>
              <p className="truncate text-[11px] text-bb-muted">
                Отображается в P2P-матчах, друзьях и отчётах
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="profile-close-btn"
            aria-label="Закрыть профиль"
            onClick={() => {
              hapticFeedback('tap');
              onClose();
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-bb-border bg-bb-inset text-bb-muted transition hover:border-bb-accent hover:text-bb-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="arcade-scroll flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Identity Preview & Nickname Form (extra top padding so Champion Crown never clips!) */}
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-bb-border bg-bb-inset px-3.5 pb-3.5 pt-5 sm:flex-row sm:items-center">
            <PlayerAvatar
              avatar={profile.avatar}
              frameId={profile.frameId}
              showChampionCrown={effectiveCrownVisible}
              nickname={profile.nickname}
              size="xl"
              testId="profile-preview-avatar"
            />

            <div className="w-full min-w-0 flex-1 space-y-2.5">
              {/* Profile ID Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bb-border bg-bb-card px-2.5 py-1.5">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-bold text-bb-muted">Ваш ID:</span>
                  <span
                    data-testid="profile-id-value"
                    className="font-mono font-black tracking-wider text-bb-accent"
                  >
                    {profile.profileId}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="profile-copy-id-btn"
                  onClick={handleCopyId}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-bb-border bg-bb-inset px-2 py-0.5 text-[11px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Скопировано
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 text-bb-muted" />
                      Скопировать ID
                    </>
                  )}
                </button>
              </div>

              {/* Nickname Edit */}
              <form onSubmit={handleSaveNickname} className="flex items-center gap-1.5">
                <input
                  type="text"
                  data-testid="profile-nickname-input"
                  aria-label="Имя игрока"
                  maxLength={MAX_NICKNAME_LENGTH}
                  value={nicknameDraft}
                  onChange={(e) => {
                    setNicknameDraft(e.target.value);
                    setNickError(null);
                    setNickSaved(false);
                  }}
                  placeholder="Ваш ник (2–20 символов)"
                  className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-bb-border bg-bb-card px-3 py-1.5 text-xs font-bold text-bb-text placeholder:text-bb-muted/70 focus:border-bb-accent focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="profile-save-nickname-btn"
                  className="bb-btn-primary inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer"
                >
                  {nickSaved ? <Check className="h-3.5 w-3.5" /> : null}
                  <span>{nickSaved ? 'Готово' : 'Сохранить'}</span>
                </button>
              </form>

              {nickError && (
                <div
                  role="alert"
                  data-testid="profile-nick-error"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-300"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{nickError}</span>
                </div>
              )}

              {/* 50/50 Platinum Reward: Champion Crown Overlay Toggle */}
              <div
                data-testid="champion-crown-row"
                className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                  championCrownUnlocked
                    ? 'border-amber-400/50 bg-amber-950/20'
                    : 'border-bb-border bg-bb-card/70 opacity-85'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Crown
                    className={`h-4 w-4 shrink-0 ${
                      championCrownUnlocked ? 'text-amber-300' : 'text-bb-muted'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-black text-bb-text">Корона чемпиона</div>
                    <div className="text-[10px] leading-snug text-bb-muted">
                      {championCrownUnlocked
                        ? 'Поверх любой рамки и загруженного фото (50/50 Платина!)'
                        : `Откройте все ${PLATINUM_ACHIEVEMENTS_TARGET} достижений (${unlockedAchievements.size}/${PLATINUM_ACHIEVEMENTS_TARGET})`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={effectiveCrownVisible}
                  data-testid="champion-crown-toggle"
                  disabled={!championCrownUnlocked}
                  onClick={handleToggleChampionCrown}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
                    !championCrownUnlocked
                      ? 'cursor-not-allowed border-bb-border bg-bb-inset'
                      : effectiveCrownVisible
                        ? 'cursor-pointer border-amber-300 bg-amber-500 shadow-[0_0_10px_rgba(251,191,36,0.55)]'
                        : 'cursor-pointer border-bb-border bg-bb-inset'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      effectiveCrownVisible ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Tabs: Avatar vs Frames */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-bb-border bg-bb-inset p-1">
            <button
              type="button"
              data-testid="profile-tab-avatar"
              onClick={() => {
                hapticFeedback('tap');
                setTab('avatar');
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-black transition cursor-pointer ${
                tab === 'avatar'
                  ? 'bg-bb-accent text-white'
                  : 'text-bb-muted hover:text-bb-text'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Аватар</span>
            </button>
            <button
              type="button"
              data-testid="profile-tab-frames"
              onClick={() => {
                hapticFeedback('tap');
                setTab('frames');
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-black transition cursor-pointer ${
                tab === 'frames'
                  ? 'bg-bb-accent text-white'
                  : 'text-bb-muted hover:text-bb-text'
              }`}
            >
              <Frame className="h-3.5 w-3.5" />
              <span>Рамки ({AVATAR_FRAMES.filter((f) => isFrameUnlocked(f.id, unlockedAchievements)).length}/{AVATAR_FRAMES.length})</span>
            </button>
          </div>

          {/* Tab 1: Avatar Picker (Upload Photo + 29 Units + 3 Bosses) */}
          {tab === 'avatar' && (
            <div className="space-y-3">
              {/* Custom Photo Upload */}
              <div className="rounded-2xl border border-bb-border bg-bb-inset p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-bb-text">Своё фото с устройства</div>
                    <div className="text-[10.5px] text-bb-muted">
                      Авто-обрезка 128×128, сжатие ≤ 30 КБ для мгновенной передачи по P2P
                      {currentPhotoKb !== null ? ` • Сейчас: ${currentPhotoKb} КБ` : ''}
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    data-testid="profile-photo-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => void handlePhotoSelected(e.target.files)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    data-testid="profile-upload-photo-btn"
                    disabled={photoBusy}
                    onClick={() => {
                      hapticFeedback('tap');
                      fileInputRef.current?.click();
                    }}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-bb-accent/50 bg-bb-accent/15 px-3 py-1.5 text-xs font-black text-bb-accent transition hover:bg-bb-accent/25 disabled:opacity-60 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{photoBusy ? 'Сжатие...' : 'Загрузить фото'}</span>
                  </button>
                </div>

                {photoError && (
                  <div
                    role="alert"
                    data-testid="profile-photo-error"
                    className="mt-2 flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/35 px-2.5 py-1.5 text-[11px] text-rose-200"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span>{photoError}</span>
                  </div>
                )}
              </div>

              {/* Built-in Portraits Filter */}
              <div className="flex flex-wrap gap-1.5">
                {FACTION_ORDER.map((fid) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => {
                      hapticFeedback('tap');
                      setRosterFilter(fid);
                    }}
                    className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      rosterFilter === fid
                        ? 'bg-bb-accent text-white'
                        : 'border border-bb-border bg-bb-inset text-bb-muted hover:text-bb-text'
                    }`}
                  >
                    {FACTION_CATALOG[fid].shortName}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="profile-filter-bosses"
                  onClick={() => {
                    hapticFeedback('tap');
                    setRosterFilter('bosses');
                  }}
                  className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    rosterFilter === 'bosses'
                      ? 'bg-rose-600 text-white'
                      : 'border border-bb-border bg-bb-inset text-bb-muted hover:text-bb-text'
                  }`}
                >
                  Боссы ({BOSS_IDS.length})
                </button>
              </div>

              {/* Portraits Grid */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {rosterFilter === 'bosses'
                  ? BOSS_IDS.map((bossId) => {
                      const selected =
                        profile.avatar.kind === 'boss' && profile.avatar.bossId === bossId;
                      return (
                        <button
                          key={bossId}
                          type="button"
                          data-testid={`avatar-pick-boss-${bossId}`}
                          onClick={() => handleSelectAvatar({ kind: 'boss', bossId })}
                          className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition cursor-pointer ${
                            selected
                              ? 'border-rose-400 bg-rose-500/15 ring-1 ring-rose-400/50'
                              : 'border-bb-border bg-bb-inset hover:border-bb-accent/60'
                          }`}
                        >
                          <PlayerAvatar
                            avatar={{ kind: 'boss', bossId }}
                            frameId="default"
                            size="md"
                          />
                          <span className="line-clamp-1 text-[10.5px] font-bold text-bb-text">
                            {BOSS_CATALOG[bossId].name}
                          </span>
                        </button>
                      );
                    })
                  : unitsForFilter.map((unitId) => {
                      const def = UNIT_CATALOG[unitId];
                      const selected =
                        profile.avatar.kind === 'unit' && profile.avatar.unitId === unitId;
                      return (
                        <button
                          key={unitId}
                          type="button"
                          data-testid={`avatar-pick-unit-${unitId}`}
                          onClick={() => handleSelectAvatar({ kind: 'unit', unitId })}
                          className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition cursor-pointer ${
                            selected
                              ? 'border-bb-accent bg-bb-accent/15 ring-1 ring-bb-accent/50'
                              : 'border-bb-border bg-bb-inset hover:border-bb-accent/60'
                          }`}
                        >
                          <PlayerAvatar
                            avatar={{ kind: 'unit', unitId }}
                            frameId="default"
                            size="md"
                          />
                          <span className="line-clamp-1 text-[10.5px] font-bold text-bb-text">
                            {def.name}
                          </span>
                        </button>
                      );
                    })}
              </div>
            </div>
          )}

          {/* Tab 2: Frames Picker */}
          {tab === 'frames' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {AVATAR_FRAMES.map((frame) => {
                const unlocked = isFrameUnlocked(frame.id, unlockedAchievements);
                const selected = profile.frameId === frame.id;
                return (
                  <button
                    key={frame.id}
                    type="button"
                    data-testid={`frame-pick-${frame.id}`}
                    disabled={!unlocked}
                    onClick={() => handleSelectFrame(frame.id)}
                    className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-bb-accent bg-bb-accent/15 ring-1 ring-bb-accent/50 cursor-pointer'
                        : unlocked
                          ? 'border-bb-border bg-bb-inset hover:border-bb-accent/60 cursor-pointer'
                          : 'border-bb-border/60 bg-bb-inset/50 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <PlayerAvatar
                        avatar={profile.avatar}
                        frameId={frame.id}
                        nickname={profile.nickname}
                        size="md"
                      />
                      {!unlocked && (
                        <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border border-slate-700 bg-slate-950 text-amber-300">
                          <Lock className="h-3 w-3" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-black text-bb-text">
                          {frame.name}
                        </span>
                        {selected && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-black text-emerald-300">
                            Надета
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-bb-muted">
                        {unlocked ? frame.description : frame.unlockHint}
                      </p>
                      {!unlocked && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                          <Sparkles className="h-3 w-3" />
                          <span>Открывается достижением</span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
