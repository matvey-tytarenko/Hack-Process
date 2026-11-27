export type Role = 'operator' | 'hacker'
export type RoomStatus = 'waiting' | 'active'
export type Player = { id: string; slot: 'host' | 'guest'; name: string; role: Role | null; ready: boolean; connected: boolean; joinedAt: number }
export type Room = { code: string; hostId: string; status: RoomStatus; players: { host?: Player; guest?: Player }; kickedGuestId?: string; createdAt: number; mission: string }
export type Screen = 'menu' | 'lobby' | 'mission'
export type Gateway = 'ALPHA' | 'BETA' | 'GAMMA'
export type MissionPhase = 'awaiting_scan' | 'awaiting_operator' | 'awaiting_credentials' | 'unlocked' | 'failed'
export type MissionManual = { table: Record<Gateway, { algorithm: string; key: string }> }
export type HackerIntel = { gateway: Gateway }
export type MissionState = {
  operatorId: string
  hackerId: string
  phase: MissionPhase
  startedAt: number
  deadline: number
  timerEnabled: boolean
  faultAt: number
  confirmedGateway: Gateway | null
  attempts: number
  faultTriggered: boolean
  lastEvent: string
  result: 'pending' | 'success' | 'failure'
  handledActionIds: string[]
  faultName: string
}
export type MissionAction = { actorId: string; kind: 'scan' | 'unlock'; command: string; createdAt: number }
export type ChatMessage = { id: string; senderId: string; senderName: string; role: Role; text: string; createdAt: number }
