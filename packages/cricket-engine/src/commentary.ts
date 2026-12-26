import type { BallEventType, DismissalType, ExtraType } from '@krikbuzz/shared';

/**
 * Deterministic, data-derived commentary. The same delivery always produces the
 * same line, so commentary can be reproduced from persisted balls without an
 * LLM and is honestly labelled as template commentary in the UI.
 */
export interface CommentaryInput {
  seq: number;
  eventType: BallEventType;
  batRuns: number;
  extraRuns: number;
  extraType: ExtraType | null;
  isWicket: boolean;
  dismissalType: DismissalType | null;
  dismissalText: string | null;
  batterName: string;
  bowlerName: string;
  isFreeHit: boolean;
}

function surname(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1]! : name;
}

function pick(templates: string[], seq: number): string {
  const index = Math.abs(seq) % templates.length;
  return templates[index] ?? templates[0] ?? '';
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => values[key] ?? '');
}

export function buildCommentaryText(input: CommentaryInput): string {
  const batter = surname(input.batterName);
  const bowler = surname(input.bowlerName);
  const runs = String(input.batRuns > 0 ? input.batRuns : input.extraRuns);
  const vars: Record<string, string> = { batter, bowler, runs };

  let text: string;

  if (input.isWicket) {
    const dismissal = input.dismissalText ?? 'out';
    const templates = [
      'OUT! {batter} {dismissal}. {bowler} gets the breakthrough.',
      'Wicket! {batter} {dismissal} for the bowling side.',
      '{batter} {dismissal}. Big moment in the match.',
    ];
    text = fill(pick(templates, input.seq), { ...vars, dismissal });
  } else if (input.extraType === 'WIDE') {
    text = pick(
      [
        'Wide down the leg side. One extra run.',
        'Sprayed wide outside off. The umpire signals a wide.',
        'Too wide to play. One run to the batting side.',
      ],
      input.seq,
    );
  } else if (input.extraType === 'NO_BALL') {
    if (input.batRuns > 0) {
      const label =
        input.batRuns === 4
          ? 'four'
          : input.batRuns === 6
            ? 'six'
            : `${input.batRuns} run${input.batRuns === 1 ? '' : 's'}`;
      text = `No ball! ${batter} takes advantage and picks up ${label}. Free hit next.`;
    } else {
      text = fill(
        pick(
          [
            'No ball! {bowler} oversteps. Free hit coming up.',
            'Front foot over the line. No ball called, free hit next.',
            'No ball! An extra run and a free hit for {batter}.',
          ],
          input.seq,
        ),
        vars,
      );
    }
  } else if (input.extraType === 'BYE') {
    text = fill(
      pick(['Byes, {runs} run. The ball beats the keeper.', 'Past the keeper for byes, {runs} added.'], input.seq),
      vars,
    );
  } else if (input.extraType === 'LEG_BYE') {
    text = fill(pick(['Leg bye, {runs} run. Off the pad.', 'Tucked off the pads for a leg bye.'], input.seq), vars);
  } else {
    switch (input.eventType) {
      case 'FOUR':
        text = fill(
          pick(
            [
              'FOUR! {batter} finds the gap and races to the fence.',
              'FOUR! Short and wide from {bowler}, {batter} cuts it away.',
              'FOUR! {batter} drills it down the ground.',
              'FOUR! Glanced fine, no chance for the fielder.',
            ],
            input.seq,
          ),
          vars,
        );
        break;
      case 'SIX':
        text = fill(
          pick(
            [
              'SIX! {batter} launches it over long-on!',
              'SIX! Picked up over the leg side by {batter}.',
              'SIX! {batter} clears the ropes with ease.',
              'SIX! Straight down the ground off {bowler}.',
            ],
            input.seq,
          ),
          vars,
        );
        break;
      case 'THREE':
        text = fill(
          pick(
            ['Three runs! {batter} drives into the deep and they run hard.', 'Three runs, well placed by {batter}.'],
            input.seq,
          ),
          vars,
        );
        break;
      case 'TWO':
        text = fill(
          pick(
            [
              'Two runs, {batter} works it into the gap at deep midwicket.',
              'Two runs, driven into the covers by {batter}.',
              'Two runs, {batter} punches it past the ring.',
            ],
            input.seq,
          ),
          vars,
        );
        break;
      case 'SINGLE':
        text = fill(
          pick(
            [
              'Single, {batter} pushes it to cover.',
              'One run, tucked into the leg side by {batter}.',
              'Single, steered to third man.',
              'One run, {batter} drops it softly and takes a quick single.',
            ],
            input.seq,
          ),
          vars,
        );
        break;
      default:
        text = fill(
          pick(
            [
              'Dot ball, {batter} defends {bowler} back down the pitch.',
              'No run, {bowler} beats the outside edge of {batter}.',
              'Dot ball, {batter} pushes it to cover and finds the fielder.',
              'No run, {batter} blocks {bowler} solidly.',
            ],
            input.seq,
          ),
          vars,
        );
        break;
    }
  }

  if (input.isFreeHit && !input.extraType) {
    return `Free hit: ${text}`;
  }
  return text;
}
