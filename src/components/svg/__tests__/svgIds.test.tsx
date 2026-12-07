import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ALL_UNIT_IDS } from '../../../engine/factions';
import { BossId, PieceType } from '../../../engine/types';
import { ALL_AVATAR_FRAME_IDS } from '../../../profile/avatarFrames';
import { PlayerAvatar } from '../../PlayerAvatar';
import { VfxOverlay } from '../../VfxOverlay';
import { BossSprite, BoulderIcon, GasterBlasterIcon, OptimusTitanSprite, RealityDebrisIcon } from '../BossIcons';
import { BloodDropIcon, CharacterIcon, ObsidianBlockIcon, ServantIcon } from '../CharacterIcons';
import { ClassicStauntonIcon } from '../ClassicStauntonIcons';
import { IneffableLogo } from '../IneffableLogo';
import { HolidayGarland, PieceSnowCapOverlay, SantaHatOverlay } from '../WinterOverlays';

function collectSvgIdsAndRefs(markup: string): {
  ids: string[];
  duplicates: string[];
  refs: string[];
  unresolvedRefs: string[];
} {
  const ids: string[] = [];
  const idRegex = /\sid="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = idRegex.exec(markup)) !== null) {
    ids.push(m[1]);
  }

  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }

  const refs: string[] = [];
  const refRegex = /url\(#([^)]+)\)/g;
  while ((m = refRegex.exec(markup)) !== null) {
    refs.push(m[1]);
  }

  const unresolvedRefs = refs.filter((ref) => !seen.has(ref));
  return { ids, duplicates, refs, unresolvedRefs };
}

describe('SVG <defs> ID Uniqueness (prevents display:none url(#...) collisions)', () => {
  it('generates globally unique <defs> IDs across multiple BossSprite instances (MobileBossStrip + Board + Sidebar)', () => {
    const bosses: BossId[] = [
      'eye_of_cthulhu',
      'wall_of_flesh',
      'sans',
      'sidious',
      'thanos',
      'megatron',
      'king_kong',
      'godzilla',
      'titan_cameraman',
    ];
    const markup = renderToStaticMarkup(
      <div>
        {bosses.map((bossId) => (
          <React.Fragment key={bossId}>
            {/* Simulates MobileBossStrip (hidden on desktop) + Board + Sidebar */}
            <BossSprite bossId={bossId} phase={1} compact />
            <BossSprite bossId={bossId} phase={1} />
            <BossSprite bossId={bossId} phase={2} compact />
            <BossSprite bossId={bossId} phase={2} />
          </React.Fragment>
        ))}
        <GasterBlasterIcon />
        <GasterBlasterIcon rotationDeg={-90} />
        <RealityDebrisIcon />
        <RealityDebrisIcon />
        <BoulderIcon />
        <BoulderIcon />
        <OptimusTitanSprite />
        <OptimusTitanSprite matrixCharged />
      </div>
    );

    const { ids, duplicates, refs, unresolvedRefs } = collectSvgIdsAndRefs(markup);
    expect(ids.length).toBeGreaterThanOrEqual(14);
    expect(refs.length).toBeGreaterThanOrEqual(14);
    expect(duplicates).toEqual([]);
    expect(unresolvedRefs).toEqual([]);

    // Ensure no legacy static colliding IDs remain
    expect(ids).not.toContain('eye-sclera');
    expect(ids).not.toContain('eye-glow');
    expect(ids).not.toContain('wof-body');
    expect(ids).not.toContain('sans-aura');
  });

  it('generates unique <defs> IDs across duplicate CharacterIcon instances of the same piece & team', () => {
    const types: PieceType[] = ['queen', 'king', 'knight', 'rook', 'bishop', 'pawn'];
    const markup = renderToStaticMarkup(
      <div>
        {types.map((type) => (
          <React.Fragment key={type}>
            {/* Multiple identical pieces on board + MobileBottomSlot + Sidebar */}
            <CharacterIcon type={type} team="white" />
            <CharacterIcon type={type} team="white" showRaidCrown={type === 'king'} />
            <CharacterIcon type={type} team="black" />
            <CharacterIcon type={type} team="black" />
          </React.Fragment>
        ))}
        <ObsidianBlockIcon />
        <ServantIcon />
      </div>
    );

    const { ids, duplicates, refs, unresolvedRefs } = collectSvgIdsAndRefs(markup);
    expect(ids.length).toBeGreaterThanOrEqual(types.length * 4 * 2);
    expect(refs.length).toBeGreaterThanOrEqual(types.length * 4 * 2);
    expect(duplicates).toEqual([]);
    expect(unresolvedRefs).toEqual([]);
  });

  it('generates unique filter IDs in VfxOverlay across simultaneous instances', () => {
    const markup = renderToStaticMarkup(
      <div>
        <VfxOverlay
          beams={[{ id: 'b1', kind: 'laser', from: { row: 7, col: 3 }, to: { row: 4, col: 3 } }]}
          bursts={[{ id: 'u1', kind: 'phase2', pos: { row: 1, col: 3 } }]}
          afterimages={[{ id: 'a1', from: { row: 6, col: 2 }, to: { row: 4, col: 2 } }]}
        />
        <VfxOverlay
          beams={[{ id: 'b2', kind: 'gaster', from: { row: 0, col: 2 }, to: { row: 7, col: 2 } }]}
          bursts={[{ id: 'u2', kind: 'silent_slash', pos: { row: 2, col: 4 } }]}
          afterimages={[]}
        />
      </div>
    );

    const { ids, duplicates, refs, unresolvedRefs } = collectSvgIdsAndRefs(markup);
    expect(ids).toHaveLength(2);
    expect(refs.length).toBeGreaterThanOrEqual(5);
    expect(duplicates).toEqual([]);
    expect(unresolvedRefs).toEqual([]);
    expect(ids).not.toContain('vfx-glow');
  });

  it('generates unique <defs> IDs across ALL Crossover, TF2 and Madness Combat unit SVGs (both teams & Tricky phases)', () => {
    const markup = renderToStaticMarkup(
      <div>
        {ALL_UNIT_IDS.map((unitId) => (
          <React.Fragment key={unitId}>
            <CharacterIcon type="pawn" unitId={unitId} team="white" trickyPhase="clown" />
            <CharacterIcon type="pawn" unitId={unitId} team="black" trickyPhase="demon" />
          </React.Fragment>
        ))}
      </div>
    );

    const { ids, duplicates, refs, unresolvedRefs } = collectSvgIdsAndRefs(markup);
    expect(ids.length).toBeGreaterThanOrEqual(ALL_UNIT_IDS.length * 2 * 2);
    expect(refs.length).toBeGreaterThanOrEqual(ALL_UNIT_IDS.length * 2 * 2);
    expect(duplicates).toEqual([]);
    expect(unresolvedRefs).toEqual([]);
  });

  it('generates unique <defs> IDs across multiple simultaneous BloodDropIcon instances on the board', () => {
    const markup = renderToStaticMarkup(
      <div>
        <BloodDropIcon />
        <BloodDropIcon />
        <BloodDropIcon />
        <BloodDropIcon />
      </div>
    );

    const { ids, duplicates, refs, unresolvedRefs } = collectSvgIdsAndRefs(markup);
    expect(ids.length).toBe(8);
    expect(refs.length).toBe(8);
    expect(duplicates).toEqual([]);
    expect(unresolvedRefs).toEqual([]);
  });

  it('generates unique <defs> IDs across Winter & New Year SVG overlays (PieceSnowCapOverlay, SantaHatOverlay, HolidayGarland, VfxOverlay winterMode)', () => {
    const markup = renderToStaticMarkup(
      <div>
        <PieceSnowCapOverlay />
        <PieceSnowCapOverlay />
        <PieceSnowCapOverlay rimOnly />
        <SantaHatOverlay variant="king" />
        <SantaHatOverlay variant="sans" />
        <SantaHatOverlay variant="eye_of_cthulhu" />
        <SantaHatOverlay variant="wall_of_flesh" />
        <SantaHatOverlay variant="sidious" />
        <SantaHatOverlay variant="thanos" />
        <SantaHatOverlay variant="megatron" />
        <SantaHatOverlay variant="king_kong" />
        <SantaHatOverlay variant="godzilla" />
        <SantaHatOverlay variant="titan_cameraman" />
        <HolidayGarland testId="g1" />
        <HolidayGarland testId="g2" />
        <VfxOverlay
          winterMode
          holidayMode
          beams={[]}
          bursts={[
            { id: 'wc1', kind: 'winter_capture', pos: { row: 3, col: 3 } },
            { id: 'wf1', kind: 'fog_shroud', pos: { row: 4, col: 4 } },
            { id: 'wh1', kind: 'confetti', pos: { row: 2, col: 2 } },
          ]}
          afterimages={[]}
        />
      </div>
    );

    const { ids, duplicates, refs, unresolvedRefs } = collectSvgIdsAndRefs(markup);
    expect(ids.length).toBeGreaterThanOrEqual(17);
    expect(refs.length).toBeGreaterThanOrEqual(14);
    expect(duplicates).toEqual([]);
    expect(unresolvedRefs).toEqual([]);
    expect(markup).toContain('patternUnits="userSpaceOnUse"');
    expect(markup).not.toContain('preserveAspectRatio="none"');
  });

  it('generates unique <defs> IDs across PlayerAvatar instances with all 9 frames (unit, boss & photo)', () => {
    const samplePhoto = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const markup = renderToStaticMarkup(
      <div>
        {ALL_AVATAR_FRAME_IDS.map((frameId, idx) => (
          <React.Fragment key={frameId}>
            <PlayerAvatar
              avatar={idx % 3 === 0 ? { kind: 'unit', unitId: 'david' } : idx % 3 === 1 ? { kind: 'boss', bossId: 'sans' } : { kind: 'photo', dataUrl: samplePhoto }}
              frameId={frameId}
              showChampionCrown
              size="md"
              nickname="Player"
            />
            <PlayerAvatar
              avatar={{ kind: 'unit', unitId: 'ape_caesar' }}
              frameId={frameId}
              showChampionCrown
              size="lg"
              nickname="Player 2"
            />
          </React.Fragment>
        ))}
      </div>
    );

    const { ids, duplicates, refs, unresolvedRefs } = collectSvgIdsAndRefs(markup);
    expect(ids.length).toBeGreaterThanOrEqual(10);
    expect(refs.length).toBeGreaterThanOrEqual(10);
    expect(duplicates).toEqual([]);
    expect(unresolvedRefs).toEqual([]);
  });

  it('generates unique <defs> IDs across multiple IneffableLogo and ClassicStauntonIcon instances', () => {
    const kinds = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'] as const;
    const markup = renderToStaticMarkup(
      <div>
        <IneffableLogo variant="footer" />
        <IneffableLogo variant="header" />
        <IneffableLogo variant="compact" />
        {kinds.map((kind) => (
          <React.Fragment key={kind}>
            <ClassicStauntonIcon kind={kind} color="white" />
            <ClassicStauntonIcon kind={kind} color="black" />
          </React.Fragment>
        ))}
      </div>
    );

    const { ids, duplicates, refs, unresolvedRefs } = collectSvgIdsAndRefs(markup);
    expect(ids.length).toBeGreaterThanOrEqual(18);
    expect(refs.length).toBeGreaterThanOrEqual(18);
    expect(duplicates).toEqual([]);
    expect(unresolvedRefs).toEqual([]);
  });
});
