import { getPieceDef } from './characters';
import { AbilityDefinition } from './factions';
import { ExtraActionSource, GameState, Piece, RandomEventId } from './types';

export interface ExtraActionBannerInfo {
  source: ExtraActionSource;
  title: string;
  subtitle: string;
  tone: 'lime' | 'cyan' | 'amber' | 'rose';
}

export interface PieceStatusChip {
  id: string;
  icon: string;
  label: string;
  tone: 'lime' | 'amber' | 'rose' | 'sky' | 'violet' | 'slate' | 'emerald';
  description: string;
}

/**
 * Formats cooldown label for active abilities on badges.
 */
export function formatActiveCooldownBadge(cooldown: number): string {
  if (cooldown >= 99) return '1×/бой';
  if (cooldown <= 0) return '0 КД';
  return `КД ${cooldown}`;
}

/**
 * Computes accurate passive status text & cooldown for any passive ability on a live Piece.
 */
export function getPassiveBadgeStatus(
  piece: Piece,
  abilityDef: AbilityDefinition
): { label: string; isDepleted: boolean; isOnCooldown: boolean } {
  if (
    abilityDef.id === 'undying' ||
    abilityDef.id === 'mc_salvation' ||
    abilityDef.id === 'sw_force_wisdom' ||
    abilityDef.id === 'bo_tk_barrier'
  ) {
    return piece.passiveUsed
      ? { label: 'ПАССИВ • Потрачена', isDepleted: true, isOnCooldown: false }
      : { label: 'ПАССИВ • Готова', isDepleted: false, isOnCooldown: false };
  }
  if (abilityDef.id === 'bo_immortal_glaive') {
    return piece.glaiveReviveUsed
      ? { label: 'ПАССИВ • Спасение потрачено', isDepleted: true, isOnCooldown: false }
      : { label: 'ПАССИВ • Глефа готова', isDepleted: false, isOnCooldown: false };
  }
  if (abilityDef.id === 'sw_imperial_drill') {
    const cd = piece.imperialDrillCd ?? 0;
    return cd > 0
      ? { label: `ПАССИВ • КД ${cd}`, isDepleted: false, isOnCooldown: true }
      : { label: 'ПАССИВ • Готова', isDepleted: false, isOnCooldown: false };
  }
  if (abilityDef.id === 'sw_soresu_master') {
    const cd = piece.soresuCd ?? 0;
    return cd > 0
      ? { label: `ПАССИВ • КД ${cd}`, isDepleted: false, isOnCooldown: true }
      : { label: 'ПАССИВ • Готова', isDepleted: false, isOnCooldown: false };
  }
  if (abilityDef.id === 'kryptonian_resilience') {
    const cd = piece.kryptonPassiveCd ?? 0;
    return cd > 0
      ? { label: `ПАССИВ • КД ${cd}`, isDepleted: false, isOnCooldown: true }
      : { label: 'ПАССИВ • Готова', isDepleted: false, isOnCooldown: false };
  }
  if (abilityDef.id === 'sith_armor') {
    const cd = piece.sithArmorCd ?? 0;
    return cd > 0
      ? { label: `ПАССИВ • КД ${cd}`, isDepleted: false, isOnCooldown: true }
      : { label: 'ПАССИВ • Готова', isDepleted: false, isOnCooldown: false };
  }
  if (abilityDef.id === 'menacing_aura') {
    const cd = piece.menacingShieldCd ?? 0;
    return cd > 0
      ? { label: `ПАССИВ • КД ${cd}`, isDepleted: false, isOnCooldown: true }
      : { label: 'ПАССИВ • Готова', isDepleted: false, isOnCooldown: false };
  }
  return { label: 'ПАССИВ', isDepleted: false, isOnCooldown: false };
}

/**
 * Derives the honest banner text & tone for whichever extra-action source is currently active.
 * Guarantees "Сандевистан" is ONLY displayed when David Martinez's Sandevistan actually triggered!
 */
export function getExtraActionBannerInfo(state: GameState): ExtraActionBannerInfo | null {
  if (state.winner) return null;

  const lockedPiece = state.lockedPieceId
    ? state.pieces.find((p) => p.id === state.lockedPieceId)
    : undefined;

  // 1. Active locked piece (Sandevistan, Holiday, or Madness Rage mid-chain)
  if (lockedPiece) {
    const pieceName = getPieceDef(lockedPiece).name;
    if (state.extraActionSource === 'sandevistan' || lockedPiece.sandevistanActive) {
      const left = Math.max(1, lockedPiece.sandevistanMovesLeft);
      return {
        source: 'sandevistan',
        title: '⚡ Сандевистан активен!',
        subtitle: `Дэвид Мартинес совершает ускоренные действия (осталось: ${left}).`,
        tone: 'lime',
      };
    }
    if (
      state.extraActionSource === 'event_holiday' ||
      lockedPiece.extraMoveSource === 'event_holiday'
    ) {
      const left = Math.max(1, lockedPiece.extraMovesLeft ?? 1);
      return {
        source: 'event_holiday',
        title: '🎉 Событие: Праздник (неуязвимость + 2 хода)',
        subtitle: `${pieceName} выполняет 2-й ход подряд (осталось: ${left}).`,
        tone: 'amber',
      };
    }
    const left = Math.max(1, lockedPiece.extraMovesLeft ?? 1);
    return {
      source: 'madness_rage',
      title: '🔥 Ярость Маднесса (2 хода подряд за серию потерь)',
      subtitle: `${pieceName} в ярости — выполните дополнительный ход (осталось: ${left}).`,
      tone: 'rose',
    };
  }

  // 2. Pending Holiday or Madness Rage piece ready to take its 2-move chain on active team's turn
  const pendingFury = state.pieces.find((p) => p.team === state.activeTeam && p.furyActive);
  if (pendingFury) {
    const pieceName = getPieceDef(pendingFury).name;
    const isHoliday =
      pendingFury.extraMoveSource === 'event_holiday' ||
      state.extraActionSource === 'event_holiday';
    if (isHoliday) {
      return {
        source: 'event_holiday',
        title: '🎉 Событие: Праздник (неуязвимость + 2 хода)',
        subtitle: `${pieceName} получил щит неуязвимости и 2 хода подряд в этот ход.`,
        tone: 'amber',
      };
    }
    return {
      source: 'madness_rage',
      title: '🔥 Ярость Маднесса (2 хода подряд за серию потерь)',
      subtitle: `${pieceName} получил 2 хода подряд после серии потерь вашей стороны.`,
      tone: 'rose',
    };
  }

  // 3. Random Event "Double Turn" (pending extraTurnTeam or currently inside bonus turn)
  if (
    state.extraActionSource === 'event_double_turn' ||
    state.extraTurnTeam === state.activeTeam
  ) {
    const teamRu = state.activeTeam === 'white' ? 'Белые' : 'Чёрные';
    return {
      source: 'event_double_turn',
      title: '⚡ Событие: Двойной ход (2 действия подряд)',
      subtitle:
        state.extraTurnTeam === state.activeTeam
          ? `${teamRu} ходят 2 раза подряд — после этого действия очередь останется у вас.`
          : `${teamRu} выполняют бонусный второй ход подряд!`,
      tone: 'cyan',
    };
  }

  return null;
}

/**
 * Extracts all active status effects on a piece with human-readable tooltip descriptions.
 */
export function getPieceStatusChips(piece: Piece): PieceStatusChip[] {
  const chips: PieceStatusChip[] = [];

  if (piece.sandevistanActive) {
    chips.push({
      id: 'sandevistan',
      icon: '⚡',
      label: `Сандевистан (${piece.sandevistanMovesLeft}х)`,
      tone: 'lime',
      description: 'Имплант Дэвида Мартинеса: 2 ускоренных действия подряд за 1 ход.',
    });
  }

  if (piece.furyActive || (piece.extraMovesLeft ?? 0) > 0) {
    const isHoliday = piece.extraMoveSource === 'event_holiday';
    const left = piece.extraMovesLeft && piece.extraMovesLeft > 0 ? piece.extraMovesLeft : 2;
    chips.push({
      id: isHoliday ? 'holiday' : 'madness_rage',
      icon: isHoliday ? '🎉' : '🔥',
      label: isHoliday ? `Праздник (×${left})` : `Ярость (×${left})`,
      tone: isHoliday ? 'amber' : 'rose',
      description: isHoliday
        ? 'Событие «Праздник»: фигура получает 2 хода подряд и неуязвимость на 1 ход.'
        : 'Ярость Маднесса (за 3+ потери подряд): Конь или Хэнк совершает 2 хода подряд.',
    });
  }

  if ((piece.karmaDamage ?? 0) > 0) {
    chips.push({
      id: 'karma_kr',
      icon: '💜',
      label: `KR (-${piece.karmaDamage} HP)`,
      tone: 'violet',
      description: `Карма Санса (Кошмар): в начале следующего хода отряда герой получит -${piece.karmaDamage} HP отложенного урона.`,
    });
  }

  if ((piece.invulnerableTurns ?? 0) > 0) {
    chips.push({
      id: 'invulnerable',
      icon: '🛡',
      label: 'Неуязвимость',
      tone: 'amber',
      description: 'Фигуру невозможно уничтожить или ранить до истечения щита.',
    });
  }

  if ((piece.damageShieldTurns ?? 0) > 0) {
    chips.push({
      id: 'jedi_guard',
      icon: '🛡️',
      label: 'Стойка (-70% ур.)',
      tone: 'sky',
      description: 'Защитная стойка Оби-Вана Кеноби: следующий удар босса или союзника нанесёт на 70% меньше урона.',
    });
  }

  if (piece.frozenTurns > 0) {
    chips.push({
      id: 'frozen',
      icon: '❄',
      label: `Заморозка (${piece.frozenTurns}х)`,
      tone: 'sky',
      description: 'Фигура заморожена: не может ходить и применять способности.',
    });
  }

  if ((piece.stunnedTurns ?? 0) > 0) {
    chips.push({
      id: 'stunned',
      icon: '💫',
      label: `Оглушение (${piece.stunnedTurns}х)`,
      tone: 'amber',
      description: 'Фигура оглушена и пропускает действия на этот ход.',
    });
  }

  if (piece.webbedStage === 1) {
    chips.push({
      id: 'web1',
      icon: '🕸',
      label: 'Паутина (обездвижен)',
      tone: 'slate',
      description: '1-й этап паутины Паука: фигура застряла и не может ходить этот ход.',
    });
  } else if (piece.webbedStage === 2) {
    chips.push({
      id: 'web2',
      icon: '🕸',
      label: 'Паутина (без атаки)',
      tone: 'slate',
      description: '2-й этап паутины Паука: можно перемещаться, но нельзя атаковать.',
    });
  }

  if ((piece.bloodTrappedTurns ?? 0) > 0) {
    chips.push({
      id: 'blood',
      icon: '🩸',
      label: 'В крови (нет отхода)',
      tone: 'rose',
      description: 'Пятно крови (Правила Маднесса): фигура не может отступать назад 1 ход.',
    });
  }

  if (piece.debtMarkedBy) {
    chips.push({
      id: 'debt',
      icon: '👁',
      label: 'Метка долга',
      tone: 'rose',
      description: 'Метка Аудитора: нельзя бить Аудитора и уходить дальше 2 клеток от него. Аудитор может «Списать долг» и переманить цель.',
    });
  }

  if (piece.heavySpunUp) {
    chips.push({
      id: 'spinup',
      icon: '🔫',
      label: 'Раскрутка',
      tone: 'amber',
      description: 'Пулемётчик раскрутил миниган после прошлого шага: в этот ход он не может двигаться, но может атаковать или стрелять.',
    });
  }

  if ((piece.armorStacks ?? 0) > 0) {
    chips.push({
      id: 'armor',
      icon: '🛡',
      label: `Броня GOL3M ×${piece.armorStacks}`,
      tone: 'amber',
      description: 'Заряды брони Голиафа для «Сброса брони»: 1 — толчок, 2 — таран вперёд на 2 клетки, 3 — круговой взрыв радиуса 1.',
    });
  }

  if ((piece.disguisedTurns ?? 0) > 0) {
    chips.push({
      id: 'disguise',
      icon: '🎭',
      label: 'Маскировка',
      tone: 'violet',
      description: 'Шпион скрыт: неуязвим для обычных взятий на 1 ход (уязвим только к взрывам).',
    });
  }

  if (piece.adrenalineActive) {
    chips.push({
      id: 'adrenaline',
      icon: '⚡',
      label: 'Адреналин (+1 прыжок)',
      tone: 'rose',
      description: 'Хэнк в адреналине после взятия: в этот ход может прыгать на увеличенную дистанцию 3×1.',
    });
  }

  if (piece.stickyJumpReady) {
    chips.push({
      id: 'sticky',
      icon: '💣',
      label: 'Липучий прыжок готов',
      tone: 'amber',
      description: 'Подрывник подготовил липучку: в этот ход доступен дальний прыжок 3+1 сквозь фигуры.',
    });
  }

  if (piece.sniperAnchored) {
    chips.push({
      id: 'anchored',
      icon: '🎯',
      label: 'Засел (до края)',
      tone: 'amber',
      description: 'Снайпер TF2 засел в позиции: выстрел по прямой достаёт до самого края доски.',
    });
  }

  if ((piece.reloadTurns ?? 0) > 0) {
    chips.push({
      id: 'reload',
      icon: '🔄',
      label: 'Перезарядка',
      tone: 'slate',
      description: 'Штраф за промах Снайпера A.T.P.: фигура тратит этот ход на перезарядку.',
    });
  }

  if (piece.hypnotizedDir) {
    chips.push({
      id: 'hypnosis',
      icon: '🌀',
      label: 'Гипноз Фобоса',
      tone: 'violet',
      description: 'Фобос навязал вектор шага: если цель ударит своего союзника, она перейдёт под контроль Фобоса на 1 ход.',
    });
  }

  if (piece.mindControlledBy) {
    chips.push({
      id: 'mind_control',
      icon: '🧠',
      label: 'Под контролем',
      tone: 'violet',
      description: 'Временно подчинена Фобосу на 1 ход, после чего вернётся к исходной команде.',
    });
  }

  if ((piece.noAttackTurns ?? 0) > 0) {
    chips.push({
      id: 'no_attack',
      icon: '🚫',
      label: `Без атаки (${piece.noAttackTurns}х)`,
      tone: 'slate',
      description: 'Фигура может перемещаться, но не может атаковать врагов, пока длится эффект.',
    });
  }

  if (piece.trickyPhase) {
    chips.push({
      id: 'tricky_phase',
      icon: piece.trickyPhase === 'demon' ? '👹' : '🤡',
      label: piece.trickyPhase === 'demon' ? 'Фаза: Демон' : 'Фаза: Клоун',
      tone: piece.trickyPhase === 'demon' ? 'rose' : 'amber',
      description:
        piece.trickyPhase === 'demon'
          ? 'Демон: не ходит, бьёт как ферзь до 2 клеток, но при гибели не возрождается.'
          : 'Клоун: ходит как король, не бьёт, отталкивает соседей и 1 раз возрождается через 2 хода.',
    });
  }

  if ((piece.catMutationTurns ?? 0) > 0) {
    chips.push({
      id: 'cat_mutation',
      icon: '🐱',
      label: `Мутация (${piece.catMutationTurns}х)${piece.catShieldActive ? ' • Щит' : ''}`,
      tone: 'emerald',
      description:
        'Событие «Кошачья мутация» (Mewgenics): +1 кошачий щит выживаемости и дикий рывок на любую соседнюю клетку вокруг.',
    });
  }

  if ((piece.forceReflectTurns ?? 0) > 0) {
    chips.push({
      id: 'force_reflect',
      icon: '⚔️',
      label: `Отражение Силы (${piece.forceReflectTurns}х)`,
      tone: 'sky',
      description: 'Стойка Оби-Вана: первый дальний удар или телеграф босса отражается обратно в атакующего (22 ур. боссу)!',
    });
  }

  if ((piece.glaiveCurseTurns ?? 0) > 0) {
    chips.push({
      id: 'glaive_curse',
      icon: '🔱',
      label: `Проклятие глефы +30% (${piece.glaiveCurseTurns}х)`,
      tone: 'amber',
      description: 'Проклятие Корвуса Глейва: цель получает +30% урона от всех союзников сквозь щиты.',
    });
  }

  if ((piece.quantumRealmTurns ?? 0) > 0) {
    chips.push({
      id: 'quantum_realm',
      icon: '⚛️',
      label: `Квантовый мир (${piece.quantumRealmTurns}х)`,
      tone: 'sky',
      description: 'Человек-муравей уменьшился в Квантовый мир: неуязвим к атакам и телеграфам; при выходе получит усиление +16 ур.!',
    });
  }

  if (piece.quantumEmpowered) {
    chips.push({
      id: 'quantum_empowered',
      icon: '💥',
      label: 'Квантовый разгон (+16)',
      tone: 'rose',
      description: 'Следующая атака или Удар Великана Человека-муравья нанесёт +16 пробивного урона!',
    });
  }

  if ((piece.eagleMarkTurns ?? 0) > 0) {
    chips.push({
      id: 'eagle_mark',
      icon: '🦅',
      label: `Метка орла +35% (${piece.eagleMarkTurns}х)`,
      tone: 'amber',
      description: 'Метка орла Сан-Ди (Ноа): все атаки союзников по цели наносят +35% пробивного урона!',
    });
  }

  if ((piece.kobaCounterTurns ?? 0) > 0) {
    chips.push({
      id: 'koba_counter',
      icon: '💢',
      label: `Контратака Кобы (${piece.kobaCounterTurns}х)`,
      tone: 'rose',
      description: 'Яростная контратака: при получении удара Коба автоматически наносит 16 ответного урона!',
    });
  }

  if ((piece.packOnslaughtTurns ?? 0) > 0) {
    chips.push({
      id: 'pack_onslaught',
      icon: '🐾',
      label: `Натиск стаи +6 (${piece.packOnslaughtTurns}х)`,
      tone: 'lime',
      description: 'Натиск стаи Цезаря: атаки и способности союзника наносят +6 бонусного урона!',
    });
  }

  return chips;
}

export interface EventGuideItem {
  id: RandomEventId;
  icon: string;
  name: string;
  desc: string;
}

export const RANDOM_EVENT_GUIDE_ITEMS: readonly EventGuideItem[] = [
  { id: 'mine', icon: '💣', name: 'Мина', desc: 'На случайной пустой клетке появляется мина — при наступании взрывает радиус 1.' },
  { id: 'portal', icon: '🌀', name: 'Парный Телепорт', desc: 'Открывает пару порталов A ⇄ B на 5 ходов: шаг в один переносит к другому.' },
  { id: 'whirlwind', icon: '🌪', name: 'Вихрь 3×3', desc: 'Раскидывает фигуры вокруг эпицентра на 1 клетку (Стив с Алмазной бронёй иммунен).' },
  { id: 'fire', icon: '🔥', name: 'Пожар (2 хода)', desc: 'Подсвечивает клетки телеграфом на 2 хода, затем сжигает всех оставшихся на них.' },
  { id: 'freeze', icon: '❄', name: 'Заморозка', desc: 'Замораживает случайную фигуру на 1 ход (Супермен может заблокировать пассивкой).' },
  { id: 'gift', icon: '🎁', name: 'Подарок-воскрешение', desc: 'Наступившая фигура воскрешает одного павшего союзника рядом с собой.' },
  { id: 'double_turn', icon: '⚡', name: 'Двойной ход', desc: 'Активная сторона получает 2 полноценных хода подряд.' },
  { id: 'fog', icon: '🌫', name: 'Туман войны', desc: 'На 2 раунда скрывает вражеские фигуры вне радиуса 2 клеток от ваших фигур.' },
  { id: 'chickens', icon: '🐔', name: '2 Курицы', desc: 'На доску выбегают 2 нейтральные курицы — мешают проходу и убираются взятием.' },
  { id: 'swap', icon: '🔀', name: 'Обмен местами', desc: 'Две случайные фигуры (не Короли) мгновенно меняются клетками.' },
  { id: 'black_hole', icon: '🕳', name: 'Чёрная дыра', desc: 'Притягивает соседние фигуры в радиусе 2 на 1 клетку к своему центру.' },
  { id: 'turret_crate', icon: '📦', name: 'Ящик с турелью', desc: 'Наступившая фигура разворачивает союзную авто-турель на соседней клетке.' },
  { id: 'holiday', icon: '🎉', name: 'Праздник', desc: '1 случайная живая фигура активной стороны получает неуязвимость на 1 ход и двойной ход!' },
  { id: 'flood', icon: '🌊', name: 'Потоп', desc: 'Волна сдвигает все фигуры на случайной линии/ряду на 1 клетку (Стив иммунен).' },
  { id: 'cat_mutation', icon: '🐱', name: 'Кошачья мутация', desc: 'Случайная живая фигура на 2 хода получает кошачий щит (переживает 1 удар) и дикий рывок на любую соседнюю клетку!' },
];

export const MODIFIER_TOOLTIPS = {
  factions:
    '9 уникальных фракций: Кроссовер, Наёмники TF2, Madness Combat (+9 спецбойцов), Звёздные войны (Сектор перехвата, Отражение Силы, Контроль темпа), Чёрный Орден (Телекинез-бросок, Проклятие глефы, Ментальный контроль), Мстители (Квантовый мир, Рунический портал, Паутина, Цепная молния), Кибертрон (Лазербик, Ковровая бомбардировка, Логические мины, Дрифт), Планета обезьян (Натиск стаи, Метка орла +35%, Кража щита) и Скибиди Туалеты (Глитч-голограмма, Паразит-подрыв, Кислота, Полосы искр).',
  randomEvents:
    'Каждые 3 или 2 полных раунда на доске срабатывает одно из 15 детерминированных событий: Мина, Парный Телепорт, Вихрь, Пожар, Заморозка, Подарок, Двойной ход, Туман войны, Курицы, Обмен, Чёрная дыра, Ящик с турелью, Праздник, Потоп и Кошачья мутация.',
  twoLives:
    'У каждой фигуры 2 жизни (♥♥): 1-й удар снимает 1 жизнь и отбрасывает атакующего назад, 2-й удар уничтожает фигуру. Работает со всеми фракциями и боями!',
  madnessRules:
    'Убитые фигуры оставляют пятна крови (запрещают отступать 1 ход, кроме Дэвида), а при 3+ потерях подряд Конь/Хэнк получает Ярость (2 хода подряд). Нейтральные Трупы управляются отдельным переключателем «💀 Трупы».',
  corpsesEnabled:
    'Нейтральные Трупы (макс. 2 на доске, живут 3 хода): появляются после взятия не-Королей. Клик по Трупу — зелёная клетка (100% шаг, остаётся на поле) или красная клетка (100% одноразовая атака врага/турели, НЕ бьёт Королей и сразу рассыпается). По умолчанию включено для Madness и Правил Маднесса; можно выключить в любой момент.',
  softlockSkip:
    'Защита от софтлока: когда все ваши фигуры обездвижены (паутина, заморозка, оглушение, раскрутка Heavy) и нет доступных способностей, эта кнопка позволяет безопасно передать ход.',
} as const;
