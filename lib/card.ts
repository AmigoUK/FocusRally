/**
 * "Your week in focus" — a shareable summary card rendered entirely on-device
 * onto a Canvas. No network, no telemetry: the user is the distribution channel.
 * The data shaping lives in cardModel() (pure, unit-tested); drawing is a thin
 * projection of that model.
 */

import type { DayStats, SessionRecord, StreakState } from './types';
import { totalAll, weekStats } from './stats';
import { effectiveCurrent } from './streak';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1080;

/** Streak lengths that earn a milestone flourish on the card. */
const MILESTONES = [100, 30, 7] as const;

export interface CardModel {
  todayKey: string;
  week: DayStats[];
  weekTotal: number;
  streak: number;
  best: number;
  totalAll: number;
  /** tallest bar in the week, floored at 1 so empty weeks still lay out */
  maxCount: number;
  milestone: (typeof MILESTONES)[number] | null;
}

export function cardModel(
  history: SessionRecord[],
  streak: StreakState,
  todayKey: string,
): CardModel {
  const week = weekStats(history, todayKey);
  const current = effectiveCurrent(streak, todayKey);
  return {
    todayKey,
    week,
    weekTotal: week.reduce((sum, d) => sum + d.count, 0),
    streak: current,
    best: streak.best,
    totalAll: totalAll(history),
    maxCount: Math.max(1, ...week.map((d) => d.count)),
    milestone: MILESTONES.find((m) => current >= m) ?? null,
  };
}

/** Localised copy for the card; the popup passes translated strings in. */
export interface CardStrings {
  appName: string;
  title: string;
  sessions: string;
  streakLabel: string;
  totalLabel: string;
  milestone: string;
  /** short weekday labels aligned with model.week (oldest → newest) */
  dayLabels: string[];
}

/* Colours mirror assets/ui.css so the card looks like the product. */
const BG = '#0f172a';
const PANEL = '#1e293b';
const TEXT = '#e2e8f0';
const MUTED = '#94a3b8';
const FOCUS = '#f97316';
const OK = '#22c55e';

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Draw the card at CARD_WIDTH×CARD_HEIGHT onto a 2D context. */
export function renderCard(
  ctx: CanvasRenderingContext2D,
  model: CardModel,
  strings: CardStrings,
): void {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  const PAD = 72;

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  // Header: app name + date.
  ctx.fillStyle = FOCUS;
  ctx.font = `700 40px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText(`⏱ ${strings.appName}`, PAD, PAD);
  ctx.fillStyle = MUTED;
  ctx.font = `400 32px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(model.todayKey, W - PAD, PAD + 6);
  ctx.textAlign = 'left';

  // Title.
  ctx.fillStyle = TEXT;
  ctx.font = `700 64px ${FONT}`;
  ctx.fillText(strings.title, PAD, PAD + 96);

  // Hero number: sessions this week.
  ctx.fillStyle = FOCUS;
  ctx.font = `700 200px ${FONT}`;
  ctx.fillText(String(model.weekTotal), PAD, PAD + 196);
  ctx.fillStyle = MUTED;
  ctx.font = `400 40px ${FONT}`;
  ctx.fillText(strings.sessions, PAD + 12, PAD + 416);

  // Week chart.
  const chartTop = 600;
  const chartBottom = 840;
  const chartH = chartBottom - chartTop;
  const slot = (W - 2 * PAD) / 7;
  const barW = slot * 0.55;
  model.week.forEach((d, i) => {
    const x = PAD + i * slot + (slot - barW) / 2;
    const h = d.count === 0 ? 8 : Math.max(24, (d.count / model.maxCount) * chartH);
    const isToday = d.day === model.todayKey;
    ctx.fillStyle = d.count === 0 ? PANEL : isToday ? FOCUS : OK;
    roundedRect(ctx, x, chartBottom - h, barW, h, 12);
    ctx.fill();
    ctx.fillStyle = MUTED;
    ctx.font = `400 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(strings.dayLabels[i] ?? '', x + barW / 2, chartBottom + 18);
    ctx.textAlign = 'left';
  });

  // Stat row: streak + total (and a milestone flourish when earned).
  const statsY = 936;
  ctx.fillStyle = TEXT;
  ctx.font = `700 56px ${FONT}`;
  ctx.fillText(`🔥 ${model.streak}`, PAD, statsY);
  ctx.fillText(`Σ ${model.totalAll}`, W / 2, statsY);
  ctx.fillStyle = MUTED;
  ctx.font = `400 30px ${FONT}`;
  ctx.fillText(strings.streakLabel, PAD, statsY + 70);
  ctx.fillText(strings.totalLabel, W / 2, statsY + 70);

  if (model.milestone != null) {
    ctx.fillStyle = OK;
    ctx.font = `700 34px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`★ ${strings.milestone}`, W - PAD, statsY);
    ctx.textAlign = 'left';
  }
}
