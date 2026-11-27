export type Role = 'operator' | 'hacker'
export type RoomStatus = 'waiting' | 'active'
export type Player = { id: string; slot: 'host' | 'guest'; name: string; role: Role | null; ready: boolean; connected: boolean; joinedAt: number }
export type Room = { code: string; hostId: string; status: RoomStatus; players: { host?: Player; guest?: Player }; createdAt: number; mission: string }
export type Screen = 'menu' | 'lobby' | 'mission'
