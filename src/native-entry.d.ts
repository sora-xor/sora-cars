declare module 'virtual:sora-cars-stock-entry' {
  export const available: boolean;
  export function freshSessionId(): string;
  export function entryError(error: unknown): string;
  export type RecoveryOperation = 'ExpireGameSessionV1' | 'ChallengeGameSessionV1' | 'CommitGameInputsV1'
    | 'RevealGameInputsV1' | 'AdvanceGameDeadlineV1';
  export interface RecoveryHint {
    operation?: RecoveryOperation; phase: string; revision: string; currentHeight: string; deadline: string;
    epoch: string; nextTick: number; dnfSlots: number[]; missingSlots: number[]; note: string;
    sessionId: string; stake: string; accounts: string[]; manifestHash: string;
    slot?: number; commitment?: string; controls?: number[];
  }
  export function readRecovery(pins: Deployment, sessionId: string, stake: string, signal: AbortSignal): Promise<RecoveryHint>;
  export type EntryOperation = RecoveryOperation | 'OpenGameSessionV1' | 'JoinGameSessionV1' | 'StartGameSessionV1' | 'CommitStockCheckpointV1';
  type State = import('./game/engine').RaceState;
  export interface Driver { account: string; inputKeyHex: string; car: number }
  export interface StockRace {
    network: string; sessionId: string; rosterHash: string; manifestHash: string;
    track: number; stake: string; players: Driver[];
    manifestBytes: Uint8Array; admissionBytes: Uint8Array;
  }
  export interface ExpectedGrid { track: number; capacity: number; stake: string; accounts?: string[] }
  export function readPlaying(pins: Deployment, sessionId: string, stake: string, signal: AbortSignal,
    fetchImpl?: typeof fetch, expectedGrid?: ExpectedGrid): Promise<StockRace>;
  export function checkpointFor(race: StockRace, replay: Uint8Array, state: State): { digest: Uint8Array };
  export function certificate(race: StockRace, replay: Uint8Array, state: State, signatures: Uint8Array[]): Uint8Array;
  export interface EntryTerms {
    operation: EntryOperation;
    sessionId: string;
    track: number;
    capacity: number;
    deadline: string;
    stake: string;
    car: number;
    maxFee: string;
    expectedGrid?: ExpectedGrid;
  }
  export interface EntryReview extends Omit<EntryTerms, 'car'> {
    network: string;
    manifestHash: string;
    xorAssetDefinition: string;
    count: number;
    revision?: string;
    car?: number;
    inputKeyDigestHex?: string;
    recovery?: RecoveryHint;
    terminal?: { tick:number; winners:number[]; players:Driver[] };
  }
  export interface EntryRequest {
    readonly review: Readonly<EntryReview>;
    submit(args: { onQr(uri: string): Promise<void>; onSigned(hash: string): void }): Promise<{ hash: string; admitted: boolean }>;
  }
  export interface Deployment { baseUrl: string; network: string; networkPrefix: number; xorAssetDefinition: string; connectTransport?: string }
  export function pairStockAccount(deployment: Deployment, options: {
    signal: AbortSignal; onQr(uri: string): Promise<void>;
  }): Promise<string>;
  export interface EntryHint { sessionId: string; stake: string; track?: number; capacity?: number; count?: number; deadline?: string }
  export function entryHints(deployment: Deployment, action: 'list' | 'height' | 'match', signal: AbortSignal, cursor?: string):
    Promise<{ currentHeight?: string; items: EntryHint[]; nextCursor?: string }>;
  export function prepareEntry(
    deployment: Deployment,
    terms: EntryTerms, options: {
      signal: AbortSignal; getGameplayKey(): Promise<Uint8Array>; checkpointFile?: Uint8Array;
      quotedCreationTimeMs?: number;
      recoveryRevision?: string; recoveryControls?: number[];
      unlockRecovery?(): ReturnType<typeof import('./chain/native-gameplay').gameplayKey>;
      replayRace(track: number, count: number, replay: Uint8Array): { state: State; winners: number[] };
    },
  ): Promise<EntryRequest>;
}
