import { limitToLast, onChildAdded, onValue, push, query, ref, runTransaction, set, type Unsubscribe } from 'firebase/database'
import { database } from './firebase'
import type { ChatMessage, CipherMark, Gateway, HackerIntel, MissionAction, MissionLevel, MissionManual, MissionState, PanelId, Player, Role, RouteNode } from '../types/game'

const db = () => { if (!database) throw new Error('Realtime Database не настроена.'); return database }
const gateways: Gateway[] = ['ALPHA', 'BETA', 'GAMMA']
const routeNodes: RouteNode[] = ['NORTH', 'EAST', 'CORE']
const cipherMarks: CipherMark[] = ['SIGMA', 'DELTA', 'OMEGA']
const panels: PanelId[] = ['PANEL-A', 'PANEL-B', 'PANEL-C']
const missionTitles = ['BLACKOUT / 01', 'TRACE / 02', 'CIPHER / 03', 'OVERRIDE / 04'] as const
const credentials = [
  { algorithm: 'ROT-3', key: 'CYAN' },
  { algorithm: 'XOR-7', key: 'AMBER' },
  { algorithm: 'SHIFT-2', key: 'VIOLET' },
]
const randomItem = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]

export function missionTitle(level: MissionLevel) { return missionTitles[level - 1] }

export function createMission(operatorId: string, hackerId: string, timerMode: 'standard' | 'extended' | 'untimed' = 'standard', level: MissionLevel = 1) {
  const timerEnabled = timerMode !== 'untimed'
  const durationMs = timerMode === 'extended' ? 360_000 : 180_000
  const shuffled = [...credentials].sort(() => Math.random() - 0.5)
  const table = Object.fromEntries(gateways.map((gateway, i) => [gateway, shuffled[i]])) as MissionManual['table']
  const startedAt = Date.now()
  const routeCodes = ['R-17', 'R-24', 'R-31'].sort(() => Math.random() - 0.5)
  const cipherPasswords = ['NOVA', 'ORBIT', 'PULSE'].sort(() => Math.random() - 0.5)
  const sequences = [['RED', 'BLUE', 'GREEN'], ['BLUE', 'GREEN', 'RED'], ['GREEN', 'RED', 'BLUE']].sort(() => Math.random() - 0.5)
  const manual: MissionManual = {
    table,
    routes: Object.fromEntries(routeNodes.map((node, i) => [node, routeCodes[i]])) as MissionManual['routes'],
    cipherKeys: Object.fromEntries(cipherMarks.map((mark, i) => [mark, cipherPasswords[i]])) as MissionManual['cipherKeys'],
    sequences: Object.fromEntries(panels.map((panel, i) => [panel, sequences[i]])) as MissionManual['sequences'],
  }
  const state: MissionState = {
    level, operatorId, hackerId, phase: 'awaiting_scan', startedAt,
    deadline: timerEnabled ? startedAt + durationMs : 0, timerEnabled,
    faultAt: startedAt + Math.floor(durationMs * (0.25 + Math.random() * 0.15)),
    confirmedGateway: null, confirmedTarget: null, attempts: 0, faultTriggered: false,
    lastEvent: 'Защищённый канал установлен. Ожидается сканирование шлюза.', result: 'pending',
    handledActionIds: [], faultName: randomItem(['NETWORK PULSE', 'FIREWALL ECHO', 'PACKET LOSS']),
  }
  return { manual, state, intel: { gateway: randomItem(gateways), routeNode: randomItem(routeNodes), cipherMark: randomItem(cipherMarks), panelId: randomItem(panels) } as HackerIntel }
}

export async function prepareMission(code: string, manual: MissionManual, state: MissionState, intel: HackerIntel) {
  await set(ref(db(), `operatorManuals/${code}`), manual)
  await set(ref(db(), `hackerIntel/${code}`), intel)
  await set(ref(db(), `gameSessions/${code}`), state)
}

export function watchMission(code: string, onUpdate: (state: MissionState | null) => void, onError: (message: string) => void): Unsubscribe {
  return onValue(ref(db(), `gameSessions/${code}`), snapshot => onUpdate(snapshot.val() as MissionState | null), error => onError(error.message))
}

export function watchOperatorManual(code: string, onUpdate: (manual: MissionManual | null) => void, onError: (message: string) => void): Unsubscribe {
  return onValue(ref(db(), `operatorManuals/${code}`), snapshot => onUpdate(snapshot.val() as MissionManual | null), error => onError(error.message))
}

export function watchHackerIntel(code: string, onUpdate: (intel: HackerIntel | null) => void, onError: (message: string) => void): Unsubscribe {
  return onValue(ref(db(), `hackerIntel/${code}`), snapshot => onUpdate(snapshot.val() as HackerIntel | null), error => onError(error.message))
}

export function watchMissionActions(code: string, onAction: (id: string, action: MissionAction) => void, onError: (message: string) => void): Unsubscribe {
  return onChildAdded(ref(db(), `missionActions/${code}`), snapshot => {
    const action = snapshot.val() as MissionAction | null
    if (action && snapshot.key) onAction(snapshot.key, action)
  }, error => onError(error.message))
}

export async function sendMissionAction(code: string, actorId: string, kind: MissionAction['kind'], command: string) {
  const actionRef = push(ref(db(), `missionActions/${code}`))
  await set(actionRef, { actorId, kind, command, createdAt: Date.now() } satisfies MissionAction)
}

export async function resolveMissionAction(code: string, id: string, action: MissionAction, manual: MissionManual) {
  await runTransaction(ref(db(), `gameSessions/${code}`), current => {
    const state = current as MissionState | null
    if (!state || state.handledActionIds?.includes(id) || state.result !== 'pending') return
    state.handledActionIds = [...(state.handledActionIds ?? []), id]
    const discoveryKind: MissionAction['kind'] = state.level === 1 ? 'scan' : state.level === 2 ? 'trace' : state.level === 3 ? 'intercept' : 'probe'
    const responseKind: MissionAction['kind'] = state.level === 1 ? 'unlock' : state.level === 2 ? 'connect' : state.level === 3 ? 'decrypt' : 'activate'
    if (action.kind === discoveryKind && state.phase === 'awaiting_scan') {
      state.phase = 'awaiting_operator'
      state.lastEvent = 'Данные получены. Ожидаем, пока Operator сверит их с руководством.'
      return state
    }
    if (action.kind === responseKind && state.phase === 'awaiting_credentials') {
      if (!state.confirmedTarget) return state
      const expected = state.level === 1
        ? `${manual.table[state.confirmedTarget as Gateway].algorithm} ${manual.table[state.confirmedTarget as Gateway].key}`
        : state.level === 2 ? manual.routes[state.confirmedTarget as RouteNode]
        : state.level === 3 ? manual.cipherKeys[state.confirmedTarget as CipherMark]
        : manual.sequences[state.confirmedTarget as PanelId].join(' ')
      const submitted = action.command.trim().toUpperCase().replace(/\s+/g, ' ')
      state.attempts += 1
      if (submitted === expected) {
        state.phase = 'unlocked'; state.result = 'success'
        state.lastEvent = `${missionTitles[state.level - 1]} выполнена. Система подтвердила правильный ответ.`
      } else if (state.attempts >= 3) {
        state.phase = 'failed'; state.result = 'failure'
        state.lastEvent = 'Три ошибки авторизации. Шлюз заблокирован.'
      } else {
        state.lastEvent = `Ключ отклонён. Осталось попыток: ${3 - state.attempts}.`
      }
      return state
    }
    return state
  })
}

export async function confirmMissionTarget(code: string, target: string) {
  await runTransaction(ref(db(), `gameSessions/${code}`), current => {
    const state = current as MissionState | null
    if (!state || state.phase !== 'awaiting_operator' || state.result !== 'pending') return
    state.confirmedTarget = target
    if (state.level === 1) state.confirmedGateway = target as Gateway
    state.phase = 'awaiting_credentials'
    state.lastEvent = `Operator сверил данные: ${target}. Передайте Hacker правильный ответ из руководства.`
    return state
  })
}

export async function triggerMissionFault(code: string) {
  await runTransaction(ref(db(), `gameSessions/${code}`), current => {
    const state = current as MissionState | null
    if (!state || state.faultTriggered || state.result !== 'pending') return
    state.faultTriggered = true
    if (state.timerEnabled !== false) {
      state.deadline -= 10_000
      state.lastEvent = `${state.faultName}: потеряно 10 секунд. Продолжайте координацию.`
    } else {
      state.lastEvent = `${state.faultName}: помехи обнаружены. На миссию нет ограничения по времени.`
    }
    return state
  })
}

export async function failExpiredMission(code: string) {
  await runTransaction(ref(db(), `gameSessions/${code}`), current => {
    const state = current as MissionState | null
    if (!state || state.timerEnabled === false || state.result !== 'pending' || Date.now() < state.deadline) return
    state.phase = 'failed'; state.result = 'failure'; state.lastEvent = 'Время истекло. Сеанс оборван.'
    return state
  })
}

export function watchChat(code: string, onMessage: (message: ChatMessage) => void, onError: (message: string) => void): Unsubscribe {
  return onChildAdded(query(ref(db(), `roomChats/${code}`), limitToLast(30)), snapshot => {
    const value = snapshot.val() as Omit<ChatMessage, 'id'> | null
    if (value && snapshot.key) onMessage({ ...value, id: snapshot.key })
  }, error => onError(error.message))
}

export async function sendChat(code: string, player: Player, text: string) {
  const messageRef = push(ref(db(), `roomChats/${code}`))
  await set(messageRef, { senderId: player.id, senderName: player.name, role: player.role as Role, text: text.trim().slice(0, 240), createdAt: Date.now() })
}
