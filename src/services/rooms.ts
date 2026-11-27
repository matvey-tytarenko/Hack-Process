import { get, onDisconnect, onValue, ref, remove, runTransaction, set, update, type Unsubscribe } from 'firebase/database'
import { database } from './firebase'
import type { Player, Role, Room } from '../types/game'
export class RoomError extends Error {}
const db = () => {
  if (!database) throw new RoomError('Не задан URL Realtime Database. Создай базу в Firebase Console → Realtime Database, скопируй её URL в VITE_FIREBASE_DATABASE_URL в .env.local и перезапусти приложение.')
  return database
}
const roomRef = (code: string) => ref(db(), `rooms/${code}`)
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function makeCode() { return Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('') }
export function makePlayerId() { return crypto.randomUUID() }
export async function createRoom(code: string, player: Player): Promise<void> {
  const result = await runTransaction(roomRef(code), current => current ?? { code, hostId: player.id, status: 'waiting', mission: 'BLACKOUT / 01', createdAt: Date.now(), players: { host: player } } satisfies Room)
  if (!result.committed || result.snapshot.val()?.hostId !== player.id) throw new RoomError('Не удалось создать комнату. Попробуйте ещё раз.')
}
export async function joinRoom(code: string, player: Player) {
  const kickedGuest = await get(ref(db(), `rooms/${code}/kickedGuestId`))
  if (kickedGuest.val() === player.id) throw new RoomError('Создатель удалил вас из этой комнаты.')
  const result = await runTransaction(ref(db(), `rooms/${code}/players/guest`), guest => {
    if (guest || player.slot !== 'guest') return
    return player
  })
  if (!result.committed) throw new RoomError('Комната не найдена, уже запущена или заполнена.')
}
export async function kickGuest(code: string, hostId: string, guestId: string) {
  if (!hostId || !guestId) throw new RoomError('Не удалось определить игрока для удаления.')
  await set(ref(db(), `rooms/${code}/kickedGuestId`), guestId)
  const result = await runTransaction(ref(db(), `rooms/${code}/players/guest`), guest => guest?.id === guestId ? null : undefined)
  if (result.snapshot.val()?.id === guestId) throw new RoomError('Не удалось удалить игрока из комнаты.')
}
export async function leaveLobby(code: string, slot: 'host' | 'guest', playerId: string) {
  if (!playerId) return
  if (slot === 'host') {
    await remove(roomRef(code))
    return
  }
  await runTransaction(ref(db(), `rooms/${code}/players/guest`), guest => guest?.id === playerId ? null : undefined)
}
export async function updateRoomMission(code: string, mission: string) {
  await update(ref(db(), `rooms/${code}`), { mission })
}
export async function watchRoom(code: string, playerId: string, onRoom: (room: Room | null) => void, onError: (message: string) => void): Promise<Unsubscribe> {
  const r = roomRef(code)
  try {
    const current = await new Promise<Room | null>(resolve => onValue(r, snap => resolve(snap.val() as Room | null), { onlyOnce: true }))
    const slot = current?.players?.host?.id === playerId ? 'host' : current?.players?.guest?.id === playerId ? 'guest' : null
    if (slot) await onDisconnect(ref(db(), `rooms/${code}/players/${slot}`)).update({ connected: false })
  } catch { /* Room listener reports the actual connection state. */ }
  return onValue(r, snap => {
    const room = snap.val() as Room | null
    const slot = room?.players?.host?.id === playerId ? 'host' : room?.players?.guest?.id === playerId ? 'guest' : null
    if (slot && !room?.players?.[slot]?.connected) void update(ref(db(), `rooms/${code}/players/${slot}`), { connected: true }).catch(() => undefined)
    onRoom(room)
  }, error => onError(error.message || 'Не удалось подключиться к комнате.'))
}
export async function setPlayerField(code: string, slot: 'host' | 'guest', field: 'role' | 'ready', value: Role | boolean) { await update(ref(db(), `rooms/${code}/players/${slot}`), { [field]: value }) }
export async function startRoom(code: string, hostId: string) {
  if (!hostId) throw new RoomError('Только создатель комнаты может запустить сессию.')
  const result = await runTransaction(ref(db(), `rooms/${code}/status`), status => status === 'waiting' ? 'active' : undefined)
  if (!result.committed) throw new RoomError('Для старта оба игрока должны выбрать разные роли и подтвердить готовность.')
}
