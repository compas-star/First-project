import { heeding, hitK, openK, type Shout, type ShoutId } from './corner';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { FighterParams } from './config';
import { MOVES, MOVE_BY_ID, FOLLOW, type Move, type Striker, type Zone } from './moves';
import { makeFeet, resetFeet, updateFeet, legOverride, anchorFeet, measureBalance, type Foot } from './feet';
import { DISCIPLINE_BY_ID, styleStriking, styleGrappling, type Discipline, type Stance } from './disciplines';
import { punchOverride, aimPointOf } from './strikes';
import { makeMemory, note, predict, blowKind, type Memory, type PlanId } from './brain';
import { schoolGenome, type Genome } from './genome';
import { MAP_BY_ID, ALLEY_HALF, room, type MapDef } from './maps';
import { readOpponent, fitOf } from './tactics';
import { POWER_BY_ID, type PowerId } from './powers';
import { react, think } from './ai';
import { clonePose, STANCE, PELVIS_Y, type Pose } from './rig';
import { targetPose } from './pose';
import {
  createRagdoll, drive, partPoint, solveArmIK, segSegDist, collisionGroups, q, v,
  GROUP_ENV, STRIKERS, type Part, type PartName, type Ragdoll,
} from './physics';

// The fight simulation. Time model:
//  - The world runs on world seconds (gravity, falling bodies, crates).
//  - Each fighter's own actions run on local seconds = world seconds × bodySpeed,
//    and its muscles are stiffer by the same factor, so a body ×10 swings ten
//    times faster for real: its fists carry ten times the speed.
//  - Perception: a fighter notices an enemy's action 0.17 / mindSpeed world
//    seconds after it starts and plans every ~0.2 / mindSpeed world seconds.
//
// Bodies are Rapier rigid bodies. A hit is a real contact between the striking
// fist or foot and a body part; damage comes from the impact speed and the part hit.

export const G = 9.81;

/**
 * How a fight is run. A quick fight goes to a finish; a bout has five-minute
 * rounds, judges, and fighters built to last: harder chins, slower damage,
 * limbs that do not break from a few blocked kicks.
 */
export interface Rules {
  /** Round length in world seconds; 0 = no rounds. */
  roundLen: number;
  rounds: number;
  /** Fight-clock seconds per second of fight time (career: 3 min rounds in 1 min). */
  clock?: number;
  /** How much more punishment a fighter takes than in a quick fight. */
  tough: number;
  /** Stand-up only: no shots for the legs, no following a man to the floor. */
  standing?: boolean;
  /** Pull of the earth on whoever has lost his feet and on crates (1 = as usual): act 5's weak places.
   * A man standing is not touched, or his balance would go. */
  gravity?: number;
  /** How many times each man is pulled back when he flies over the edge (act 5: those who remember him). */
  held?: [number, number];
}

/** A checked kick: share of the blow that comes back into the kicker's own leg. */
const CHECK_BACK = 0.2;

/** Low kicks do this much more to the leg than a stray blow. */
const LOW_K = 2.4;

/** A fight without rounds stops after this many seconds of fight time: twice a career round. */
export const NO_ROUND_LIMIT = 120;
export const QUICK: Rules = { roundLen: 0, rounds: 0, tough: 1 };
export const bout = (rounds: number): Rules => ({ roundLen: 300, rounds, tough: 3 });
export const ARENA_R = 12;
export const FLOOR_R = 13.5;

export type DodgePose = 'dodgeL' | 'dodgeR' | 'dodgeBack' | 'slipL' | 'slipR' | 'duck' | 'weaveL' | 'weaveR' | 'pull';

export type ActionKind = 'attack' | 'dodge' | 'block' | 'stagger' | 'getup' | 'victory' | 'parry' | 'dash' | 'slam' | 'catch' | 'sweep' | 'shoot' | 'sprawl' | 'check';

export type Limb = 'lArm' | 'rArm' | 'lLeg' | 'rLeg';

const LIMB_OF_PART: Partial<Record<string, Limb>> = {
  lUpper: 'lArm', lFore: 'lArm', rUpper: 'rArm', rFore: 'rArm',
  lThigh: 'lLeg', lShin: 'lLeg', rThigh: 'rLeg', rShin: 'rLeg',
};
const LIMB_OF_STRIKER: Record<Striker, Limb> = {
  lHand: 'lArm', rHand: 'rArm', lElbow: 'lArm', rElbow: 'rArm',
  lFoot: 'lLeg', rFoot: 'rLeg', lKnee: 'lLeg', rKnee: 'rLeg',
};
/** Which foot a strike takes off the floor. */
/** How much of the body is behind each striker: a leg is far heavier than a fist. */
const LIMB_MASS: Partial<Record<Striker, number>> = { rFoot: 2.1, lFoot: 1.7, rKnee: 1.7, lKnee: 1.5, rElbow: 1.15, lElbow: 1.1 };

const KICK_DRIVE = 2.2;
const side0 = (name: string): 'l' | 'r' => (name.startsWith('l') ? 'l' : 'r');
/** The punching arm is driven harder too: it must not sag below its line. */
const PUNCH_DRIVE = 1.8;
/** Strikes of an ordinary human (body speed 1) take this much longer than the move data. */
const STRIKE_TEMPO = 1.9;
/** Points along the shin, shin frame for a 1.8 m fighter; the last is the foot itself. */
const SHIN_POINTS = [new THREE.Vector3(0, -0.2, 0.04), new THREE.Vector3(0, -0.33, 0.06), STRIKERS.rFoot.at];
const tmpQ2v = new THREE.Vector3();
const armA = new THREE.Vector3();
const armB = new THREE.Vector3();
const armC = new THREE.Vector3();

const FOOT_OF_STRIKER: Partial<Record<Striker, 0 | 1>> = { lFoot: 0, lKnee: 0, rFoot: 1, rKnee: 1 };
export const LIMB_NAME: Record<Limb, string> = { lArm: 'левая рука', rArm: 'правая рука', lLeg: 'левая нога', rLeg: 'правая нога' };

export interface Action {
  kind: ActionKind;
  id: number;
  /** Elapsed local time. */
  t: number;
  /** Length in local time. */
  dur: number;
  startW: number;
  /** World time when an attack's strike window opens. */
  impactW: number;
  move?: Move;
  hitDone: boolean;
  dir: THREE.Vector3;
  pose?: DodgePose;
  /** Where an aimed strike was committed to, once thrown. */
  lockAim?: THREE.Vector3;
  /** Head movement of a dodge, in his own frame (x left, y up, z forward), metres. */
  dodgeOff?: THREE.Vector3;
  /** Local seconds to get the head there, after waiting delayT for the blow to commit. */
  reachT?: number;
  delayT?: number;
  /** A dodge toward where the blow comes from: if it lands, it lands far harder. */
  into?: boolean;
  /** A lean back with the whole body, and the local time to fire back from it (while he is still missing). */
  lean?: boolean;
  counterAt?: number;
  /** An attack thrown straight after another one (in a combination). */
  chained?: boolean;
  /** A check: which leg is lifted to meet the kick (0 left, 1 right). */
  leg?: 0 | 1;
  /** Facing when the action started; spinning techniques turn from here. */
  baseFacing: number;
  /** How far an attack steps in during its wind-up, meters. */
  lunge: number;
  /** Sloppiness of an untrained fighter: random joint offsets for this swing. */
  noise: Partial<Pose> | null;
  /** Aimed at the head or the body. */
  zone: 'head' | 'body' | 'leg';
  /** Miss distance of this particular blow (meters for a 1.8 m fighter). */
  jitter: THREE.Vector3;
  /** Fist position at the start of an aimed punch, in the body frame. */
  handStart: THREE.Vector3 | null;
  /** A feint: shows the start of the strike and pulls out. */
  feint: boolean;
  /** 0..1 how badly a missed blow carried the body past the target. */
  overcommit: number;
  missChecked: boolean;
  /** An answer to his attack: the exchange ends with it, nobody answers an answer. */
  reply: boolean;
  jumped?: boolean;
  /** Connected: the fist or foot snaps back quicker than from a miss. */
  landed?: boolean;
  /** Hit while throwing it: the blow goes on with what it has, weaker. */
  shaken?: boolean;
}

/**
 * A fighter's own manner of moving, fixed for a given build. Two fighters with
 * the same numbers still look different.
 */
export interface FightStyle {
  /** How much the hips and shoulders turn into a blow. */
  twist: number;
  /** Constant small head and torso movement. */
  headMove: number;
  /** Bouncing on the feet. */
  bounce: number;
  /** Share of punches aimed at the body. */
  bodyLove: number;
  /** Faster or slower hands. */
  handSpeed: number;
  /** Typical combination length. */
  comboLen: number;
  /** Phases of the idle motion. */
  phase: [number, number, number];
  /** How well he takes a blow to the head ("chin"), 1 = average. */
  chin: number;
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeStyle(p: FighterParams, team: number): FightStyle {
  const r = rng32(hashStr(`${p.name}|${team}|${p.height.toFixed(2)}|${p.weight.toFixed(0)}`));
  const tech = p.skill;
  return {
    twist: 0.7 + 0.6 * r(),
    headMove: (0.35 + 0.65 * r()) * (0.25 + 0.75 * tech),
    bounce: (0.3 + 0.7 * r()) * tech,
    bodyLove: 0.15 + 0.35 * r(),
    handSpeed: 0.98 + 0.04 * r(),
    comboLen: 1 + Math.round(r() * 2 + tech + p.aggression),
    phase: [r() * 6.28, r() * 6.28, r() * 6.28],
    chin: 0.8 + 0.45 * r(),
  };
}

/** 'ground': rolling on the floor with the other man (see Grapple). */
export type FighterState = 'ok' | 'down' | 'ko' | 'ground';

export type GroundPos = 'guard' | 'side' | 'mount';

/**
 * Two men on the floor. The top one kneels in the bottom one's guard, lies
 * across him (side control) or sits on him (mount); the bottom one holds him
 * with his legs, frames and covers. Both decide on their own clock: strike
 * from the top, pass, mount, choke or lock an arm; from the bottom cover,
 * get back to guard, sweep, stand up, or catch a triangle or an armbar.
 */
/** Settings of the strike lab. */
export interface Lab {
  /** Distance the striker keeps, center to center, meters for a 1.8 m man. */
  dist: number;
  /** What the dummy does: stands, blocks, or slips and blocks like a fighter. */
  dummy: 'still' | 'block' | 'dodge';
  /** Dummy's stance: lower, leaning forward, head to the side (pose units). */
  crouch: number;
  lean: number;
  side: number;
  /** Dummy turned from facing the striker, radians. */
  turn: number;
  /** Tools only: blows really hurt the dummy (the lab itself never does). */
  hurts?: boolean;
}

export type Gesture = 'paw' | 'flinch' | 'shake' | 'hold' | 'nod' | 'beckon' | 'wipe';

export interface Grapple {
  top: Fighter;
  bottom: Fighter;
  pos: GroundPos;
  since: number;
  /** World time with nothing happening, for the referee. */
  quietSince: number;
  nextTop: number;
  nextBottom: number;
  /** A strike from the top on its way: which hand and when it lands. */
  strike: { hand: 'l' | 'r'; start: number; land: number; done: boolean } | null;
  /** A choke or lock being cranked on: 0..1. */
  sub: { by: Fighter; kind: 'choke' | 'armbar' | 'triangle'; p: number; nextEscape: number } | null;
  covering: boolean;
  /** Where the bottom man lies (pelvis) and which way his feet point. */
  at: THREE.Vector3;
  dir: THREE.Vector3;
  /** World time the bodies began settling into the current roles. */
  settleW: number;
}

/**
 * How a fighter goes down, chosen by the blow: rigid "timber" fall of a clean
 * knockout, folding over a body shot, a leg giving way, or toppling back.
 */
export type FallKind = 'timber' | 'fold' | 'buckle' | 'back' | 'limp';

export function rng32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let actionSeq = 1;

export class Fighter {
  readonly scale: number;
  readonly girth: number;
  readonly mass: number;
  readonly radius: number;
  readonly maxHp = 100;
  readonly maxPoise: number;
  rag!: Ragdoll;

  /** Pelvis position projected on the floor. */
  pos = new THREE.Vector3();
  /** Desired walking velocity in local m/s; physics tries to reach it. */
  self = new THREE.Vector3();
  /** Direction the fighter wants to face (yaw). */
  facing = 0;
  hp = 100;
  poise: number;
  state: FighterState = 'ok';
  action: Action | null = null;
  downLeft = 0;
  nextThinkW = 0;
  handledThreat = 0;
  moveDir = new THREE.Vector3();
  moveSpeed = 0;
  /** Footwork intent: distance to hold, and how to circle. */
  wantDist = 1;
  circleDir = 1;
  circleSpeed = 0.3;
  /** How he moves his feet right now (see chooseFootwork in ai.ts). */
  moveMode: 'circle' | 'rhythm' | 'stalk' | 'still' | 'pivot' = 'circle';
  /** Multiplier on the in-and-out bounce. */
  bounceK = 1;
  /** A quick shoulder or level feint, started at this local time (clock). */
  twitch: 'shoulder' | 'level' | null = null;
  twitchW = -9;
  nextCircleW = 0;
  /** Go round behind the enemy instead of holding distance. */
  flank = false;
  /** Strikes left in the current combination. */
  comboLeft = 0;
  /** Own time, local seconds, drives the idle motion. */
  clock = 0;
  style: FightStyle;
  feet: [Foot, Foot] = makeFeet();
  /** Legs are placed by foot IK (standing), not by the pose. */
  legsIK = false;
  /** Where the body is heading to come to rest (capture point) and how far it is off the feet. */
  capture = new THREE.Vector3();
  balanceErr = 0;
  /** 0..1 how well balanced; low means the body can tip over. */
  stability = 1;
  /** Legs buckle (after a heavy blow) until this world time. */
  wobbleUntilW = 0;
  /** Rising from the floor: tilt of the body when the getup began and pelvis height. */
  getupTilt = new THREE.Quaternion();
  /**
   * 0..1 how tense the muscles are: loose at a distance (the arms and head carry
   * their own weight and swing a little), tight when he is close, threatened or busy.
   */
  tension = 0.6;
  /** Out of breath: backs off and covers up until the wind comes back (hysteresis in think). */
  winded = false;
  /** Where the hips point; they follow the shoulders a moment behind on a turn. */
  hipYaw = 0;
  /** Weight between the feet, -1 back .. 1 front, drifting irregularly. */
  rock = 0;
  /** How fast the weight is moving between the feet, for the footwork. */
  rockV = 0;
  /** 0..1 how much he is bouncing right now: the rhythm comes and goes. */
  rhythm = 1;
  /**
   * A small piece of body language laid over the stance: pawing with the lead hand,
   * flinching at a feint, shaking off a blow, holding the ribs, a nod, waving him in,
   * wiping the face. Purely how he looks; any action takes over the pose.
   */
  gesture: Gesture | null = null;
  gestureW = 0;
  gestureDur = 0;
  nextPawW = 0;
  /** Guard habits from what he has been hit with: elbows down for the body, gloves up for the head. */
  guardLow = 0;
  guardHigh = 0;
  /** A combination of the player's being thrown: its blows and the next one's index. */
  script: { steps: { move: string; zone: Zone }[]; i: number } | null = null;
  /** The lab dummy's stance changes. */
  labPose: Lab | null = null;
  /** Pelvis orientation when the floor roles were (re)set, to turn smoothly into them. */
  groundFrom = new THREE.Quaternion();
  fall: FallKind = 'back';
  /** Own time since the fall began. */
  fallT = 0;
  /** What this fighter has learned about the opponent, and the current game plan. */
  mem: Memory = makeMemory();
  /** His last attack (move id, world time), for the other man's reading of his habits. */
  lastAtkId = '';
  lastAtkW = -9;
  /** A blow he expects from the other man (read from his habits) until a world time. */
  expect: { id: string; untilW: number; p: number } | null = null;
  /** He read the blow coming and got out of it: the answer is ready until this world time. */
  readW = 0;
  plan: PlanId = 'outbox';
  nextPlanW = 0;
  /** The corner's plan for this round, if it has one. */
  ordered: PlanId | null = null;
  /** The player's last shout he took (corner.ts), and when he can be told something else. */
  shout: Shout | null = null;
  shoutNextW = 0;
  /** The shout he is following at this moment (set by think). */
  told: ShoutId | null = null;
  /** After a feint: the opponent may be caught reacting until this world time. */
  baitUntilW = 0;
  /** Which leg gave way in a buckle. */
  fallSide: 'l' | 'r' = 'l';
  /** +1 lying on the back (chest up), -1 face down. */
  faceUp = 0;
  getupFromY = 0;
  /** Metres he hangs above the floor in a scene (seen only, the body stands as always). */
  lift = 0;
  /** Pulls back from over the edge used up (Rules.held). */
  heldN = 0;
  /** Gravity on his body now (Rules.gravity while he is off his feet). */
  pull = 1;
  walkPhase = 0;
  groundSpeed = 0;
  combo: Move | null = null;
  enemy!: Fighter;
  balance = 1;
  tone = 1;
  pose: Pose = clonePose(STANCE);
  topple = 0;
  prevVy = 0;
  strikePrev = new THREE.Vector3();
  /** Previous positions of each striking point (a kick strikes with the whole shin). */
  strikePrevs: THREE.Vector3[] = [];
  strikeValid = false;
  koReason = '';
  /** Damage taken by each limb; past the limit the bone breaks. */
  limbDmg: Record<Limb, number> = { lArm: 0, rArm: 0, lLeg: 0, rLeg: 0 };
  broken: Record<Limb, boolean> = { lArm: false, rArm: false, lLeg: false, rLeg: false };
  /**
   * Condition instead of hit points.
   * daze: how shaken his consciousness is right now, 0 clear .. 1 about to go;
   *   head blows raise it, it clears with time and breath.
   * trauma: head damage that stays for the whole fight and weakens the chin.
   * bodyHurt: body damage, caps his wind and clears slowly.
   */
  daze = 0;
  trauma = 0;
  bodyHurt = 0;
  /** Long-fight tiredness: builds over the rounds, lowers the wind he can get back. */
  wear = 0;
  /** Toughness from the rules (bouts are built to last). */
  tough = 1;
  knockdowns = 0;
  /** Unconscious (knocked out or the fight stopped). */
  out = false;
  /** Seconds spent outside the ring ropes on the apron. */
  apronT = 0;
  /** A blow heavy enough to drop him without putting him out. */
  flash = false;
  /** A liver shot lands now and folds him a moment later, at this world time. */
  liverW = 0;
  /** World times of clean blows he took while badly shaken (for a stoppage). */
  cleanTaken: number[] = [];
  lastAttackW = -9;
  /** Concussed: perception drops by half until this world time. */
  dazed = false;
  /** After a clean attack a technical fighter steps back out until this world time. */
  exitUntilW = 0;
  /** His kicks checked so far this fight: he grows wary of kicking. */
  checkedN = 0;
  /** Still backing out of reach after his blows (ai.ts). */
  exiting = false;
  /** World time he takes the initiative next (0 = not decided yet). */
  initiativeW = 0;
  /** After defending a blow he may answer until this world time. */
  answerUntilW = 0;
  /** Id of the enemy action he already punished. */
  punishedId = -1;
  /** The hand that last took a blocked blow, busy until this world time. */
  blockedSide: 'l' | 'r' = 'l';
  blockedW = 0;
  /** Side whose hand is out or still coming back from a punch, open until this world time. */
  openSide: 'l' | 'r' = 'l';
  openUntilW = 0;
  /** The floor fight he is in, if any (read by the poses). */
  grapple: Grapple | null = null;
  /** World time of his last dodge (a counter right after it is a highlight). */
  lastDodgeW = -9;
  /** Last few strikes thrown, newest last. */
  recentMoves: string[] = [];
  /** A strike cut off in its wind-up: that limb hangs loose and swings on until this world time. */
  looseLimb: Striker | null = null;
  looseUntilW = 0;
  /** Reel for this long once the blow he is throwing ends. */
  staggerAfter = 0;
  /** World time each active power is ready again. */
  readyAt: Partial<Record<PowerId, number>> = {};

  /** Latest decision, shown above the head. */
  thought = '';
  thoughtSeq = 0;
  thinkSeq = 0;
  hits = 0;
  /** A power dash carries him: balance is not judged until this world time. */
  dashGraceW = 0;
  /** 0..1 wind. Strikes, misses, dodges and body shots spend it; it comes back at rest. */
  stamina = 1;
  /** A blow snaps the head or trunk loose for a moment (world time until). */
  snapHeadW = 0;
  /** A kicked leg giving way: until when (his own clock), which side, how badly 0..1. */
  buckleW = 0;
  buckleSide: 'l' | 'r' = 'l';
  buckleK = 0;
  /**
   * Thrown back by a blow that landed (his own clock): head and trunk go with the blow,
   * x/z = its direction in his frame (x to his left, z forward), k = how hard 0..1.
   */
  recoilW = 0;
  recoilLen = 0.3;
  recoilK = 0;
  recoilX = 0;
  recoilZ = 0;
  recoilY = 0;
  recoilZone: 'head' | 'body' = 'head';
  snapChestW = 0;
  /** His kicking leg is held by the enemy until this world time. */
  caughtUntilW = 0;

  constructor(
    readonly p: FighterParams,
    readonly team: 0 | 1,
  ) {
    this.scale = p.height / 1.8;
    this.mass = p.weight;
    this.girth = THREE.MathUtils.clamp(Math.sqrt(p.weight / (78 * this.scale ** 3)), 0.6, 2.2);
    this.radius = 0.22 * this.scale * this.girth;
    this.maxPoise = 28 * Math.sqrt(p.weight / 78);
    this.poise = this.maxPoise;
    this.style = makeStyle(p, team);
  }

  /** Learned habits (see genome.ts). */
  get g(): Genome {
    const p = this.p;
    if (this.genomeFor !== p.discipline) {
      this.genomeFor = p.discipline;
      this.genomeCache = p.genome ?? p.skills?.[p.discipline]?.genome ?? schoolGenome(p.discipline);
    }
    return this.genomeCache;
  }
  private genomeCache: Genome = {};
  private genomeFor = '';

  gene(key: string): number {
    return this.g[key] ?? 0;
  }

  /** 0 fresh .. 1 spent: slower strikes and reactions, weaker blows, guard drops. */
  get fatigue(): number {
    return THREE.MathUtils.clamp(1 - this.stamina / 0.85, 0, 1) ** 1.3;
  }

  get body(): number {
    return this.p.bodySpeed;
  }

  get mind(): number {
    return (this.p.linkMind ? this.p.bodySpeed : this.p.mindSpeed) * (this.dazed ? 0.5 : 1);
  }

  get tech(): number {
    return this.p.skill;
  }

  /**
   * How far ahead he reads the other man, 0..1: a mind quick against the other man's body
   * sees his habits coming (the depth of the look ahead), technique knows what to make of it.
   */
  get insight(): number {
    if ((globalThis as { __noLook?: boolean }).__noLook) return 0;
    const r = this.mind / Math.max(0.05, this.enemy.body);
    return THREE.MathUtils.clamp((r - 0.6) / 1.6, 0, 1) * (0.4 + 0.6 * this.tech);
  }

  /** Engine: how long the wind lasts and how fast it comes back. 1 = ordinary. */
  get cardio(): number {
    return this.p.cardio ?? 1;
  }

  /** 0..1 how good a striker (slider, or his style's default). */
  get striking(): number {
    return this.p.striking ?? styleStriking(this.p.discipline);
  }

  /** 0..1 how good a grappler (slider, or his style's default). */
  get grappling(): number {
    return this.p.grappling ?? styleGrappling(this.p.discipline);
  }

  /** May take the fight to the floor: his style's rules, or he is a real grappler. */
  get groundAllowed(): boolean {
    return this.disc.groundAllowed || this.grappling >= 0.4;
  }

  has(id: PowerId): boolean {
    return this.p.powers.includes(id);
  }

  /** Legs are far sturdier than arms, but a bout barely toughens them: a round of low
   *  kicks should leave him limping (the user: a whole round on the legs did nothing). */
  get legLimit(): number {
    return 45 * Math.sqrt(this.mass / 78) * 1.8 * (this.has('stone') ? 2.5 : 1) * (this.tough > 1 ? 1 + 0.2 * (this.tough - 1) : 1);
  }

  /** A leg breaks only well past the point where it stops carrying him. */
  get legBreak(): number {
    return this.legLimit * (this.tough > 1 ? 2 : 1.6);
  }

  /** Damage a limb takes before the bone breaks. */
  get limbLimit(): number {
    // In a bout limbs are far sturdier: a forearm does not break from blocking kicks for a few rounds.
    return 45 * Math.sqrt(this.mass / 78) * (this.has('stone') ? 2.5 : 1) * (this.tough > 1 ? this.tough * 3.5 : 1);
  }

  get disc(): Discipline {
    return DISCIPLINE_BY_ID[this.p.discipline] ?? DISCIPLINE_BY_ID.mma;
  }

  get stance(): Stance {
    return this.disc.stance;
  }

  /** How much this fighter's style likes a strike; 0 = never used. */
  weightOf(m: Move): number {
    const L = this.drill(m);
    const w = (this.disc.weights[m.id] ?? 0) + 1.6 * L;
    // A lame leg: he hardly kicks with it, and kicking with the other means standing on it.
    const foot = m.limb === 'lFoot' || m.limb === 'lKnee' ? 'lLeg' : m.limb === 'rFoot' || m.limb === 'rKnee' ? 'rLeg' : null;
    if (!foot || !w) return w;
    const other = foot === 'lLeg' ? 'rLeg' : 'lLeg';
    return w * (1 - 0.8 * this.lame(foot)) * (1 - 0.5 * this.lame(other));
  }

  /** How well he has drilled this strike, 0..1. */
  drill(m: Move): number {
    return this.p.moves?.[m.id] ?? 0;
  }

  canUse(m: Move): boolean {
    return !this.broken[LIMB_OF_STRIKER[m.limb]];
  }

  /** Length of a move for this fighter in local seconds: poor technique telegraphs. */
  durOf(m: Move): number {
    const foot = m.limb === 'lFoot' || m.limb === 'lKnee' ? 'lLeg' : m.limb === 'rFoot' || m.limb === 'rKnee' ? 'rLeg' : null;
    const lame = foot ? 1 + 0.4 * this.lame(foot) : 1;
    return ((1 - 0.12 * this.drill(m)) * lame * m.duration * STRIKE_TEMPO * (1 + 0.35 * (1 - this.tech)) * (1 + 0.45 * this.fatigue)) / (m.path ? this.style.handSpeed : 1);
  }

  /** World seconds from starting a move until it can hit. */
  windupOf(m: Move): number {
    return (this.durOf(m) * m.active[0]) / this.body;
  }

  /** World seconds between seeing an action start and becoming aware of it. */
  get reactDelay(): number {
    // Called back, he only watches and defends: sees blows a little sooner.
    return (0.17 * (1 + 0.4 * this.fatigue) * (this.told === 'back' ? 0.75 : 1)) / this.mind;
  }

  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.sin(this.facing), 0, Math.cos(this.facing));
  }

  /**
   * How lame a leg is, 0..1: nothing for the first kicks, then more and more as the
   * damage piles up; a broken leg is fully lame.
   */
  lame(l: 'lLeg' | 'rLeg'): number {
    if (this.broken[l]) return 1;
    return THREE.MathUtils.smoothstep(this.limbDmg[l] / this.legLimit, 0.15, 1.0);
  }

  /** Walking speed in local m/s, longer legs take longer steps. */
  get stride(): number {
    // A leg kicked dead slows him long before it breaks: up to half his speed.
    const dead = (l: 'lLeg' | 'rLeg') => 1 - 0.5 * this.lame(l);
    const legs = dead('lLeg') * dead('rLeg');
    return 2.6 * Math.sqrt(this.scale) * legs;
  }

  say(text: string): void {
    this.thought = text;
    this.thoughtSeq++;
  }

  busy(): boolean {
    return this.state !== 'ok' || (this.action !== null && this.action.kind !== 'block');
  }
}

export interface Crate {
  body: RAPIER.RigidBody;
  half: number;
  gone: boolean;
}

export type SimEvent =
  | { type: 'hit'; pos: THREE.Vector3; power: number; blocked: boolean; dmg: number; target: Fighter; fromBehind: boolean; zone: string; stone: boolean; part?: string }
  | { type: 'land'; pos: THREE.Vector3; power: number }
  | { type: 'crash'; pos: THREE.Vector3; power: number }
  | { type: 'wave'; pos: THREE.Vector3; radius: number }
  | { type: 'break'; pos: THREE.Vector3; target: Fighter; limb: Limb }
  | { type: 'parry'; pos: THREE.Vector3; target: Fighter }
  | { type: 'catch'; pos: THREE.Vector3; target: Fighter }
  | { type: 'liver'; pos: THREE.Vector3; target: Fighter }
  | { type: 'bell'; round: number }
  | { type: 'moment'; text: string; focus: Fighter }
  | { type: 'swing'; power: number };

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const segA = new THREE.Vector3();
const segB = new THREE.Vector3();
const closest = new THREE.Vector3();
const bestPoint = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const IDENTITY = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpQ3 = new THREE.Quaternion();
const tmpLook = new THREE.Vector3();
const tmpQv = new THREE.Vector3();
/** Lying on the back: the body tipped back a quarter turn, feet toward where he faced. */
const SUPINE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

const ZONE_NAME: Record<string, string> = { head: 'в голову', body: 'в корпус', arm: 'в руку', leg: 'по ноге' };

export class Sim {
  t = 0;
  readonly world: RAPIER.World;
  readonly fighters: [Fighter, Fighter];
  readonly crates: Crate[] = [];
  readonly events: SimEvent[] = [];
  readonly rng: () => number;
  winner: Fighter | null = null;
  /** The judges could not separate them. */
  draw = false;
  private contactOff = false;
  /** On the floor together, or null. */
  grapple: Grapple | null = null;
  /** World time of the last clean blow by anyone. */
  lastHitW = 0;
  private eq = new RAPIER.EventQueue(true);
  private override: Partial<Record<string, THREE.Quaternion>> = {};
  private crateByCollider = new Map<number, Crate>();
  private partByCollider = new Map<number, { f: Fighter; part: Part }>();

  /** RAPIER.init() must have finished before a Sim is created. */
  readonly map: MapDef;
  readonly rules: Rules;
  /** Strike lab: the red fighter strikes on command at a dummy; nothing hurts. */
  lab: Lab | null = null;
  /**
   * A cutscene: no AI, they stand in their stance facing each other at this distance (in
   * metres for a man of 1.8), the script moves them (cutscenes.ts). Drunk ones sway.
   */
  scene: { dist: number; drunk?: [boolean, boolean] } | null = null;
  labHits: { move: string; zone: string; dmg: number; blocked: boolean; t: number }[] = [];
  /** Rounds: current round (1-based), time into it, and a break between rounds. */
  round = 1;
  roundT = 0;
  betweenRounds = false;
  /** Judges' cards: points per round for each fighter, and what each did this round. */
  cards: [number, number][] = [];
  private roundDealt = [0, 0];
  private roundDowns = [0, 0];

  constructor(red: FighterParams, blue: FighterParams, seed = 7, map: MapDef = MAP_BY_ID.void, rules: Rules = QUICK) {
    this.rng = rng32(seed);
    this.map = map;
    this.rules = rules;
    this.world = new RAPIER.World({ x: 0, y: -G, z: 0 });
    this.buildMap();

    const a = new Fighter(red, 0);
    const b = new Fighter(blue, 1);
    a.tough = b.tough = rules.tough;
    a.enemy = b;
    b.enemy = a;
    const gap = map.start > 0 ? map.start * Math.max(1, (a.scale + b.scale) / 2) : 2.2 + (a.scale + b.scale) * 0.6;
    a.facing = 0;
    b.facing = Math.PI;
    this.fighters = [a, b];
    for (const f of this.fighters) {
      const z = f.team === 0 ? -gap / 2 : gap / 2;
      f.rag = createRagdoll(this.world, {
        scale: f.scale, girth: f.girth, weight: f.mass,
        spawn: new THREE.Vector3(0, 0, z), facing: f.facing, team: f.team,
      });
      for (const [h, part] of f.rag.colliders) this.partByCollider.set(h, { f, part });
      f.pos.set(0, 0, z);
      f.nextThinkW = 0.3 / f.mind;
      resetFeet(f);
    }
    if (map.crates) this.layCrates();
  }

  /** A fixed box collider: floors, walls, ropes. */
  private fixedBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0, bounce = 0.05, friction = 0.9): void {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(new THREE.Quaternion().setFromAxisAngle(UP, yaw)),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(friction).setRestitution(bounce).setCollisionGroups(collisionGroups(GROUP_ENV, 0xffff)),
      body,
    );
  }

  /** Floor and boundaries of the map. */
  private buildMap(): void {
    const m = this.map;
    const S = m.size;
    if (m.shape === 'circle') {
      const floor = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(0.5, S).setFriction(0.9).setCollisionGroups(collisionGroups(GROUP_ENV, 0xffff)),
        floor,
      );
    } else if (m.edge === 'alley') {
      this.fixedBox(0, -0.5, 0, ALLEY_HALF + 0.6, 0.5, S + 5);
    } else {
      const half = m.shape === 'octagon' ? S + 1.5 : S + 0.3;
      this.fixedBox(0, -0.5, 0, half, 0.5, half);
    }
    if (m.outside === 'ground') this.fixedBox(0, -1.6, 0, 30, 0.5, 30);
    switch (m.edge) {
      case 'ropes':
        // The ropes are a solid springy wall in physics (user: men got stuck between and
        // behind thin ropes): from the floor to above the top rope, nobody goes through.
        for (const sgn of [-1, 1]) {
          this.fixedBox(0, 1.0, sgn * (S + 0.05), S + 0.05, 1.0, 0.05, 0, 0.5, 0.3);
          this.fixedBox(sgn * (S + 0.05), 1.0, 0, 0.05, 1.0, S + 0.05, 0, 0.5, 0.3);
        }
        for (const [x, z] of [[S, S], [S, -S], [-S, S], [-S, -S]]) this.fixedBox(x, 0.75, z, 0.09, 0.75, 0.09);
        break;
      case 'fence': {
        const apo = S * Math.cos(Math.PI / 8);
        const len = S * Math.sin(Math.PI / 8);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          this.fixedBox(Math.sin(a) * (apo + 0.05), 0.95, Math.cos(a) * (apo + 0.05), len, 0.95, 0.05, a, 0.2, 0.5);
        }
        break;
      }
      case 'walls':
        for (const sgn of [-1, 1]) {
          this.fixedBox(0, 1.25, sgn * (S + 0.1), S + 0.2, 1.25, 0.1);
          this.fixedBox(sgn * (S + 0.1), 1.25, 0, 0.1, 1.25, S + 0.2);
        }
        // The bar counter along the back wall: solid, a man can be slammed into it.
        if (m.id === 'bar') this.fixedBox(0.4, 0.55, -(S - 0.35), S * 0.7, 0.55, 0.32);
        break;
      case 'alley':
        for (const sgn of [-1, 1]) this.fixedBox(sgn * (ALLEY_HALF + 0.15), 2, 0, 0.15, 2, S + 5);
        break;
      case 'parapet':
        for (const sgn of [-1, 1]) {
          this.fixedBox(0, 0.22, sgn * (S + 0.1), S + 0.2, 0.22, 0.1);
          this.fixedBox(sgn * (S + 0.1), 0.22, 0, 0.1, 0.22, S + 0.2);
        }
        break;
    }
  }

  dispose(): void {
    this.world.free();
    this.eq.free();
  }

  private addCrate(x: number, y: number, z: number, half: number, yaw: number): void {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation(new THREE.Quaternion().setFromAxisAngle(UP, yaw))
        .setCcdEnabled(true),
    );
    const c = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(half, half, half)
        .setMass(220 * (half * 2) ** 3)
        .setFriction(0.7)
        .setCollisionGroups(collisionGroups(GROUP_ENV, 0xffff))
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    const crate = { body, half, gone: false };
    this.crates.push(crate);
    this.crateByCollider.set(c.handle, crate);
  }

  private layCrates(): void {
    if (this.map.id === 'alley') {
      // Bins and boxes along the walls.
      const spots: [number, number, number][] = [
        [2.2, 3.5, 0.35], [2.25, 4.3, 0.3], [-2.2, -3.8, 0.4], [-2.25, 2.0, 0.3], [2.2, -5.0, 0.45], [-2.1, 5.5, 0.35],
      ];
      for (const [x, z, half] of spots) this.addCrate(x, half, z, half, this.rng() * 0.6);
      return;
    }
    if (this.map.id === 'bar') {
      // Beer crates and stools by the walls.
      const spots: [number, number, number][] = [[3.2, 2.9, 0.28], [3.25, 2.3, 0.22], [-3.2, 2.8, 0.3], [-3.1, -1.2, 0.24], [3.1, -1.8, 0.26]];
      for (const [x, z, half] of spots) this.addCrate(x, half, z, half, this.rng() * 0.6);
      return;
    }
    if (this.map.id === 'roof') {
      const spots: [number, number, number][] = [[4.8, 4.5, 0.5], [-4.6, -4.2, 0.45], [4.5, -4.8, 0.35], [-4.9, 4.4, 0.4]];
      for (const [x, z, half] of spots) this.addCrate(x, half, z, half, this.rng() * 0.6);
      return;
    }
    const spots: [number, number, number][] = [
      [6.5, 2.5, 0.45], [7.4, 3.4, 0.35], [6.6, 3.5, 0.3],
      [-7, -1.5, 0.5], [-7.8, -0.5, 0.35],
      [2, 8, 0.4], [1.1, 8.6, 0.3], [-3, -8.2, 0.45], [-2.0, -8.8, 0.3],
      [9, -5, 0.55], [-8.5, 5.5, 0.4], [-9.3, 6.2, 0.3],
    ];
    for (const [x, z, half] of spots) this.addCrate(x, half, z, half, this.rng() * Math.PI);
    this.addCrate(6.5, 0.9 + 0.3, 2.5, 0.3, 0.3);
    this.addCrate(-7, 1.0 + 0.32, -1.5, 0.32, 0.7);
  }

  /** Finest motion in the scene decides the physics step. */
  stepSize(): number {
    const fastest = Math.max(...this.fighters.map((f) => Math.max(f.body, f.mind)));
    return Math.max(1 / 10000, 1 / (200 * fastest));
  }

  /** Simulates up to worldDt seconds; returns how much was actually simulated. */
  /** Called after every physics step of advance() (the fight recorder listens here). */
  onStep?: () => void;

  advance(worldDt: number, maxSteps = 160): number {
    const h = this.stepSize();
    const n = Math.min(maxSteps, Math.ceil(worldDt / h - 1e-9));
    for (let i = 0; i < n; i++) {
      this.step(h);
      this.onStep?.();
    }
    return n * h;
  }

  step(h: number): void {
    if (this.betweenRounds) return;
    this.t += h;
    if (this.rules.roundLen && !this.winner) {
      this.roundT += h * (this.rules.clock ?? 1);
      if (this.roundT >= this.rules.roundLen) this.endRound();
    } else if (!this.winner && !this.draw && !this.scene && !this.lab && this.t >= NO_ROUND_LIMIT) this.timeUp();
    for (const f of this.fighters) this.preStep(f, h);
    if (this.grapple) this.groundStep();
    else if (this.contactOff) {
      const [a, b] = this.fighters;
      if (a.pos.distanceTo(b.pos) > a.radius + b.radius + 0.35 * Math.max(a.scale, b.scale)) {
        this.contactOff = false;
        this.setContact(true);
      } else if (a.state === 'ok' && b.state === 'ok') {
        // Both up but still inside each other: ease them apart so contact can come back.
        const away = tmpA.subVectors(b.pos, a.pos).setY(0);
        if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
        away.normalize();
        for (const p of a.rag.parts) p.body.applyImpulse({ x: -away.x * p.mass * 1.5 * h, y: 0, z: -away.z * p.mass * 1.5 * h }, true);
        for (const p of b.rag.parts) p.body.applyImpulse({ x: away.x * p.mass * 1.5 * h, y: 0, z: away.z * p.mass * 1.5 * h }, true);
      }
    }
    if (this.rules.gravity !== undefined) this.weakPull(this.rules.gravity);
    this.world.timestep = h;
    this.world.step(this.eq);
    this.eq.drainCollisionEvents((h1, h2, started) => {
      if (started) this.onContact(h1, h2);
    });
    for (const f of this.fighters) this.postStep(f, h);
    for (const c of this.crates) {
      if (!c.gone && c.body.translation().y < -30) {
        c.gone = true;
        c.body.setEnabled(false);
      }
    }
  }

  /** Weak gravity: a man knocked off his feet goes up a little and comes down slowly. */
  private weakPull(g: number): void {
    for (const f of this.fighters) {
      const off = f.state === 'down' || f.state === 'ko';
      const k = off ? g : 1;
      if (f.pull === k) continue;
      f.pull = k;
      for (const p of f.rag.parts) {
        p.body.setGravityScale(k, true);
        if (off) p.body.applyImpulse({ x: 0, y: p.mass * 1.9 * (1 - g), z: 0 }, true);
      }
    }
    for (const c of this.crates) if (c.body.gravityScale() !== g) c.body.setGravityScale(g, true);
  }

  startAction(
    f: Fighter,
    kind: ActionKind,
    opts: { move?: Move; dur?: number; dir?: THREE.Vector3; pose?: Action['pose']; lunge?: number; zone?: 'head' | 'body' | 'leg'; feint?: boolean; reply?: boolean } = {},
  ): Action {
    const m = opts.move;
    // Thrown hard on the heels of another blow: much harder to read and check.
    const chained = !!m && kind === 'attack' && this.t - f.lastAttackW < 0.9 / f.body;
    if (m && kind === 'attack') f.lastAttackW = this.t;
    const cost = 1 / f.cardio;
    if (m && kind === 'attack') f.stamina -= cost * (opts.feint ? 0.4 : 1) * (0.01 + 0.013 * m.power);
    if (kind === 'dodge') f.stamina -= cost * 0.035 * (1 - 0.4 * f.p.evasion);
    if (kind === 'block' || kind === 'parry') f.stamina -= cost * 0.006;
    if (kind === 'shoot' || kind === 'sprawl') f.stamina -= cost * 0.04;
    if (m && kind === 'attack' && opts.feint && f.enemy.state === 'ok' && !f.enemy.action && this.rng() < 0.65 - 0.45 * f.enemy.tech) {
      // He bites on the feint: a flinch, a moment late.
      this.gesture(f.enemy, 'flinch', 0.3, 0.1 / f.enemy.mind);
    }
    if (m && kind === 'attack') {
      // The other man learns his habits: what he throws after his own blows, and what he
      // answers mine with (a feint drawing an answer counts too).
      const e = f.enemy;
      const k = blowKind(m);
      if (!opts.feint) {
        e.mem.kinds[k] = (e.mem.kinds[k] ?? 0) + 1;
        if (this.t - f.lastAtkW < 1.2 / f.body && f.lastAtkId) note(e.mem.follow, f.lastAtkId, k);
        if (this.t - e.lastAtkW < 1.0 / f.body && e.lastAtkW > f.lastAtkW && e.lastAtkId) note(e.mem.answer, e.lastAtkId, k);
      }
      f.lastAtkId = k;
      f.lastAtkW = this.t;
      // Looking ahead: what will he answer this with? A quick mind gets ready for it.
      const ans = f.insight > 0.05 ? predict(f.mem.answer, k) : null;
      if (ans) f.expect = { id: ans.id, untilW: this.t + (f.durOf(m) + 0.9) / f.body, p: ans.p };
    }
    if (m && kind === 'attack' && !opts.feint) {
      this.events.push({ type: 'swing', power: m.power });
      f.recentMoves.push(m.id);
      if (f.recentMoves.length > 3) f.recentMoves.shift();
      f.mem.tries[m.id] = (f.mem.tries[m.id] ?? 0) + 1;
      f.enemy.mem.oppMoves[m.id] = (f.enemy.mem.oppMoves[m.id] ?? 0) + 1;
      f.enemy.mem.oppAttackTimes.push(this.t);
    }
    // No two blows are quite the same: timing and aim vary a little, more without technique.
    const dur = m ? f.durOf(m) * (0.9 + 0.2 * this.rng()) : opts.dur ?? 0.3;
    const miss = 0.02 + 0.1 * (1 - f.tech);
    const jitter = new THREE.Vector3(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).multiplyScalar(2 * miss);
    let noise: Partial<Pose> | null = null;
    if (m && f.tech < 0.85) {
      const k = 1 - f.tech;
      const r = this.rng;
      noise = {
        lShS: (r() - 0.3) * 45 * k,
        rShS: (r() - 0.3) * 45 * k,
        lEl: r() * 40 * k,
        rEl: r() * 40 * k,
        spineTwist: (r() - 0.5) * 30 * k,
        spineLean: (r() - 0.5) * 16 * k,
        headPitch: -r() * 18 * k,
      };
    }
    const a: Action = {
      kind,
      chained,
      id: actionSeq++,
      t: 0,
      dur,
      startW: this.t,
      impactW: m ? this.t + (dur * m.active[0]) / f.body : kind === 'slam' || kind === 'shoot' ? this.t + (dur * 0.55) / f.body : this.t,
      move: m,
      hitDone: false,
      dir: opts.dir ? opts.dir.clone() : new THREE.Vector3(),
      pose: opts.pose,
      baseFacing: f.facing,
      lunge: opts.lunge ?? (m ? m.lunge * f.scale : 0),
      noise,
      zone: opts.zone ?? (m ? m.zones[0] : 'head'),
      jitter,
      handStart: null,
      feint: !!opts.feint,
      overcommit: 0,
      missChecked: false,
      reply: !!opts.reply,
    };
    f.action = a;
    f.strikeValid = false;
    return a;
  }

  attackRange(f: Fighter, m: Move): number {
    return m.reach * f.scale + f.enemy.radius;
  }

  ready(f: Fighter, id: PowerId): boolean {
    return f.has(id) && this.t >= (f.readyAt[id] ?? 0);
  }

  use(f: Fighter, id: PowerId): void {
    f.readyAt[id] = this.t + POWER_BY_ID[id].cooldown / f.body;
  }

  waveRadius(f: Fighter): number {
    return 3.2 * f.scale * (0.7 + 0.3 * Math.sqrt(f.p.strength));
  }

  usableMoves(f: Fighter): Move[] {
    return MOVES.filter((m) => f.canUse(m) && f.weightOf(m) > 0 && this.footReady(f, m));
  }

  /**
   * The answer from a lean back: the weight is on the back foot, the leg is loaded, so a
   * kick to the head is the natural shot (if his style kicks); otherwise the hardest blow
   * that reaches. Balance is judged leniently: the lean was planned.
   */
  counterFromDodge(f: Fighter): boolean {
    if (f.stability < 0.6 || f.stamina < 0.15) return false;
    const e = f.enemy;
    // More is coming from him (a combination goes on): firing now walks into the next blow.
    if (e.comboLeft > 0 || (e.script && e.script.i < e.script.steps.length)) return false;
    // Only a blow that lands before he is back: a kick needs a big miss, a jab fits anywhere.
    const ea = e.action;
    const freeIn = ea?.kind === 'attack' ? ((ea.dur - ea.t) / e.body) * (1 + 0.9 * ea.overcommit) : 0;
    const slack = 0.12 + 0.15 / e.mind;
    const dist = tmpA.subVectors(e.pos, f.pos).setY(0).length();
    const room = Math.max(0, dist - f.radius - e.radius - 0.1);
    let best: Move | null = null;
    let bestScore = 0;
    let bestLunge = 0;
    for (const m of MOVES) {
      const w = f.weightOf(m);
      if (!w || !f.canUse(m) || m.spin || m.id === 'shove' || !m.path) continue;
      const r = this.attackRange(f, m);
      const lunge = Math.min(Math.max(m.lunge * f.scale, dist - r * 0.85 + 0.05), room);
      if (dist > r + lunge + 0.05) continue;
      if (f.windupOf(m) > freeIn + slack) continue;
      const score = m.power * (0.6 + w) * (m.id === 'headkick' ? 1.8 : 1) * (0.8 + 0.4 * this.rng());
      if (score > bestScore) {
        bestScore = score;
        best = m;
        bestLunge = lunge;
      }
    }
    if (!best) return false;
    const zone = best.zones.includes('head') ? 'head' : best.zones[0];
    this.startAction(f, 'attack', { move: best, zone, lunge: bestLunge, reply: true });
    f.answerUntilW = 0;
    f.comboLeft = 0;
    f.say(`отклон → ${best.name}`);
    return true;
  }

  /** A kick or knee stands on one leg: only from a settled stance, not on the move. */
  footReady(f: Fighter, m: Move): boolean {
    if (FOOT_OF_STRIKER[m.limb] === undefined) return true;
    return f.stability > 0.85 && f.balanceErr < 0.1 * f.scale && f.groundSpeed < 0.9 * f.body * f.scale;
  }

  knockDown(f: Fighter, why: string, how: FallKind = 'back', side: 'l' | 'r' = 'l'): void {
    f.fall = how;
    f.fallT = 0;
    f.fallSide = side;
    f.stability = 0;
    f.state = f.out ? 'ko' : 'down';
    f.action = null;
    f.combo = null;
    f.balance = 0;
    f.self.set(0, 0, 0);
    // A shaken man takes longer to get up.
    f.downLeft = 0.8 + this.rng() * 0.5 + 2.5 * f.daze;
    f.topple = 0;
    if (f.state === 'down') f.say(why);
  }

  private preStep(f: Fighter, h: number): void {
    const dl = h * f.body;
    this.recover(f, dl);
    if (f.has('regen') && f.state !== 'ko') this.regenerate(f, dl);
    if (f.state === 'ok') {
      const getup = f.action?.kind === 'getup';
      f.balance = Math.min(1, f.balance + dl / (getup ? 0.6 : 0.3));
      f.tone = Math.min(1, f.tone + dl / 0.4);
      const legs = (f.broken.lLeg ? 0.6 : 1) * (f.broken.rLeg ? 0.6 : 1);
      f.poise = Math.min(f.maxPoise * legs, f.poise + 10 * dl);
      // Getting the wind back: fastest standing still, none while throwing a blow.
      const busy = f.action?.kind === 'attack' ? 0 : 1;
      const moving = Math.min(1, f.groundSpeed / (f.stride * f.body + 1e-6));
      // Tense muscles burn the wind too: he gets it back only when he can let go.
      f.stamina = Math.min(1, Math.max(0, f.stamina) + busy * (0.088 - 0.04 * moving) * (1 - 0.45 * f.tension) * (heeding(f, this.t) === 'back' && f.shout!.good ? 2.2 : 1) * f.cardio * dl);
      const lab = this.lab;
      const scene = this.scene;
      if (scene) {
        f.stamina = 1;
        f.circleSpeed = 0;
        f.wantDist = scene.dist * Math.max(f.scale, f.enemy.scale);
        if (scene.drunk?.[f.team]) f.daze = Math.max(f.daze, 0.55);
      } else if (lab) {
        // The lab: the striker does only what he is told, the dummy at most defends.
        f.stamina = 1;
        f.circleSpeed = 0;
        if (f.team === 0) f.wantDist = lab.dist * f.scale;
        else {
          f.labPose = lab;
          if (lab.dummy !== 'still') react(f, f.enemy, this);
        }
      } else if (!this.winner) {
        react(f, f.enemy, this);
        if (this.t >= f.nextThinkW) {
          f.thinkSeq++;
          think(f, f.enemy, this);
          f.nextThinkW = this.t + (0.16 + this.rng() * 0.1) / f.mind;
        }
      }
      this.runAction(f, dl);

      const a = f.action;
      f.clock += dl;
      this.bodyFeel(f, h);
      if (!a || a.kind === 'block' || a.kind === 'parry') this.footwork(f, dl, lab && f.team === 1 ? 0 : a ? 0.4 : 1);
      if (f.dazed && a?.kind !== 'getup') {
        // Rubber legs: drifting off line, and now and then the knees give.
        tmpA.set(Math.cos(f.facing), 0, -Math.sin(f.facing));
        f.self.addScaledVector(tmpA, Math.sin(f.clock * 1.9) * 0.5 * f.stride * dl * 4);
        if (this.rng() < 0.25 * h * f.body) f.wobbleUntilW = this.t + 0.3 / f.body;
      }
      // Stay off the ropes, the fence, the walls and the edge unless something throws you there.
      const inward = { x: 0, z: 0 };
      const left = room(this.map, f.pos.x, f.pos.z, inward);
      const margin = 0.6 + 0.6 * f.scale;
      if (left < margin) {
        tmpB.set(-inward.x, 0, -inward.z);
        const out = f.self.dot(tmpB);
        if (out > 0) f.self.addScaledVector(tmpB, -out * Math.min(1, (margin - left) / margin));
      }
      const lockTurn =
        (a?.kind === 'attack' && (a.t > a.dur * a.move!.active[0] * 0.5 || !!a.move!.spin)) || a?.kind === 'dash';
      if (a?.kind === 'attack' && a.move!.spin) {
        // Spinning technique: the whole body turns round through the strike.
        const u = Math.min(1, a.t / a.dur);
        f.facing = a.baseFacing + a.move!.spin * u * u * (3 - 2 * u);
      }
      if (!lockTurn && a?.kind !== 'victory') {
        tmpA.subVectors(f.enemy.pos, f.pos);
        const want = Math.atan2(tmpA.x, tmpA.z) + (this.lab && f.team === 1 ? this.lab.turn : 0);
        let diff = want - f.facing;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const maxTurn = 11 * dl;
        f.facing += THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);
      }
    } else if (f.state === 'ground') {
      this.groundBody(f);
    } else {
      f.balance = 0;
      f.fallT += dl;
      f.tone = this.fallTone(f);
      f.self.set(0, 0, 0);
      if (f.state === 'down') {
        const lv = f.rag.pelvis.body.linvel();
        // Where the pull is weak he drifts: up only once he has come down.
        const aloft = f.pull < 1 && f.fallT < 6 && f.rag.pelvis.body.translation().y > 0.55 * f.scale;
        // In a cutscene a man put down stays down: the script says when anybody moves.
        if (!aloft && !this.scene && Math.hypot(lv.x, lv.y, lv.z) < 1.5 * Math.max(1, f.body)) f.downLeft -= dl;
        if (f.downLeft <= 0) {
          f.state = 'ok';
          f.poise = f.maxPoise;
          f.tone = 0.3;
          // Rise from the way the body is lying: the target pose starts tilted like the body
          // and turns upright, facing the enemy, while the hips come up.
          tmpA.subVectors(f.enemy.pos, f.pos);
          f.facing = Math.atan2(tmpA.x, tmpA.z);
          tmpQ.setFromAxisAngle(UP, f.facing).invert();
          f.getupTilt.copy(q(f.rag.pelvis.body.rotation(), tmpQ2)).multiply(tmpQ);
          f.getupFromY = f.rag.pelvis.body.translation().y;
          f.stability = 1;
          this.startAction(f, 'getup', { dur: 1.1 });
          f.say('встаю');
        }
      }
    }

    targetPose(f, f.pose);
    for (const k of Object.keys(this.override)) delete this.override[k];
    const aimed = f.state === 'ok' && f.action?.kind === 'attack' && punchOverride(f, f.action, this.override);
    const standing = f.state === 'ok' && !(f.action?.kind === 'getup' && f.action.t < f.action.dur * 0.8);
    if (standing && !f.legsIK) resetFeet(f);
    f.legsIK = standing;
    if (standing) {
      // A kick or knee takes its foot off the floor; the other one stays planted.
      const kickFoot = f.action?.kind === 'attack' ? FOOT_OF_STRIKER[f.action.move!.limb] : f.action?.kind === 'check' ? f.action.leg : undefined;
      for (const i of [0, 1] as const) {
        const busy = kickFoot === i;
        if (busy) f.feet[i].free = true;
        else if (f.feet[i].free) {
          f.feet[i].free = false;
          resetFeet(f, i);
        }
      }
      updateFeet(f, h * f.body);
      legOverride(f, (PELVIS_Y - f.pose.crouch) * f.scale, this.override);
      anchorFeet(f, h);
    }
    // The kicking leg is driven hard: a kick is the whole hip whipping the leg round.
    const kickLeg = f.state === 'ok' && f.action?.kind === 'attack' && f.action.move!.path ? FOOT_OF_STRIKER[f.action.move!.limb] : undefined;
    // A round kick is a whip: the hip throws the leg, harder than any other strike.
    const kickDrive = kickLeg !== undefined && f.action!.move!.path === 'round' ? KICK_DRIVE * 1.4 : KICK_DRIVE;
    const punchArm = f.state === 'ok' && f.action?.kind === 'attack' && f.action.move!.path && f.action.move!.limb.endsWith('Hand') ? f.action.move!.limb[0] : undefined;
    let rootTilt: THREE.Quaternion | undefined;
    let pelvisY: number | undefined;
    const ga = f.action;
    if (f.state === 'ok' && ga?.kind === 'getup') {
      const k = Math.min(1, ga.t / (ga.dur * 0.85));
      const e = k * k * (3 - 2 * k);
      rootTilt = tmpQ2.copy(f.getupTilt).slerp(IDENTITY, e);
      pelvisY = THREE.MathUtils.lerp(f.getupFromY, (PELVIS_Y - f.pose.crouch) * f.scale, e);
    }
    let groundAimed = false;
    if (f.state === 'ground' && this.grapple) {
      pelvisY = this.groundHeight(f);
      rootTilt = this.groundTilt(f, tmpQ2);
      groundAimed = this.groundStrikeArm(f, this.override);
    }
    const partTone: Partial<Record<PartName, number>> = {
      head: this.t < f.snapHeadW ? 0.06 : 1,
      chest: this.t < f.snapChestW || this.t < f.looseUntilW ? 0.4 : 1,
      lUpper: f.broken.lArm ? 0.04 : punchArm === 'l' ? PUNCH_DRIVE : 1,
      lFore: f.broken.lArm ? 0.04 : punchArm === 'l' ? PUNCH_DRIVE : 1,
      rUpper: f.broken.rArm ? 0.04 : punchArm === 'r' ? PUNCH_DRIVE : 1,
      rFore: f.broken.rArm ? 0.04 : punchArm === 'r' ? PUNCH_DRIVE : 1,
      lThigh: f.broken.lLeg ? 0.45 : kickLeg === 0 ? kickDrive : 1,
      lShin: f.broken.lLeg ? 0.3 : kickLeg === 0 ? kickDrive : 1,
      rThigh: f.broken.rLeg ? 0.45 : kickLeg === 1 ? kickDrive : 1,
      rShin: f.broken.rLeg ? 0.3 : kickLeg === 1 ? kickDrive : 1,
    };
    this.loosen(f, partTone);
    drive(
      f.rag,
      {
        speed: f.body,
        tone: f.tone,
        balance: f.balance,
        strength: f.p.strength,
        facing: f.facing,
        move: tmpC.copy(f.self).multiplyScalar(f.body),
        pose: f.pose,
        scale: f.scale,
        boost: f.action?.kind === 'dash' ? 8 : 1,
        stability: f.state === 'ok' ? f.stability : 1,
        stanceLegs: standing
          ? (['lThigh', 'rThigh'] as const).filter((_, i) => !f.feet[i].free && f.feet[i].t < 0)
          : undefined,
        rootTilt,
        pelvisY,
        relax: f.state === 'ok' ? 1 - f.tension : 0,
        look: f.state === 'ok' && f.enemy.state !== 'ground' && f.action?.kind !== 'getup' && f.action?.kind !== 'victory'
          ? v(f.enemy.rag.byName.head.body.translation(), tmpLook) : undefined,
        lookTuck: 6 + 10 * f.tech,
        lookK: f.gesture && f.gesture !== 'paw' && f.gesture !== 'beckon' && f.clock >= f.gestureW ? 0.3 : 0.8,
        override: aimed || standing || groundAimed ? this.override : undefined,
        partTone,
      },
      h,
    );
  }

  /** Lowers the muscle of a limb that swings on loose after its strike was cut off. */
  private loosen(f: Fighter, tone: Partial<Record<PartName, number>>): void {
    if (!f.looseLimb || this.t >= f.looseUntilW) return;
    const side = f.looseLimb[0];
    const parts = /Hand|Elbow/.test(f.looseLimb) ? ['Upper', 'Fore'] : ['Thigh', 'Shin'];
    for (const p of parts) tone[(side + p) as PartName] = 0.12;
  }

  /**
   * Continuous footwork: ease toward the wanted distance, circle around the
   * enemy, bounce on the feet. Speeds are proportional to how far off the
   * fighter is, so there is no back-and-forth on a threshold.
   */
  private footwork(f: Fighter, dl: number, mul: number): void {
    const e = f.enemy;
    const d = tmpA.subVectors(e.pos, f.pos).setY(0);
    const dist = Math.max(1e-4, d.length());
    d.divideScalar(dist);
    const side = tmpB.set(d.z, 0, -d.x);
    const want = tmpC.set(0, 0, 0);
    if (f.flank && e.state === 'ok') {
      // Run round to the enemy's back.
      const behind = e.forward(tmpP).multiplyScalar(-(e.radius + 0.6 * f.scale)).add(e.pos).sub(f.pos).setY(0);
      want.copy(behind).normalize().multiplyScalar(f.stride * 1.1);
    } else {
      let target = f.wantDist;
      if (this.t < f.exitUntilW || f.exiting) target += 0.35 * f.scale;
      target = Math.max(target, f.radius + e.radius + 0.3 * Math.max(f.scale, e.scale));
      const err = dist - target;
      // Small changes of distance are ignored: nobody steps back for every inch.
      const dead = 0.12 * f.scale;
      const radial = Math.abs(err) < dead ? 0 : THREE.MathUtils.clamp((err - Math.sign(err) * dead) * 1.8, -1, 1);
      if (radial > 0) {
        want.addScaledVector(d, radial * f.stride * 0.85);
      } else if (radial < 0) {
        // Too close: a trained fighter pivots out at an angle, an untrained one mostly holds ground.
        want.addScaledVector(d, radial * f.stride * (0.15 + 0.35 * f.tech));
        want.addScaledVector(side, f.circleDir * -radial * f.stride * (0.2 + 0.5 * f.tech));
      }
      want.addScaledVector(side, f.circleDir * f.circleSpeed * f.stride);
      // Rhythm: a light in-and-out bounce of a trained fighter.
      want.addScaledVector(d, Math.sin(f.clock * 2 * Math.PI * 1.4 + f.style.phase[0]) * 0.18 * f.style.bounce * f.bounceK * f.rhythm * f.stride);
      // The weight drifting between the feet moves the hips a few centimetres.
      want.addScaledVector(d, f.rockV * 0.03 * f.scale);
    }
    // On the ropes or against the wall: circle out toward open floor.
    const inward = { x: 0, z: 0 };
    const left = room(this.map, f.pos.x, f.pos.z, inward);
    const near = 1.5 * f.scale;
    if (left < near) want.addScaledVector(tmpP.set(inward.x, 0, inward.z), ((near - left) / near) * f.stride * 0.9);
    f.self.lerp(want.multiplyScalar(mul), Math.min(1, 7 * dl));
  }

  /** Starts a piece of body language after `delay` (world seconds), unless one is playing. */
  gesture(f: Fighter, g: Gesture, dur: number, delay = 0): void {
    if (f.gesture && f.clock < f.gestureW + f.gestureDur && g !== 'flinch' && g !== 'shake') return;
    // Kept in his own clock, which the pose reads.
    f.gesture = g;
    f.gestureW = f.clock + delay * f.body;
    f.gestureDur = dur;
  }

  /**
   * What makes a standing body look alive rather than held up on strings: how tense
   * he is, the hips trailing the shoulders on a turn, and the weight rocking between
   * the feet at an uneven pace.
   */
  private bodyFeel(f: Fighter, h: number): void {
    const e = f.enemy;
    const dist = f.pos.distanceTo(e.pos);
    const range = this.attackRange(f, MOVE_BY_ID.jab) + 0.4 * f.scale;
    const near = THREE.MathUtils.clamp((2.2 * range - dist) / (1.2 * range), 0, 1);
    const threat = e.state === 'ok' && (e.action?.kind === 'attack' || e.action?.kind === 'shoot') && dist < 2 * range ? 1 : 0;
    const busy = f.action && f.action.kind !== 'block' ? 1 : f.action ? 0.85 : 0;
    let want = Math.max(0.25 + 0.6 * near, threat, busy);
    if (f.dazed) want *= 0.6;
    // Tightening is a reflex, letting go takes a while.
    const rate = want > f.tension ? 9 * f.mind : 1.4 * f.body;
    f.tension += (want - f.tension) * Math.min(1, rate * h);

    let d = f.facing - f.hipYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // A strike or a dodge turns the hips by itself (the pose does it); here only the trailing.
    f.hipYaw += d * Math.min(1, h * f.body * (f.action?.kind === 'attack' ? 30 : 9));

    const t = f.clock;
    const ph = f.style.phase;
    // Uneven drift: three slow waves that never line up the same way twice.
    f.rock = 0.55 * Math.sin(t * 0.9 + ph[0]) + 0.3 * Math.sin(t * 2.1 + ph[1]) + 0.15 * Math.sin(t * 4.3 + ph[2]);
    f.rockV = 0.5 * Math.cos(t * 0.9 + ph[0]) + 0.63 * Math.cos(t * 2.1 + ph[1]) + 0.65 * Math.cos(t * 4.3 + ph[2]);
    // Bouncing for a while, then flat-footed and still, then again: never a metronome.
    const g = Math.sin(t * 0.31 + ph[2]) + 0.5 * Math.sin(t * 0.83 + ph[0]);
    f.rhythm = THREE.MathUtils.smoothstep(g, -0.6, 0.6);

    f.guardLow = Math.max(0, f.guardLow - 0.04 * h * f.body);
    f.guardHigh = Math.max(0, f.guardHigh - 0.04 * h * f.body);
    if (f.gesture && f.clock > f.gestureW + f.gestureDur) f.gesture = null;
    if (!f.action && !f.gesture && e.state === 'ok') {
      // Feeling for the distance with the lead hand, at the edge of range.
      if (near > 0.15 && near < 0.85 && this.t >= f.nextPawW) {
        f.nextPawW = this.t + (1.2 + 2.5 * this.rng()) / f.mind;
        if (this.rng() < 0.4 + 0.5 * f.tech) this.gesture(f, 'paw', 0.4);
      } else if (f.fatigue > 0.35 && near < 0.1 && this.rng() < h * 0.25) this.gesture(f, 'wipe', 0.8);
    }
  }

  /** Muscle tone through a fall: rigid for a knockout, half-tense while folding, then loose. */
  private fallTone(f: Fighter): number {
    const t = f.fallT;
    const ko = f.state === 'ko';
    switch (f.fall) {
      case 'timber':
        return t < 0.7 ? 0.75 : ko ? 0.05 : 0.22;
      case 'fold':
        return t < 1 ? 0.5 : ko ? 0.06 : 0.3;
      case 'buckle':
        return t < 0.8 ? 0.45 : ko ? 0.06 : 0.3;
      case 'back':
        return t < 0.7 ? 0.4 : ko ? 0.06 : 0.3;
      default:
        return ko ? 0.05 : 0.2;
    }
  }

  private lastMomentW = -9;

  /** A highlight worth slowing down for, not too often. */
  moment(text: string, focus: Fighter): void {
    if (this.t - this.lastMomentW < 1.5 && text !== 'НОКДАУН!') return;
    this.lastMomentW = this.t;
    this.events.push({ type: 'moment', text, focus });
  }

  /** Puts a fighter who fell out of the ring back on the canvas near the middle, lying down. */
  private backInside(f: Fighter, down = true): void {
    const p = f.rag.pelvis.body.translation();
    const inward = { x: 0, z: 0 };
    room(this.map, p.x, p.z, inward);
    const to = new THREE.Vector3(p.x, 0, p.z).multiplyScalar(down ? 0.35 : 0.7);
    const dx = to.x - p.x;
    const dz = to.z - p.z;
    const dy = down ? this.map.floorY + 0.25 - p.y : 0.05;
    for (const part of f.rag.parts) {
      const t = part.body.translation();
      part.body.setTranslation({ x: t.x + dx, y: t.y + dy, z: t.z + dz }, true);
      part.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      part.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    f.pos.set(to.x, 0, to.z);
    if (f.state === 'ok' && down) this.knockDown(f, 'вылетел за канаты');
    if (!down) resetFeet(f);
    f.say('рефери возвращает на ринг');
  }

  // ---------- Grappling ----------

  gripOf(f: Fighter): { shoot: number; ground: number; subs: number } {
    // The style gives the shape (a wrestler shoots, a BJJ man submits), the slider the level.
    const d = f.disc.grapple;
    const lv = f.grappling / Math.max(0.03, styleGrappling(f.p.discipline));
    const g = { shoot: Math.min(1, d.shoot * lv), ground: Math.min(1, d.ground * lv), subs: Math.min(1, d.subs * lv) };
    // Technique carries over a little: a good athlete is not helpless on the floor.
    // Technique carries over: a trained striker has learned to stop shots and get back up.
    const k = 0.15 * f.tech;
    return { shoot: Math.min(1, g.shoot + 2 * k), ground: Math.min(1, g.ground + k), subs: Math.min(1, g.subs + k * 0.5) };
  }

  /**
   * How much he wants the fight on the floor, about -1.5..1.5: a grappler wants it
   * (even against another grappler), more so against a worse one; a striker facing
   * a real wrestler wants to stay up.
   */
  groundWish(f: Fighter): number {
    const e = f.enemy;
    // His own game first: a wrestler is at home on the floor even against another
    // grappler; then the edge over this opponent there, and the danger of staying up.
    return 0.8 * (f.grappling - f.striking) + f.grappling - e.grappling + 0.6 * (e.striking - f.striking);
  }

  /** Fighters pass through each other on the floor, so their limbs do not fight the poses. */
  private setContact(on: boolean): void {
    for (const f of this.fighters) {
      const self = f.team === 0 ? 0x0001 : 0x0002;
      const other = f.team === 0 ? 0x0002 : 0x0001;
      const groups = collisionGroups(self, (on ? other : 0) | GROUP_ENV);
      for (const h of f.rag.colliders.keys()) this.world.getCollider(h).setCollisionGroups(groups);
    }
  }

  /** The shot reaches the hips: a takedown, unless he sprawled or it was too far. */
  private shootLands(f: Fighter): void {
    const e = f.enemy;
    if (e.state !== 'ok' || this.grapple) return;
    const reach = f.pos.distanceTo(e.pos) < f.radius + e.radius + 0.5 * f.scale;
    if (e.action?.kind === 'sprawl' || !reach) {
      // Stuffed: he ends up on his knees, head low, open.
      f.action = null;
      this.startAction(f, 'stagger', { dur: 0.9 });
      f.say(e.action?.kind === 'sprawl' ? 'проход не прошёл: спрол' : 'не дотянулся');
      e.say('отбил проход');
      return;
    }
    const a = this.gripOf(f);
    const d = this.gripOf(e);
    const busy = e.action?.kind === 'attack' ? 0.2 : 0;
    const p = THREE.MathUtils.clamp(0.55 + 0.45 * (a.shoot - d.shoot) + 0.25 * (f.mass / e.mass - 1) + busy + 0.2 * e.fatigue, 0.1, 0.95);
    if (this.rng() > p) {
      f.action = null;
      this.startAction(f, 'stagger', { dur: 0.7 });
      f.say('не смог перевести');
      return;
    }
    // Over he goes, on his back; the shooter lands on top.
    const away = tmpA.subVectors(e.pos, f.pos).setY(0).normalize();
    for (const part of e.rag.parts) part.body.applyImpulse({ x: away.x * part.mass * 2.4, y: part.mass * 0.6, z: away.z * part.mass * 2.4 }, true);
    this.startGrapple(f, e, this.rng() < 0.3 * a.ground ? 'side' : 'guard', 'тейкдаун');
    this.moment('ТЕЙКДАУН!', e);
  }

  /** Jump on a man who is down and finish him there. */
  pounce(f: Fighter): void {
    const e = f.enemy;
    if (this.grapple || e.state !== 'down' || e.out) return;
    const r = this.rng();
    const g = this.gripOf(f).ground;
    this.startGrapple(f, e, r < 0.1 + 0.3 * g ? 'mount' : r < 0.55 + 0.2 * g ? 'side' : 'guard', 'прыгнул сверху');
  }

  private startGrapple(top: Fighter, bottom: Fighter, pos: GroundPos, why: string): void {
    for (const f of [top, bottom]) {
      f.action = null;
      f.combo = null;
      f.comboLeft = 0;
      f.state = 'ground';
    }
    bottom.balance = 0;
    top.say(why);
    this.setContact(false);
    const at = v(bottom.rag.pelvis.body.translation(), new THREE.Vector3()).setY(0);
    const dir = tmpA.subVectors(top.pos, at).setY(0);
    if (dir.lengthSq() < 1e-4) dir.set(Math.sin(bottom.facing), 0, Math.cos(bottom.facing));
    this.grapple = {
      top, bottom, pos, since: this.t, quietSince: this.t,
      nextTop: this.t + 0.5 / top.mind, nextBottom: this.t + 0.6 / bottom.mind,
      strike: null, sub: null, covering: false,
      at, dir: dir.clone().normalize(), settleW: this.t,
    };
    top.grapple = bottom.grapple = this.grapple;
    this.settle();
  }

  /** Both bodies start turning from how they lie now into their floor roles. */
  private settle(): void {
    const g = this.grapple!;
    g.settleW = this.t;
    for (const f of [g.top, g.bottom]) q(f.rag.pelvis.body.rotation(), f.groundFrom);
  }

  /**
   * Whole-body orientation for the floor: the bottom man on his back with his feet
   * toward the top man, the top man upright (his trunk lean comes from the pose).
   * Turns there from how the body lay when the roles were set.
   */
  private groundTilt(f: Fighter, out: THREE.Quaternion): THREE.Quaternion {
    const g = this.grapple!;
    const yaw = tmpQ.setFromAxisAngle(UP, f.facing);
    const want = tmpQ3.copy(yaw);
    if (f === g.bottom) want.multiply(SUPINE);
    const k = Math.min(1, ((this.t - g.settleW) * f.body) / 0.45);
    const e = k * k * (3 - 2 * k);
    out.copy(f.groundFrom).slerp(want, e);
    // drive() applies it as rootTilt * yaw.
    return out.multiply(yaw.invert());
  }

  /** Back on the feet: both get up the usual way. */
  private endGrapple(why: string): void {
    const g = this.grapple;
    if (!g) return;
    this.grapple = null;
    g.top.grapple = g.bottom.grapple = null;
    // Contact comes back once they are apart; switched on overlapping, it would blow them apart.
    this.contactOff = true;
    for (const f of [g.top, g.bottom]) {
      if (f.out) {
        f.state = 'ko';
        continue;
      }
      f.state = 'down';
      f.balance = 0;
      f.downLeft = f === g.top ? 0.05 : 0.35 + f.daze;
      f.fallT = 1;
    }
    if (why) g.bottom.say(why);
  }

  /**
   * Muscles and position on the floor. Both bodies are held in the world like a
   * standing fighter, only the whole body is turned: the bottom man lies on his
   * back where he went down, the top man kneels between his legs (guard), sits on
   * his belly (mount) or lies across his chest (side control).
   */
  private groundBody(f: Fighter): void {
    const g = this.grapple;
    if (!g) {
      f.state = 'down';
      return;
    }
    const s = f.scale;
    let target: THREE.Vector3;
    if (f === g.top) {
      target = tmpA.copy(g.at);
      const side = tmpB.set(g.dir.z, 0, -g.dir.x);
      let face = Math.atan2(-g.dir.x, -g.dir.z);
      if (g.pos === 'guard') target.addScaledVector(g.dir, 0.4 * s);
      else if (g.pos === 'mount') target.addScaledVector(g.dir, -0.1 * s);
      else {
        target.addScaledVector(g.dir, -0.32 * s).addScaledVector(side, 0.42 * s);
        face = Math.atan2(-side.x, -side.z);
      }
      f.facing = face;
    } else {
      target = tmpA.copy(g.at);
      f.facing = Math.atan2(g.dir.x, g.dir.z);
    }
    const off = target.sub(f.pos).setY(0);
    f.self.copy(off.multiplyScalar(4)).clampLength(0, 2);
    f.balance = 1;
    f.stability = 1;
    f.tone = 1;
    f.fallT += 0.01;
  }

  /** Height of the top man's hips above the floor for his position. */
  private groundHeight(f: Fighter): number {
    const g = this.grapple!;
    if (f === g.bottom) return 0.1 * f.scale;
    return (g.pos === 'guard' ? 0.55 : g.pos === 'mount' ? 0.4 : 0.4) * f.scale;
  }

  /** A fist from the top: raised high over the face, then driven down into it. */
  private groundStrikeArm(f: Fighter, out: Partial<Record<PartName, THREE.Quaternion>>): boolean {
    const g = this.grapple;
    const st = g?.strike;
    if (!g || !st || g.top !== f) return false;
    const s = f.scale;
    const head = v(g.bottom.rag.byName.head.body.translation(), tmpB);
    const u = THREE.MathUtils.clamp((this.t - st.start) / Math.max(1e-3, st.land - st.start), 0, 1);
    const hand = tmpC.copy(head);
    if (u < 0.65) {
      // Cocked: up and back over the shoulder.
      const k = u / 0.65;
      const sh = v(f.rag.byName[st.hand === 'l' ? 'lUpper' : 'rUpper'].body.translation(), tmpP);
      hand.lerpVectors(head, sh, 0.7).y += (0.2 + 0.25 * k) * s;
    } else hand.y += 0.02 * s;
    const sideSign = st.hand === 'l' ? 1 : -1;
    const pole = tmpQv.set(Math.cos(f.facing) * sideSign, 0.6, -Math.sin(f.facing) * sideSign);
    const side = st.hand === 'l' ? 'l' : 'r';
    solveArmIK(f.rag, side, hand, pole, s, (out[`${side}Upper`] ??= new THREE.Quaternion()), (out[`${side}Fore`] ??= new THREE.Quaternion()));
    return true;
  }

  /** The floor game, once per step. */
  private groundStep(): void {
    const g = this.grapple!;
    const { top, bottom } = g;
    if (this.winner) return;
    const tg = this.gripOf(top);
    const bg = this.gripOf(bottom);
    const now = this.t;

    // A strike from the top lands.
    if (g.strike && !g.strike.done && now >= g.strike.land) {
      g.strike.done = true;
      this.groundHit(top, bottom, g.covering ? 0.35 : 1, g.pos);
    }
    if (g.strike && now > g.strike.land + 0.25 / top.body) g.strike = null;

    // A submission being cranked on.
    if (g.sub) {
      const s = g.sub;
      const att = s.by;
      const def = att.enemy;
      const ag = this.gripOf(att);
      const dg = this.gripOf(def);
      s.p += (this.stepSize() * att.body * 0.17 * (0.5 + ag.subs) * (1 + def.daze)) / (0.6 + 0.6 * dg.ground);
      g.quietSince = now;
      att.stamina -= this.stepSize() * 0.02;
      def.stamina -= this.stepSize() * 0.04;
      if (now >= s.nextEscape) {
        s.nextEscape = now + 0.6 / def.mind;
        const p = 0.1 + 0.35 * dg.ground - 0.2 * ag.subs + 0.15 * Math.max(0, def.stamina) - 0.25 * def.daze;
        if (this.rng() < p) {
          def.say('вырвался');
          att.say('не дожал');
          g.sub = null;
          // Escaping a lock from the top costs the top man his position.
          if (att === top && g.pos !== 'guard') g.pos = 'guard';
          return;
        }
      }
      if (s.p >= 1) {
        def.out = true;
        def.koReason = s.kind === 'choke' ? 'сдался: удушающий' : s.kind === 'triangle' ? 'сдался: треугольник' : 'сдался: рычаг локтя';
        if (s.kind === 'armbar' && this.rng() < 0.3) {
          const arm = this.rng() < 0.5 ? 'lArm' : 'rArm';
          def.broken[arm] = true;
          this.events.push({ type: 'break', pos: v(def.rag.byName[arm === 'lArm' ? 'lFore' : 'rFore'].body.translation(), new THREE.Vector3()), target: def, limb: arm });
        }
        this.winner = att;
        this.moment('СДАЛСЯ!', def);
        this.endGrapple('');
      }
      return;
    }

    // The referee stands them up when nothing happens.
    if (now - g.quietSince > 14) {
      this.endGrapple('рефери поднял');
      return;
    }

    if (now >= g.nextTop) {
      g.nextTop = now + (0.45 + 0.5 * this.rng()) / top.mind;
      const posK = g.pos === 'mount' ? 1.6 : g.pos === 'side' ? 1 : 0.55;
      const opts: [string, number][] = [
        ['strike', (0.8 + top.p.aggression) * posK * (bottom.daze > 0.3 ? 1.8 : 1) * (top.stamina > 0.1 ? 1 : 0.2)],
        ['pass', g.pos === 'mount' ? 0 : 0.5 * tg.ground],
        ['sub', g.pos === 'guard' ? 0 : 0.45 * tg.subs * (bottom.daze > 0.3 ? 1.2 : 1)],
        // A striker on top of a man who is still fine would rather fight standing.
        ['stand', (tg.ground < 0.35 ? 0.5 * (1 - tg.ground) + 0.4 * bg.ground : 0.05) + (bottom.daze < 0.45 ? 1.2 * Math.max(0, -this.groundWish(top)) : 0)],
        ['wait', 0.4],
      ];
      const pick = this.weighted(opts);
      if (pick === 'strike' && !g.strike) {
        const land = now + (0.35 + 0.15 * this.rng()) / top.body;
        g.strike = { hand: this.rng() < 0.5 ? 'l' : 'r', start: now, land, done: false };
        top.stamina -= 0.012;
        // He sees it coming and covers, if he can.
        g.covering = this.rng() < 0.3 + 0.4 * bg.ground + 0.2 * bottom.tech - 0.5 * bottom.daze;
      } else if (pick === 'pass') {
        const p = THREE.MathUtils.clamp(0.35 + 0.5 * (tg.ground - bg.ground) + 0.3 * bottom.fatigue, 0.08, 0.85);
        top.stamina -= 0.03;
        if (this.rng() < p) {
          g.pos = g.pos === 'guard' ? 'side' : 'mount';
          g.quietSince = now;
          top.say(g.pos === 'side' ? 'прошёл гард' : 'взял маунт');
        } else top.say('не прошёл гард');
      } else if (pick === 'sub') {
        g.sub = { by: top, kind: g.pos === 'mount' && this.rng() < 0.5 ? 'armbar' : 'choke', p: 0, nextEscape: now + 0.5 / bottom.mind };
        top.say(g.sub.kind === 'choke' ? 'удушающий' : 'рычаг локтя');
      } else if (pick === 'stand') {
        top.say('встаю, не хочу в партер');
        this.endGrapple('');
        return;
      }
    }

    if (now >= g.nextBottom) {
      g.nextBottom = now + (0.55 + 0.5 * this.rng()) / bottom.mind;
      if (bottom.daze > 0.75) return;
      const opts: [string, number][] = [
        ['recover', g.pos === 'guard' ? 0 : 0.6 * bg.ground],
        ['sweep', 0.35 * bg.ground],
        ['up', (g.pos === 'guard' ? 0.4 + (bg.ground < 0.35 ? 0.5 : 0) : 0.1) + 0.8 * Math.max(0, -this.groundWish(bottom))],
        ['sub', g.pos === 'guard' ? 0.45 * bg.subs : 0],
        ['wait', 0.5],
      ];
      const pick = this.weighted(opts);
      const edge = bg.ground - tg.ground;
      bottom.stamina -= pick === 'wait' ? 0 : 0.03;
      if (pick === 'recover' && this.rng() < THREE.MathUtils.clamp(0.3 + 0.5 * edge + 0.2 * top.fatigue, 0.06, 0.8)) {
        g.pos = g.pos === 'mount' ? 'side' : 'guard';
        g.quietSince = now;
        bottom.say('вернул гард');
      } else if (pick === 'sweep' && this.rng() < THREE.MathUtils.clamp(0.18 + 0.5 * edge, 0.04, 0.7)) {
        // Over: the bottom man comes up on top.
        g.top = bottom;
        g.bottom = top;
        // The man who was on top rolls onto his back where he knelt, head the other way.
        v(top.rag.pelvis.body.translation(), g.at).setY(0);
        g.dir.negate();
        this.settle();
        g.pos = g.pos === 'guard' ? 'mount' : 'guard';
        g.quietSince = now;
        g.strike = null;
        bottom.say('перевернул');
        this.moment('ПЕРЕВОРОТ!', top);
      } else if (pick === 'up' && this.rng() < THREE.MathUtils.clamp(0.22 + 0.4 * edge + 0.2 * top.fatigue, 0.05, 0.75)) {
        this.endGrapple('встал');
      } else if (pick === 'sub' && this.rng() < 0.5 + 0.4 * edge) {
        g.sub = { by: bottom, kind: this.rng() < 0.5 ? 'triangle' : 'armbar', p: 0, nextEscape: now + 0.5 / top.mind };
        bottom.say(g.sub.kind === 'triangle' ? 'треугольник' : 'рычаг из гарда');
      }
    }
  }

  private weighted(opts: [string, number][]): string {
    const total = opts.reduce((a, [, w]) => a + w, 0);
    let r = this.rng() * total;
    for (const [k, w] of opts) {
      r -= w;
      if (r <= 0) return k;
    }
    return opts[opts.length - 1][0];
  }

  /** A strike from the top position lands on the man below. */
  private groundHit(att: Fighter, def: Fighter, k: number, pos: GroundPos): void {
    const zone = this.rng() < 0.75 ? 'head' : 'body';
    const posK = pos === 'mount' ? 1.25 : pos === 'side' ? 1 : 0.7;
    const dmg = 5 * Math.sqrt(att.p.strength) * (0.7 + 0.5 * att.tech) * (0.7 + 0.6 * this.rng()) * posK * k * (1 - 0.3 * att.fatigue);
    const move = MOVE_BY_ID.overhand;
    this.hurt(def, move, zone, dmg, k < 0.5, k < 0.5);
    def.flash = false;
    const part = def.rag.byName[zone === 'head' ? 'head' : 'chest'];
    part.body.applyImpulse({ x: 0, y: -part.mass * 1.5 * k, z: 0 }, true);
    if (zone === 'head' && k >= 0.5) def.snapHeadW = this.t + 0.15 / def.body;
    att.hits++;
    if (k >= 0.5) this.lastHitW = this.t;
    this.grapple!.quietSince = this.t;
    const at = v(part.body.translation(), new THREE.Vector3());
    this.events.push({ type: 'hit', pos: at, power: dmg * 0.3, blocked: k < 0.5, dmg, target: def, fromBehind: false, zone: ZONE_NAME[zone], stone: def.has('stone'), part: part.name });
    if (def.out && !this.winner) {
      this.winner = att;
      def.koReason ||= 'нокаут в партере';
      this.endGrapple('');
    }
  }

  /** The bell: score the round, then a break (the view resumes with nextRound) or the decision. */
  private endRound(): void {
    const d = this.roundDealt;
    const k = this.roundDowns;
    // Ten-point must: the better round gets 10, the other 9; each knockdown costs a point more.
    let a = 10;
    let b = 10;
    if (d[0] > d[1] * 1.08) b = 9;
    else if (d[1] > d[0] * 1.08) a = 9;
    a -= k[0];
    b -= k[1];
    this.cards.push([Math.max(6, a), Math.max(6, b)]);
    this.roundDealt = [0, 0];
    this.roundDowns = [0, 0];
    this.events.push({ type: 'bell', round: this.round });
    if (this.round >= this.rules.rounds) {
      const [ta, tb] = this.score();
      const [fa, fb] = this.fighters;
      if (ta !== tb) {
        const w = ta > tb ? fa : fb;
        this.winner = w;
        w.enemy.koReason = `решение судей ${Math.max(ta, tb)}–${Math.min(ta, tb)}`;
      } else {
        this.draw = true;
      }
      return;
    }
    this.betweenRounds = true;
  }

  /** A fight without rounds ran out of time (user: endless fights took too long): whoever did
   * more wins, as judges would see it; a dead heat is a draw. */
  private timeUp(): void {
    const [da, db] = this.roundDealt;
    const [fa, fb] = this.fighters;
    // No draw (user: the fight must end): the one who took more gives up and goes; a dead heat
    // goes by clean hits, then by who is fresher.
    const w = Math.abs(da - db) > 0.02 * Math.max(da, db, 1) ? (da > db ? fa : fb)
      : fa.hits !== fb.hits ? (fa.hits > fb.hits ? fa : fb) : fa.stamina >= fb.stamina ? fa : fb;
    this.winner = w;
    this.retreat = true;
    // Fighter 0 is ours in the career: he slips away himself; the other one was beaten off.
    w.enemy.koReason = w.enemy === fa ? 'сам смотался — поражение' : 'избит — ретировался';
  }
  /** The fight ended by time without rounds: the loser left (not a knockout). */
  retreat = false;

  /** Totals on the judges' cards. */
  score(): [number, number] {
    return this.cards.reduce<[number, number]>((s, [a, b]) => [s[0] + a, s[1] + b], [0, 0]);
  }

  /** After the break: the corner has done what it can. */
  nextRound(): void {
    for (const f of this.fighters) {
      if (f.state === 'down' && !f.out) f.downLeft = Math.min(f.downLeft, 0.3);
      f.daze *= 0.35;
      f.bodyHurt *= 0.85;
      // A chopped leg does not come back in a minute's rest.
      for (const l of Object.keys(f.limbDmg) as Limb[]) f.limbDmg[l] *= l === 'lLeg' || l === 'rLeg' ? 0.9 : 0.85;
      f.stamina = 1 - 0.5 * f.bodyHurt - 0.35 * f.wear;
      f.action = null;
      f.combo = null;
      f.initiativeW = 0;
      // The corner's word for the new round is heard at once.
      f.nextPlanW = 0;
    }
    this.round++;
    this.roundT = 0;
    this.betweenRounds = false;
  }

  /**
   * What a blow does to his condition. A blow to the head shakes his
   * consciousness by how hard it is against how much his chin takes right now:
   * blows he did not see and blows that turn the head (hooks, uppercuts, round
   * kicks, knees, elbows) shake far more. One blow beyond what he can take puts
   * him out; a bit less drops him (a knockdown). Blows to the body take his
   * wind and can fold him a moment later (the liver). An arm or a leg never
   * knocks a man out; they suffer on their own (see limbDmg).
   */
  hurt(def: Fighter, m: Move, zone: string, dmg: number, blocked: boolean, seen: boolean): void {
    // In the lab nobody gets hurt: the blow is only written down.
    if (this.lab && !this.lab.hurts) {
      this.labHits.push({ move: m.id, zone, dmg, blocked, t: this.t });
      return;
    }
    const stone = def.has('stone') ? 2 : 1;
    // Judges count clean, effective blows: the head most, the body next, arms barely.
    this.roundDealt[1 - def.team] += blocked ? 0.1 * dmg : dmg * (zone === 'head' ? 1.3 : zone === 'arm' ? 0.25 : 1);
    const size = Math.sqrt(def.mass / 78);
    def.stamina -= (dmg * (blocked ? 0.005 : zone === 'body' ? 0.022 : 0.007)) / Math.sqrt(def.cardio);
    if (blocked) return;
    if (zone === 'body') def.guardLow = Math.min(1, def.guardLow + 0.3);
    if (def.p.dive && (zone === 'head' || zone === 'body')) def.out = true;
    if (zone === 'head') def.guardHigh = Math.min(1, def.guardHigh + 0.25);
    if (zone === 'head') {
      const turning = m.path === 'hook' || m.path === 'upper' || m.path === 'over' || m.path === 'swing' || m.path === 'round' || /Knee|Elbow/.test(m.limb);
      // A blow he saw coming meets a tucked chin and a braced neck, the more so the better he is trained.
      const shock = dmg * (turning ? 1.25 : 1) * (seen ? 1 - 0.35 * def.tech : 1.45);
      const chin = 23 * size * def.style.chin * Math.pow(def.tough, 0.65) * stone * (1 - 0.55 * def.daze) * (1 - 0.45 * def.trauma) * (0.8 + 0.2 * Math.max(0, def.stamina));
      const r = shock / chin;
      def.daze = Math.min(1, def.daze + 0.75 * r);
      def.trauma = Math.min(1, def.trauma + shock / (450 * size * stone * (def.tough > 1 ? def.tough * 2.5 : 1)));
      if (r > 0.95 && this.rng() < THREE.MathUtils.smoothstep(r, 0.95, 1.4)) def.out = true;
      else if (r > 0.6 && this.rng() < THREE.MathUtils.smoothstep(r, 0.6, 1)) def.flash = true;
    } else if (zone === 'body') {
      def.bodyHurt = Math.min(1, def.bodyHurt + dmg / (55 * size * stone * def.tough));
      // The liver: a hard blow to the body, worse on a body already hurt, folds him a moment later.
      const r = (dmg / (11 * size * stone * Math.sqrt(def.tough))) * (0.6 + 0.8 * def.bodyHurt) * (seen ? 1 : 1.3);
      if (def.liverW === 0 && r > 1 && this.rng() < THREE.MathUtils.smoothstep(r, 1, 1.6)) def.liverW = this.t + (0.3 + 0.4 * this.rng()) / def.body;
    }
    // How he shows it: shaking off a hard one, holding the ribs, or a nod that it did not hurt.
    if (!def.out && !def.flash && def.state === 'ok') {
      const hard = dmg / (9 * size * Math.sqrt(def.tough));
      if (zone === 'head' && hard > 0.9) this.gesture(def, 'shake', 0.7, 0.35 / def.body);
      else if (zone === 'body' && hard > 0.45 && !def.liverW) this.gesture(def, 'hold', 1.1, 0.15 / def.body);
      else if (zone === 'head' && hard < 0.3 && this.rng() < 0.12 + 0.2 * def.p.aggression) this.gesture(def, 'nod', 0.8, 0.4 / def.body);
    }
    if (zone !== 'arm' && def.daze > 0.5) {
      // Hurt and not answering: the referee steps in.
      def.cleanTaken = def.cleanTaken.filter((t) => this.t - t < 3);
      def.cleanTaken.push(this.t);
      if (def.cleanTaken.length >= 4 && this.t - def.lastAttackW > 3) this.stop(def, 'остановка боя: не защищался');
    }
  }

  /** The referee stops the fight. */
  private stop(f: Fighter, why: string): void {
    f.out = true;
    f.koReason = why;
    if (f.state === 'down') f.state = 'ko';
  }

  /** Condition between blows: the head clears with time and breath, the body slowly. */
  private recover(f: Fighter, dl: number): void {
    const resting = f.state === 'down' ? 1.6 : f.action?.kind === 'attack' ? 0.6 : 1;
    const regen = f.has('regen') ? 3 : 1;
    if (!f.out) f.daze = Math.max(0, f.daze - dl * (0.035 + 0.1 * Math.max(0, f.stamina)) * (1 - 0.5 * f.trauma) * resting * regen * (heeding(f, this.t) === 'back' && f.shout!.good ? 1.8 : 1));
    f.bodyHurt = Math.max(0, f.bodyHurt - dl * 0.004 * regen);
    // Arms shake off blocked kicks; a chopped leg stays chopped.
    if (f.tough > 1) for (const l of Object.keys(f.limbDmg) as Limb[]) f.limbDmg[l] = Math.max(0, f.limbDmg[l] - (l === 'lLeg' || l === 'rLeg' ? 0.03 : 0.35) * dl);
    // In a long fight the tiredness builds: work and damage wear him down round by round.
    if (this.rules.roundLen && f.state === 'ok') f.wear = Math.min(1, f.wear + dl * (this.rules.clock ?? 1) * (0.0003 + 0.0005 * (1 - Math.max(0, f.stamina)) + 0.0005 * f.daze));
    f.stamina = Math.min(f.stamina, 1 - 0.5 * f.bodyHurt - 0.35 * f.wear);
    f.dazed = f.daze > 0.42;
    // A summary number for the plans and the training score: 100 fresh, 0 out.
    f.hp = f.out ? 0 : 100 * (1 - Math.min(1, Math.max(0.9 * f.daze, 0.4 * f.trauma + 0.35 * f.bodyHurt + 0.25 * f.daze)));
    if (f.liverW && this.t >= f.liverW) {
      f.liverW = 0;
      if (f.state === 'ok') {
        f.stamina = 0;
        f.knockdowns++;
        this.roundDowns[f.team]++;
        this.knockDown(f, 'печень!', 'fold');
        f.downLeft += 2.5;
        this.events.push({ type: 'liver', pos: f.pos.clone().setY(0.9 * f.scale), target: f });
        if ((this.rules.roundLen ? this.roundDowns[f.team] : f.knockdowns) >= 3) {
          this.stop(f, 'три нокдауна');
          f.state = 'ko';
          if (!this.winner) this.winner = f.enemy;
        }
      }
    }
  }

  private regenerate(f: Fighter, dl: number): void {
    f.trauma = Math.max(0, f.trauma - 0.01 * dl);
    for (const l of Object.keys(f.limbDmg) as Limb[]) {
      f.limbDmg[l] = Math.max(0, f.limbDmg[l] - 3 * dl);
      if (f.broken[l] && f.limbDmg[l] < f.limbLimit * 0.4) {
        f.broken[l] = false;
        f.say(`${LIMB_NAME[l]} срослась`);
      }
    }
  }

  private postStep(f: Fighter, h: number): void {
    const pb = f.rag.pelvis.body;
    const p = pb.translation();
    const vel = pb.linvel();
    f.pos.set(p.x, 0, p.z);
    f.groundSpeed = Math.hypot(vel.x, vel.z);
    f.walkPhase += f.groundSpeed * h * (3.2 / f.scale);

    if (f.state !== 'ok') {
      // Chest facing up or down decides how he lies and how he tries to get up.
      f.faceUp = tmpA.set(0, 0, 1).applyQuaternion(q(f.rag.byName.chest.body.rotation(), tmpQ)).y;
    }
    if (f.state !== 'ok' && f.prevVy < -4 && vel.y > f.prevVy + 3) {
      this.events.push({ type: 'land', pos: f.pos.clone(), power: -f.prevVy * f.scale });
    }
    f.prevVy = vel.y;

    // Thrown out of a raised ring onto the floor below, or off a roof: the fight is over.
    const fellOut = this.map.outside === 'ground' && p.y < this.map.floorY - 0.7 && room(this.map, p.x, p.z, { x: 0, z: 0 }) < -0.2;
    // In a bout a fall through the ropes is not the end: the referee brings him back in.
    if (fellOut && this.rules.roundLen && !f.out) {
      this.backInside(f);
      return;
    }
    // Caught behind the ropes on the apron (or tangled in them): the referee pulls him back in.
    if (this.map.edge === 'ropes' && !f.out && !this.grapple && p.y > this.map.floorY - 0.7) {
      const r = room(this.map, p.x, p.z, { x: 0, z: 0 });
      f.apronT = r < -0.05 ? f.apronT + h : 0;
      if (f.apronT > 1.2) {
        f.apronT = 0;
        this.backInside(f, false);
        return;
      }
    }
    if ((p.y < -2 || fellOut) && !f.out && f.state !== 'ko' && this.rules.held && f.heldN < this.rules.held[f.team]) {
      f.heldN++;
      this.backInside(f);
      this.moment('СВОИ ДЕРЖАТ!', f);
      return;
    }
    if ((p.y < -2 || fellOut) && !f.out) {
      f.out = true;
      this.knockDown(f, '');
      if (!this.winner) {
        this.winner = f.enemy;
        f.koReason = this.map.id === 'ring' ? 'вылетел с ринга' : this.map.id === 'roof' ? 'упал с крыши' : this.map.id === 'sky' ? 'улетел за край' : this.map.id === 'cage' ? 'вылетел из клетки' : 'вылетел с арены';
        f.say(f.koReason);
      }
      return;
    }

    if (f.state === 'ok' && f.action?.kind !== 'getup') {
      // Balance over the feet: losing it lets the body tip over for real.
      f.balanceErr = measureBalance(f, tmpB.copy(f.self).multiplyScalar(f.body).setY(0));
      const s = f.scale;
      // On one leg in a kick the body leans to counter the leg: judged more leniently,
      // the planted foot grips and the trunk is held, as a trained kicker does.
      const ka = f.action;
      const kicking = (ka?.kind === 'attack' && FOOT_OF_STRIKER[ka.move!.limb] !== undefined) || ka?.kind === 'check';
      let want = kicking
        ? 1 - THREE.MathUtils.smoothstep(f.balanceErr, (0.2 + 0.15 * f.tech) * s, (0.65 + 0.3 * f.tech) * s)
        : 1 - THREE.MathUtils.smoothstep(f.balanceErr, 0.12 * s, 0.5 * s);
      if (this.t < f.wobbleUntilW) want = Math.min(want, 0.12);
      else if (this.t < f.dashGraceW) want = 1;
      // A moment off balance (during a step) is nothing; staying off it tips you over.
      const rate = (want < f.stability ? (this.t < f.wobbleUntilW ? 25 : 3) : 4) * h * f.body;
      f.stability += THREE.MathUtils.clamp(want - f.stability, -rate, rate);
      // A kick is a planned trip onto one leg: the swinging leg's speed throws the measured
      // balance far off, but a kicker who was not hit keeps his trunk held through it.
      if (kicking && this.t >= f.wobbleUntilW && this.t >= f.caughtUntilW && !ka!.overcommit) f.stability = Math.max(f.stability, 0.7 + 0.25 * f.tech);
      if (f.stability < 0.5 && f.thought !== 'теряю равновесие' && this.rng() < 0.02) f.say('теряю равновесие');
      // Thrown off balance on one leg: abandon the kick and put the foot down to catch himself.
      const a = f.action;
      if (a?.kind === 'attack' && FOOT_OF_STRIKER[a.move!.limb] !== undefined && this.t >= f.caughtUntilW && f.balanceErr > (a.move!.path === 'round' ? 0.75 : 0.55) * s && f.stability < 0.5 &&
          // A round kick already swinging is put down halfway only if he is really going over.
          !(a.move!.path === 'round' && a.t / a.dur > a.move!.active[0] * 0.6 && f.balanceErr < 0.95 * s)) {
        f.action = null;
        f.combo = null;
        f.comboLeft = 0;
        f.say('ставлю ногу');
      }
    }
    if (f.state === 'ok' && f.action?.kind !== 'getup') {
      // Physical loss of balance: the pelvis tips over or sinks to the floor.
      const up = tmpA.copy(UP).applyQuaternion(q(pb.rotation(), tmpQ));
      const low = p.y < PELVIS_Y * f.scale * 0.45;
      // A round kick turns the hips over on purpose: only far beyond that is a fall.
      const kick = f.action?.kind === 'attack' && FOOT_OF_STRIKER[f.action.move!.limb] !== undefined;
      if (up.y < (kick ? 0.15 : 0.45) || low) f.topple += h * f.body;
      else f.topple = Math.max(0, f.topple - h * f.body);
      if (f.topple > 0.12) this.knockDown(f, 'потерял равновесие');
    }

    this.checkStrike(f, h);
  }

  private runAction(f: Fighter, dl: number): void {
    const a = f.action;
    if (!a) return;
    a.t += dl;
    if (a.landed && a.kind === 'attack' && a.t > a.dur * a.move!.active[1]) a.t += dl * 0.6;
    const u = a.t / a.dur;
    const fwd = f.forward(tmpB);
    switch (a.kind) {
      case 'attack': {
        const m = a.move!;
        if (this.t < f.caughtUntilW) {
          // Leg held: hopping on the other one, the kick frozen where it was caught.
          a.t -= dl;
          f.self.multiplyScalar(0.5);
          break;
        }
        if (a.feint && u >= m.active[0] * 0.55) {
          // Pull the feint out and look for the reaction.
          f.action = null;
          f.comboLeft = 0;
          f.baitUntilW = this.t + 0.45 / f.mind;
          return;
        }
        if (u < m.active[0]) f.self.copy(fwd).multiplyScalar(a.lunge / (a.dur * m.active[0]));
        else f.self.multiplyScalar(Math.max(0, 1 - 20 * dl));
        const [a0, a1] = m.active;
        // Flying knee: jump off the floor into it.
        if (m.id === 'flyknee' && !a.missChecked && u >= a0 * 0.6 && !a.jumped) {
          a.jumped = true;
          const pel = f.rag.pelvis.body;
          pel.applyImpulse({ x: fwd.x * f.mass * 1.2, y: f.mass * 2.6 * Math.sqrt(f.scale), z: fwd.z * f.mass * 1.2 }, true);
          f.dashGraceW = this.t + 0.7 / f.body;
        }
        // A punching hand leaves its side of the head open until it is back in the guard.
        if (m.limb.endsWith('Hand') && u >= a0 * 0.8 && !a.feint) {
          f.openSide = m.limb[0] as 'l' | 'r';
          f.openUntilW = this.t + ((1 - u) * a.dur + 0.2) / f.body;
        }
        const heavy = Math.min(1.5, m.power / 1.6);
        // Weight transfer: the body travels a little with the blow.
        if (u >= a0 * 0.7 && u < a1) {
          const want = 0.7 * heavy * Math.sqrt(f.scale) * Math.sin((Math.PI * (u - a0 * 0.7)) / (a1 - a0 * 0.7));
          const along = f.self.dot(fwd);
          if (along < want) f.self.addScaledVector(fwd, want - along);
        }
        // A miss with weight behind it carries the body past the target and is slow to recover.
        if (u >= a1 && !a.missChecked && !a.feint) {
          a.missChecked = true;
          if (!a.hitDone) {
            f.stamina -= 0.006 * m.power;
            const k = THREE.MathUtils.clamp((m.power - 1.3) / 1.4, 0, 1) * (1.2 - 0.6 * f.tech) + (m.style === 'wild' ? 0.25 : 0);
            if (k > 0.15) {
              a.overcommit = Math.min(1, k);
              f.stamina -= 0.03 * a.overcommit;
              // He fell short with everything behind it: the other man may wave him in.
              const e = f.enemy;
              if (e.state === 'ok' && this.rng() < 0.08 + 0.2 * e.p.aggression) this.gesture(e, 'beckon', 1, 0.5 / e.body);
              f.stability = Math.min(f.stability, 1 - 0.45 * a.overcommit);
              // A planned combination goes on from the overshoot; an improvised one stops.
              if (a.overcommit > 0.45 && !f.script) f.comboLeft = 0;
              f.say(`провалился после промаха: ${m.name}`);
            }
          }
        }
        if (a.overcommit > 0 && u >= a1) {
          a.t -= dl * (1 - 1 / (1 + 0.9 * a.overcommit));
          const carry = 1 - (u - a1) / (1 - a1);
          // A missed punch carries the body forward; a missed kick mostly turns him round
          // on the standing foot, and nobody is carried through the other man.
          const room = f.pos.distanceTo(f.enemy.pos) - (f.radius + f.enemy.radius + 0.15 * f.scale);
          const ahead = (/Foot$/.test(m.limb) ? 0.25 : 1) * (room > 0 ? Math.min(1, room / (0.3 * f.scale)) : 0);
          f.self.copy(fwd).multiplyScalar(0.9 * a.overcommit * Math.sqrt(f.scale) * Math.max(0, carry) * ahead);
        }
        // A kick reaches only as far as the leg from the hip: the kicker skips in on the
        // standing foot and turns the hip over until the target is within the leg's length.
        const kickSide = m.limb === 'lFoot' ? 'lThigh' : m.limb === 'rFoot' ? 'rThigh' : null;
        if (kickSide && m.path && u > m.active[0] * 0.35 && u < m.active[1]) {
          const hip = v(f.rag.byName[kickSide].body.translation(), tmpA);
          const aim = aimPointOf(f, a, tmpC);
          // Round kicks come from the side: what counts is how far off the target is
          // across the floor; the hip turning over and the trunk leaning away give the height.
          const round = m.path === 'round' || m.path === 'low';
          const dy = Math.max(0, aim.y - hip.y - 0.15 * f.scale);
          const across = Math.sqrt(Math.max(0.04 * f.scale * f.scale, (0.92 * f.scale) ** 2 - dy * dy));
          const short = round ? Math.hypot(aim.x - hip.x, aim.z - hip.z) - Math.min(0.74 * f.scale, across) : hip.distanceTo(aim) - 0.8 * f.scale;
          const room = f.pos.distanceTo(f.enemy.pos) - (f.radius + f.enemy.radius + 0.1 * f.scale);
          if (short > 0 && room > 0) {
            const left = Math.max(0.05, (m.active[0] + (m.active[1] - m.active[0]) * 0.4 - u) * a.dur);
            const toward = tmpA.subVectors(f.enemy.pos, f.pos).setY(0).normalize();
            f.self.copy(toward).multiplyScalar(Math.min(Math.min(short, room) / left, f.stride * 2.2));
          }
        }
        break;
      }
      case 'dash': {
        // A dash at the enemy stops short of him instead of ramming him.
        const to = tmpA.subVectors(f.enemy.pos, f.pos).setY(0);
        const gap = f.radius + f.enemy.radius + 0.35 * f.scale;
        if (u < 0.8 && to.dot(a.dir!) > 0 && to.length() < gap + f.groundSpeed * 0.06) a.t = Math.max(a.t, a.dur * 0.8);
        f.dashGraceW = this.t + 0.3 / f.body;
        if (a.t / a.dur < 0.8) f.self.copy(a.dir).multiplyScalar(f.stride * 5);
        else f.self.multiplyScalar(Math.max(0, 1 - 25 * dl));
        break;
      }
      case 'slam':
        f.self.multiplyScalar(Math.max(0, 1 - 15 * dl));
        if (!a.hitDone && u >= 0.55) {
          a.hitDone = true;
          this.shockwave(f);
        }
        break;
      case 'dodge':
        f.lastDodgeW = this.t;
        // The feet follow the head a little; a step out moves the whole body.
        if (a.t >= (a.delayT ?? 0) && a.t < (a.delayT ?? 0) + (a.reachT ?? a.dur * 0.7)) f.self.copy(a.dir).multiplyScalar((a.pose === 'dodgeBack' ? 3.4 : a.lean ? 2.4 : 1.6) * Math.sqrt(f.scale));
        else f.self.multiplyScalar(Math.max(0, 1 - 20 * dl));
        break;
      case 'block':
        break;
      case 'shoot': {
        // Level change and a drive at the hips; the body is carried, balance is not judged.
        f.dashGraceW = this.t + 0.2 / f.body;
        const toward = tmpA.subVectors(f.enemy.pos, f.pos).setY(0).normalize();
        if (u < 0.6) f.self.copy(toward).multiplyScalar(3.4 * Math.sqrt(f.scale));
        else f.self.multiplyScalar(Math.max(0, 1 - 12 * dl));
        if (!a.hitDone && u >= 0.55) {
          a.hitDone = true;
          this.shootLands(f);
        }
        break;
      }
      case 'sprawl': {
        f.dashGraceW = this.t + 0.2 / f.body;
        const away = tmpA.subVectors(f.pos, f.enemy.pos).setY(0).normalize();
        if (u < 0.4) f.self.copy(away).multiplyScalar(1.4 * Math.sqrt(f.scale));
        else f.self.multiplyScalar(Math.max(0, 1 - 15 * dl));
        break;
      }
      case 'sweep': {
        f.self.multiplyScalar(Math.max(0, 1 - 15 * dl));
        const e = f.enemy;
        if (!a.hitDone && u >= 0.6) {
          a.hitDone = true;
          if (this.t < e.caughtUntilW && e.state === 'ok') {
            e.caughtUntilW = 0;
            const away = tmpA.subVectors(e.pos, f.pos).setY(0).normalize();
            const pel = e.rag.pelvis.body;
            pel.applyImpulse({ x: away.x * e.mass * 1.2, y: e.mass * 0.6, z: away.z * e.mass * 1.2 }, true);
            this.knockDown(e, 'подсекли пойманную ногу', 'back');
            f.say('подсечка');
          }
        }
        break;
      }
      default:
        f.self.multiplyScalar(Math.max(0, 1 - 15 * dl));
    }
    // Leaned back out of his blow: fire back while he is still missing.
    if (a.kind === 'dodge' && a.counterAt !== undefined && a.t >= a.counterAt) {
      // Not while his blow is still in the air: coming forward out of the lean walks the
      // head back into it (quick minds were knocked out like this).
      const ea = f.enemy.action;
      const live = ea?.kind === 'attack' && !ea.feint && !ea.hitDone && ea.t < ea.dur * ea.move!.active[1] + 0.03;
      if (!live || a.t >= a.dur - 0.03) {
        a.counterAt = undefined;
        if (!live && f.enemy.state === 'ok' && this.counterFromDodge(f)) return;
      }
    }
    // Combinations flow: the next blow starts while the last one is coming back.
    if (a.kind === 'attack' && u >= 0.72 && f.comboLeft > 0 && f.enemy.state === 'ok') {
      // A combination of his own (built in the lab) goes in its order.
      const step = f.script?.steps[f.script.i];
      if (step) {
        f.script!.i++;
        f.comboLeft--;
        const m = MOVE_BY_ID[step.move];
        if (f.canUse(m) && this.footReady(f, m)) {
          // Steps in as far as the blow needs, like the first blow of an entry.
          const dist = tmpA.subVectors(f.enemy.pos, f.pos).setY(0).length();
          const room = Math.max(0, dist - f.radius - f.enemy.radius - 0.1);
          const lunge = m.lunge < 0 ? m.lunge * f.scale : Math.min(Math.max(m.lunge * f.scale, dist - this.attackRange(f, m) * 0.85 + 0.05), room);
          this.startAction(f, 'attack', { move: m, zone: m.zones.includes(step.zone) ? step.zone : m.zones[0], reply: a.reply, lunge });
          f.say(`и ${m.name}`);
          return;
        }
        f.comboLeft = 0;
        f.script = null;
      }
      const next = f.script ? null : this.nextInCombo(f, a);
      f.comboLeft--;
      if (next) {
        const zone = a.zone === 'body' ? (this.rng() < 0.75 ? 'head' : 'body') : this.rng() < f.style.bodyLove ? 'body' : 'head';
        this.startAction(f, 'attack', { move: next, zone: next.path ? zone : 'body', reply: a.reply });
        f.say(`и ${next.name}${zone === 'body' && next.path ? ' в корпус' : ''}`);
        return;
      }
      f.comboLeft = 0;
    }
    if (a.t >= a.dur) {
      f.action = null;
      if (f.staggerAfter > 0) {
        const d = f.staggerAfter;
        f.staggerAfter = 0;
        this.startAction(f, 'stagger', { dur: d });
        return;
      }
      // A trained fighter does not stay in the pocket after striking.
      if (a.kind === 'attack' && ((globalThis as { __oldRange?: boolean }).__oldRange ? f.tech + 0.5 * (1 - f.p.aggression) > 0.45 : !f.enemy.dazed)) {
        f.exitUntilW = this.t + (0.35 + 0.45 * f.tech) / f.body;
        if (this.rng() < f.tech * 0.6) {
          // Step off the line at an angle rather than straight back.
          f.circleDir = this.rng() < 0.5 ? -1 : 1;
          f.circleSpeed = 0.6;
          f.nextCircleW = this.t + 0.4 / f.mind;
        }
      }
    }
  }

  private nextInCombo(f: Fighter, a: Action): Move | null {
    const opts = (FOLLOW[a.move!.id] ?? [])
      .map(([id, w]) => [MOVE_BY_ID[id], w] as const)
      .filter(([m]) => f.canUse(m) && f.weightOf(m) > 0 && this.footReady(f, m));
    if (!opts.length) return null;
    const dist = tmpA.subVectors(f.enemy.pos, f.pos).setY(0).length();
    const reach = opts.filter(([m]) => dist <= this.attackRange(f, m) + 0.4 * f.scale);
    if (!reach.length) return null;
    // The next blow of a combination also reads what the last one did to him.
    const read = readOpponent(f, f.enemy, this.t);
    const weighted = reach.map(([m, w]) => [m, w * fitOf(f, m, read, this.attackRange(f, m)).k] as const);
    const total = weighted.reduce((s2, [, w]) => s2 + w, 0);
    let r = this.rng() * total;
    for (const [m, w] of weighted) {
      r -= w;
      if (r <= 0) return m;
    }
    return weighted[0][0];
  }

  /** Is this point on an arm well away from the trunk and the head? */
  private armAway(e: Fighter, at: THREE.Vector3): boolean {
    const chest = e.rag.byName.chest;
    const head = e.rag.byName.head;
    partPoint(chest, chest.hitA, armA);
    partPoint(chest, chest.hitB, armB);
    const toTrunk = segSegDist(at, at, armA, armB, armC) - chest.hitR;
    partPoint(head, head.hitA, armA);
    partPoint(head, head.hitB, armB);
    const toHead = segSegDist(at, at, armA, armB, armC) - head.hitR;
    return Math.min(toTrunk, toHead) > 0.12 * e.scale;
  }

  /** Did the striking fist or foot touch the enemy during the strike window? */
  private checkStrike(f: Fighter, h: number): void {
    const a = f.action;
    if (!a || a.kind !== 'attack' || a.hitDone || f.state !== 'ok') {
      f.strikeValid = false;
      return;
    }
    const m = a.move!;
    const st = STRIKERS[m.limb];
    const sp = f.rag.byName[st.part];
    // A round or low kick lands with the shin as much as with the foot.
    const pts = m.path === 'round' || m.path === 'low' ? SHIN_POINTS : [st.at];
    const cur = pts.map((p) => partPoint(sp, tmpQ2v.copy(p).multiplyScalar(f.scale), new THREE.Vector3()));
    if (!f.strikeValid || f.strikePrevs.length !== cur.length) {
      f.strikePrevs = cur;
      f.strikeValid = true;
      return;
    }
    const prevs = f.strikePrevs;
    f.strikePrevs = cur;
    const u = a.t / a.dur;
    if (u < m.active[0] - 0.1 || u > m.active[1] + 0.06) return;
    const e = f.enemy;
    if (e.state !== 'ok') return;

    const sr = st.r * f.scale * Math.sqrt(f.girth);
    let best: Part | null = null;
    let bestGap = 0.03 * f.scale;
    let P = cur[cur.length - 1];
    let prev = prevs[prevs.length - 1];
    for (let i = 0; i < cur.length; i++) {
      for (const ep of e.rag.parts) {
        partPoint(ep, ep.hitA, segA);
        partPoint(ep, ep.hitB, segB);
        const d = segSegDist(prevs[i], cur[i], segA, segB, closest) - (sr + ep.hitR);
        // An arm only takes the blow where it covers the body: the shoulder, or a guard held
        // against the face and ribs. A blow brushing an arm held out goes on past it.
        if (d < bestGap && ep.def.zone === 'arm' && this.armAway(e, closest)) continue;
        if (d < bestGap) {
          bestGap = d;
          best = ep;
          bestPoint.copy(closest);
          P = cur[i];
          prev = prevs[i];
        }
      }
    }
    if (!best) return;

    const vStrike = tmpA.subVectors(P, prev).divideScalar(h);
    const rel = vStrike.sub(v(best.body.linvel(), tmpB));
    const n = tmpB.subVectors(bestPoint, P);
    if (n.lengthSq() < 1e-8) n.copy(rel);
    n.normalize();
    const closing = rel.dot(n);
    if (closing < 1) return;
    a.hitDone = true;
    a.landed = true;
    this.resolveHit(f, e, m, best, closing, rel.clone().normalize(), bestPoint.clone(), a.id);
  }

  private resolveHit(att: Fighter, def: Fighter, m: Move, part: Part, closing: number, dir: THREE.Vector3, at: THREE.Vector3, actionId: number): void {
    const dirH = tmpC.subVectors(def.pos, att.pos).setY(0).normalize();
    const facingAtt = -def.forward(tmpB).dot(dirH);
    const fromBehind = facingAtt < -0.3;
    const zone = part.def.zone;
    const seen = def.handledThreat === actionId;
    const stone = def.has('stone');

    // Impulse: the fist (with the arm and body behind it) at its closing speed, multiplied by muscle.
    // A clean technique puts the body behind the blow; a wild swing is all arm either way.
    const mEff =
      2.5 * (att.mass / 78) * (LIMB_MASS[m.limb] ?? 1) * (m.style === 'clean' ? 0.65 + 0.35 * att.tech : 0.85);
    const J = mEff * closing * (0.6 + 0.8 * att.p.strength);
    const push = dir.clone().add(dirH).normalize();
    push.y += m.lift * 0.6;
    push.normalize().multiplyScalar(J);

    // Parry: the blow is turned aside and the attacker is left open.
    if (def.action?.kind === 'parry' && facingAtt > -0.2) {
      const sp = att.rag.byName[STRIKERS[m.limb].part].body;
      sp.applyImpulse({ x: -push.x * 0.5, y: Math.abs(push.y) * 0.3, z: -push.z * 0.5 }, true);
      att.combo = null;
      this.startAction(att, 'stagger', { dur: 0.55 });
      def.action = null;
      def.say('парировал!');
      att.say('парировали!');
      this.events.push({ type: 'parry', pos: at, target: def });
      return;
    }

    // Checked kick: his shin meets the knee and shin lifted in its way. The kicker's leg
    // takes it (bone on bone, the hard edge on the soft side), the checking leg a little.
    if (def.action?.kind === 'check' && (m.limb === 'lFoot' || m.limb === 'rFoot') && (m.path === 'low' || m.path === 'round') && zone !== 'head' && facingAtt > 0) {
      const ea = att.action!;
      ea.hitDone = true;
      const raw = (8.8 * Math.sqrt(J / 9) * Math.sqrt(m.power)) / Math.pow(att.mass / 78, 0.4);
      const kl: Limb = m.limb === 'lFoot' ? 'lLeg' : 'rLeg';
      const dl: Limb = def.action.leg === 1 ? 'rLeg' : 'lLeg';
      att.limbDmg[kl] += raw * CHECK_BACK * (0.8 + 0.4 * def.tech);
      def.limbDmg[dl] += raw * 0.2;
      att.stamina -= 0.03 / Math.sqrt(att.cardio);
      att.combo = null;
      att.comboLeft = 0;
      att.mem.oppReact.block++;
      att.checkedN++;
      att.buckleSide = kl === 'lLeg' ? 'l' : 'r';
      att.buckleK = Math.min(1, 0.4 + raw / 30 + 0.5 * att.lame(kl));
      att.buckleW = att.clock + 0.3 + 0.3 * att.buckleK;
      att.wobbleUntilW = Math.max(att.wobbleUntilW, this.t + 0.15 / att.body);
      def.say(`чек голенью: ${m.name}`);
      const lame = att.lame(kl);
      att.say(lame > 0.5 ? `отбил ${LIMB_NAME[kl] === 'левая нога' ? 'левую' : 'правую'} ногу, хромаю` : 'ударил в голень');
      if (raw > 9 || lame > 0.5) this.moment('ЧЕК ГОЛЕНЬЮ!', def);
      this.events.push({ type: 'hit', pos: at.clone(), power: raw * 0.25, blocked: true, dmg: raw * 0.5, target: att, fromBehind: false, zone: 'нога', stone: false, part: kl === 'lLeg' ? 'lShin' : 'rShin' });
      if (!att.broken[kl] && att.limbDmg[kl] > att.legBreak) {
        att.broken[kl] = true;
        this.events.push({ type: 'break', pos: at.clone(), target: att, limb: kl });
        att.action = null;
      }
      return;
    }

    // Caught kick: the leg is trapped under the arm and the standing leg is about to be swept.
    if (def.action?.kind === 'catch' && (m.limb === 'lFoot' || m.limb === 'rFoot') && zone !== 'head' && zone !== 'leg' && facingAtt > 0) {
      const ea = att.action!;
      ea.hitDone = true;
      att.caughtUntilW = this.t + 0.6 / def.body;
      att.combo = null;
      att.comboLeft = 0;
      att.mem.oppReact.parry++;
      def.action = null;
      this.startAction(def, 'sweep', { dur: 0.55 });
      def.say(`поймал ${m.name}!`);
      this.moment('ПОЙМАЛ НОГУ!', att);
      att.say('ногу поймали!');
      this.events.push({ type: 'catch', pos: at, target: def });
      return;
    }
    // A blow that only brushes the arm of a man slipping it is a graze, like a block.
    const grazed = def.action?.kind === 'dodge' && !def.action.into && zone === 'arm';
    const blocked = (def.action?.kind === 'block' && zone === 'arm' && facingAtt > 0) || grazed;
    if (blocked) {
      def.blockedSide = part.name[0] as 'l' | 'r';
      def.blockedW = this.t + 0.5 / def.body;
    }
    // Damage grows slower than the impulse, so a much faster fighter needs a few blows, not one.
    let dmg = (8.8 * Math.sqrt(J / 9) * part.def.dmg * Math.sqrt(m.power)) / Math.pow(def.mass / 78, 0.4);
    // A well placed blow lands on the point, a wild one spreads its force.
    dmg *= m.style === 'clean' ? 0.75 + 0.5 * att.tech : 0.85;
    dmg *= 1 + 0.15 * att.drill(m);
    // A shout from the corner: in time it makes his blows heavier, out of time he is open.
    dmg *= hitK(att, this.t) * openK(def, this.t);
    // A real striker hits harder and cleaner than his style's average, a poor one softer.
    dmg *= (0.8 + 0.4 * att.striking) / (0.8 + 0.4 * styleStriking(att.p.discipline));
    if (fromBehind) dmg *= 1.3;
    if (att.action?.shaken) dmg *= 0.6;
    // Dodging: the wrong way walks into the blow, the right way it only grazes.
    const dodge = def.action?.kind === 'dodge' ? def.action : null;
    let walkedIn = false;
    if (dodge?.into) {
      dmg *= 1.5;
      walkedIn = true;
    } else if (dodge) dmg *= 0.4;
    // A shove moves the man, it does not hurt him.
    if (m.id === 'shove') {
      dmg *= 0.2;
      push.multiplyScalar(2.2);
    }
    dmg *= 1 - 0.3 * att.fatigue;
    if (blocked) dmg *= 0.4;
    if (stone) {
      dmg *= 0.45;
      push.multiplyScalar(0.6);
    }
    this.hurt(def, m, zone, dmg, blocked, seen);
    // Highlights: the view slows down and names the moment.
    if (!blocked && zone !== 'arm') {
      if (walkedIn) this.moment('НАРВАЛСЯ!', def);
      else if (this.t - att.lastDodgeW < 0.9 && dmg > 4) this.moment('УКЛОН И КОНТРА!', def);
      else if (zone === 'head' && (m.id === 'headkick' || m.id === 'spinkick' || m.id === 'spinelbow' || m.id === 'flyknee') && dmg > 6)
        this.moment(m.id === 'headkick' ? 'ХАЙ-КИК!' : m.id === 'flyknee' ? 'КОЛЕНО В ПРЫЖКЕ!' : 'С РАЗВОРОТА!', def);
    }
    if (!blocked && !stone) {
      if (zone === 'head') def.snapHeadW = this.t + (0.1 + 0.012 * dmg) / def.body;
      if (zone === 'body' || dmg > 9) def.snapChestW = this.t + (0.08 + 0.008 * dmg) / def.body;
    }
    // Recoil: the head and trunk go with a blow that landed, in the way it came; a hard one
    // rocks him back a step.
    if (!blocked && (zone === 'head' || zone === 'body') && dmg > 2 && def.state === 'ok') {
      const k = Math.min(1, dmg / 14) * (stone ? 0.4 : 1);
      tmpA.copy(push).setY(0);
      if (tmpA.lengthSq() < 1e-8) tmpA.subVectors(def.pos, att.pos).setY(0);
      tmpA.normalize();
      const fw = def.forward(tmpB);
      def.recoilZ = tmpA.dot(fw);
      def.recoilX = tmpA.x * Math.cos(def.facing) - tmpA.z * Math.sin(def.facing);
      def.recoilY = Math.min(1, Math.max(0, m.lift * 2 + (m.path === 'upper' ? 0.6 : 0)));
      def.recoilK = Math.max(k, def.clock < def.recoilW ? def.recoilK * 0.6 : 0);
      def.recoilLen = 0.22 + 0.2 * k;
      def.recoilW = def.clock + def.recoilLen;
      def.recoilZone = zone;
      if (dmg > 7 && !def.feet[1].free && def.feet[1].t < 0 && def.action?.kind !== 'attack') {
        const ft = def.feet[1];
        ft.from.copy(ft.pos).setY(0);
        ft.to.copy(ft.from).addScaledVector(tmpA, (0.08 + 0.01 * dmg) * def.scale);
        ft.dur = 0.14;
        ft.t = 0;
      }
    }
    def.poise -= blocked ? dmg * 0.5 : dmg * (zone === 'head' ? 1.4 : 1);
    att.hits++;
    if (!blocked) {
      att.mem.hits[m.id] = (att.mem.hits[m.id] ?? 0) + 1;
      this.lastHitW = this.t;
    }
    if (!seen) att.mem.oppReact.none++;
    // The whole body moves at most a few m/s from one blow (more for real super strength),
    // and the momentum spreads through the trunk instead of tearing one limb away.
    const maxDv = 3 * Math.sqrt(Math.max(1, att.p.strength));
    const Jl = push.length();
    if (Jl > def.mass * maxDv) push.multiplyScalar((def.mass * maxDv) / Jl);
    const local = Math.min(1, (part.mass * 5) / Math.max(1e-6, push.length()));
    part.body.applyImpulseAtPoint(
      { x: push.x * local, y: push.y * local, z: push.z * local },
      { x: at.x, y: at.y, z: at.z },
      true,
    );
    if (local < 1) {
      const rest = push.multiplyScalar(1 - local);
      const chest = def.rag.byName.chest;
      const pel = def.rag.pelvis;
      const k = chest.mass / (chest.mass + pel.mass);
      chest.body.applyImpulse({ x: rest.x * k, y: rest.y * k, z: rest.z * k }, true);
      pel.body.applyImpulse({ x: rest.x * (1 - k), y: rest.y * (1 - k), z: rest.z * (1 - k) }, true);
    }

    // Limbs take damage of their own and can break; the head can be concussed.
    const limb = LIMB_OF_PART[part.name];
    if (limb) {
      // Kicks made for the legs (low kick, calf kick) chop at them harder than a stray blow.
      def.limbDmg[limb] += (dmg / part.def.dmg) * 0.5 * (m.path === 'low' ? LOW_K : 1);
      // A leg kick that lands takes the leg out from under him: the foot is knocked off its
      // spot and the knee gives, more the more the leg has already taken.
      if (!blocked && (limb === 'lLeg' || limb === 'rLeg') && def.state === 'ok' && !def.out) {
        const i = limb === 'lLeg' ? 0 : 1;
        const ft = def.feet[i];
        const lame = def.lame(limb);
        if (!ft.free) {
          ft.from.copy(ft.pos).setY(0);
          tmpA.copy(push).setY(0);
          if (tmpA.lengthSq() < 1e-8) tmpA.subVectors(def.pos, att.pos).setY(0);
          ft.to.copy(ft.from).addScaledVector(tmpA.normalize(), (0.12 + 0.02 * dmg + 0.2 * lame) * def.scale);
          ft.dur = 0.12;
          ft.t = 0;
        }
        def.buckleSide = limb === 'lLeg' ? 'l' : 'r';
        def.buckleK = Math.min(1, 0.35 + dmg / 25 + 0.6 * lame);
        def.buckleW = def.clock + 0.25 + 0.35 * def.buckleK;
        if (lame > 0.5) def.wobbleUntilW = Math.max(def.wobbleUntilW, this.t + 0.2 / def.body);
        // A heavy kick on a leg that is already gone drops him.
        if (lame > 0.45 && this.rng() < 0.12 + 0.5 * (lame - 0.45) + dmg / 80) def.poise = Math.min(def.poise, 0);
        if (lame > 0.35 && lame - THREE.MathUtils.smoothstep((def.limbDmg[limb] - (dmg / part.def.dmg) * 0.5 * (m.path === 'low' ? LOW_K : 1)) / def.legLimit, 0.15, 1.0) > 0.05)
          def.say(lame > 0.7 ? `${LIMB_NAME[limb]} почти не держит` : `хромаю на ${LIMB_NAME[limb] === 'левая нога' ? 'левую' : 'правую'}`);
      }
      if (!def.broken[limb] && def.limbDmg[limb] > (limb === 'lLeg' || limb === 'rLeg' ? def.legBreak : def.limbLimit)) {
        def.broken[limb] = true;
        this.events.push({ type: 'break', pos: at.clone(), target: def, limb });
        if (def.action?.kind === 'attack' && !def.canUse(def.action.move!)) def.action = null;
        if (def.combo && !def.canUse(def.combo)) def.combo = null;
      }
    }

    // A sweep takes the leg he stands on: down he goes, more surely if he was moving or kicking.
    if (m.id === 'sweep' && !blocked && zone === 'leg' && def.state === 'ok' && !def.out) {
      const busy = def.action?.kind === 'attack' || def.groundSpeed > 0.8 * def.stride ? 0.35 : 0;
      if (this.rng() < 0.4 + busy + 0.2 * att.tech) {
        this.knockDown(def, 'подсекли', 'back', side0(part.name));
        att.say('подсёк!');
      }
    }
    const sturdy = Math.sqrt(def.mass / 75) * (stone ? 1.6 : 1);
    const interrupted = !blocked && def.action?.kind === 'attack' && dmg > 3.5 * sturdy;
    const side: 'l' | 'r' = part.name.startsWith('l') ? 'l' : 'r';
    if (def.out) {
      this.knockDown(def, 'нокаут', zone === 'head' ? 'timber' : zone === 'body' ? 'fold' : zone === 'leg' ? 'buckle' : 'limp', side);
    } else if (def.flash && def.state === 'ok') {
      // Knockdown: dropped, not out. He will get up, a little more shaken.
      def.flash = false;
      this.moment('НОКДАУН!', def);
      def.knockdowns++;
      this.roundDowns[def.team]++;
      this.knockDown(def, 'нокдаун', this.rng() < 0.5 ? 'back' : 'buckle', side);
      if ((this.rules.roundLen ? this.roundDowns[def.team] : def.knockdowns) >= 3) this.stop(def, 'три нокдауна');
    } else if (def.poise <= 0 && zone === 'body' && !blocked) {
      def.poise = def.maxPoise * 0.5;
      this.knockDown(def, 'скрутило от удара в корпус', 'fold', side);
    } else if (def.poise <= 0 && zone === 'leg') {
      def.poise = def.maxPoise * 0.5;
      this.knockDown(def, 'подсекли ногу', 'buckle', side);
    } else if (def.poise <= 0) {
      // Legs buckle: for a moment he cannot hold himself up, the blow decides where he goes.
      def.poise = def.maxPoise * 0.5;
      def.wobbleUntilW = this.t + 0.45 / def.body;
      def.combo = null;
      def.action = null;
      def.say('ноги подкосились');
    } else if (!blocked && def.action?.kind === 'shoot' && dmg > 4) {
      // Met coming in: the shot dies there.
      def.action = null;
      this.startAction(def, 'stagger', { dur: (0.4 + dmg / 30) / sturdy });
      this.moment('ВСТРЕТИЛ КОЛЕНОМ!', def);
    } else if (!blocked && dmg > 3.5 * sturdy) {
      def.combo = null;
      def.comboLeft = 0;
      const da = def.action;
      const stagger = (0.2 + dmg / 50) / sturdy;
      if (da?.kind === 'attack' && !da.feint && !da.hitDone && da.t >= da.dur * da.move!.active[0] * 0.8) {
        // His own blow is already on its way: it goes on with what it has, then he reels.
        da.shaken = true;
        def.staggerAfter = stagger;
      } else {
        // Caught in the wind-up: the limb is not stopped dead, it swings on loose.
        if (da?.kind === 'attack') {
          def.looseLimb = da.move!.limb;
          def.looseUntilW = this.t + 0.35 / def.body;
        }
        this.startAction(def, 'stagger', { dur: stagger });
      }
    }

    def.flash = false;
    if (def.out && !this.winner) {
      this.winner = att;
      def.koReason ||= 'нокаут';
      def.say(def.koReason);
      att.combo = null;
    } else if (limb && def.broken[limb] && def.limbDmg[limb] - (dmg / part.def.dmg) * 0.5 <= def.limbLimit) {
      def.say(`сломана ${LIMB_NAME[limb]}`);
    } else if (def.dazed && zone === 'head') {
      def.say('поплыл');
    } else if (blocked) {
      def.say('держу блок');
    } else if (interrupted) {
      def.say('прервали!');
    } else if (!seen && def.state === 'ok') {
      def.say('?! не увидел');
    }

    this.events.push({
      type: 'hit', pos: at, power: (J / def.mass) * 4, blocked, dmg, target: def, fromBehind,
      zone: ZONE_NAME[zone], stone, part: part.name,
    });
  }

  /** Ground slam: throws everything around outward and up. */
  private shockwave(f: Fighter): void {
    const R = this.waveRadius(f);
    const k = Math.sqrt(f.p.strength);
    this.events.push({ type: 'wave', pos: f.pos.clone(), radius: R });
    const e = f.enemy;
    const dist = Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z);
    if (dist < R && e.state !== 'ko') {
      const fall = 1 - dist / R;
      const stone = e.has('stone');
      // Where things weigh less the same push would send him off the roof every time.
      const dv = (2.5 + 2.5 * k) * fall * (stone ? 0.6 : 1) * (this.rules.gravity === undefined ? 1 : 0.72);
      const out = tmpA.subVectors(e.pos, f.pos).setY(0).normalize();
      for (const p of e.rag.parts) {
        p.body.applyImpulse({ x: out.x * p.mass * dv * 0.8, y: p.mass * dv * 0.6, z: out.z * p.mass * dv * 0.8 }, true);
      }
      const dmg = 7 * k * fall * (stone ? 0.45 : 1);
      e.daze = Math.min(1, e.daze + dmg / 40);
      e.bodyHurt = Math.min(1, e.bodyHurt + dmg / 80);
      if (e.daze >= 1) e.out = true;
      this.events.push({
        type: 'hit', pos: e.pos.clone().setY(1), power: dv * 2, blocked: false, dmg, target: e,
        fromBehind: false, zone: 'волной', stone,
      });
      if (e.out && !this.winner) {
        this.winner = f;
        e.koReason = 'нокаут';
      }
      if (dv > 3 || e.out) this.knockDown(e, 'сбит волной', 'back');
    }
    for (const c of this.crates) {
      if (c.gone) continue;
      const cp = c.body.translation();
      const cd = Math.hypot(cp.x - f.pos.x, cp.z - f.pos.z);
      if (cd > R * 1.3) continue;
      const fall = 1 - cd / (R * 1.3);
      const dv = (3 + 3 * k) * fall;
      const m = c.body.mass();
      c.body.applyImpulse({ x: ((cp.x - f.pos.x) / Math.max(cd, 0.1)) * m * dv, y: m * dv * 0.7, z: ((cp.z - f.pos.z) / Math.max(cd, 0.1)) * m * dv }, true);
      c.body.applyTorqueImpulse({ x: (this.rng() - 0.5) * m * dv * 0.3, y: 0, z: (this.rng() - 0.5) * m * dv * 0.3 }, true);
    }
  }

  private onContact(h1: number, h2: number): void {
    const crate = this.crateByCollider.get(h1) ?? this.crateByCollider.get(h2);
    const fp = this.partByCollider.get(h1) ?? this.partByCollider.get(h2);
    if (!crate || !fp) return;
    const rel = v(crate.body.linvel(), tmpA).sub(v(fp.part.body.linvel(), tmpB)).length();
    if (rel < 3) return;
    this.events.push({ type: 'crash', pos: v(crate.body.translation()), power: rel });
    if (fp.f.state === 'down') fp.f.daze = Math.min(0.95, fp.f.daze + Math.min(0.1, rel * 0.01));
  }
}
