import { useEffect, useRef, useState } from 'react'
import { confirmMissionTarget, failExpiredMission, missionTitle, resolveMissionAction, triggerMissionFault, watchMission, watchMissionActions, watchOperatorManual } from '../services/mission'
import { firebaseConfigured } from '../services/firebase'
import type { CipherMark, Gateway, MissionAction, MissionManual, MissionState, PanelId, Player, Room, RouteNode } from '../types/game'
import MissionComms from '../components/MissionComms'
import MissionOutcome from '../components/MissionOutcome'

const gatewayNames: Gateway[] = ['ALPHA', 'BETA', 'GAMMA']
const routeNodes: RouteNode[] = ['NORTH', 'EAST', 'CORE']
const cipherMarks: CipherMark[] = ['SIGMA', 'DELTA', 'OMEGA']
const panelIds: PanelId[] = ['PANEL-A', 'PANEL-B', 'PANEL-C']
const previewManual: MissionManual = {
  table: { ALPHA: { algorithm: 'ROT-3', key: 'CYAN' }, BETA: { algorithm: 'XOR-7', key: 'AMBER' }, GAMMA: { algorithm: 'SHIFT-2', key: 'VIOLET' } },
  routes: { NORTH: 'R-17', EAST: 'R-24', CORE: 'R-31' },
  cipherKeys: { SIGMA: 'NOVA', DELTA: 'ORBIT', OMEGA: 'PULSE' },
  sequences: { 'PANEL-A': ['RED', 'BLUE', 'GREEN'], 'PANEL-B': ['BLUE', 'GREEN', 'RED'], 'PANEL-C': ['GREEN', 'RED', 'BLUE'] },
}

export default function OperatorPage({ room, player, partner, demoMission, demoManual, readableMode = false, canAdvance = false, busy = false, onAdvance }: { room: Room; player: Player; partner?: Player; demoMission: MissionState | null; demoManual: MissionManual | null; readableMode?: boolean; canAdvance?: boolean; busy?: boolean; onAdvance: (mission: MissionState) => void }) {
  const [mission, setMission] = useState<MissionState | null>(demoMission)
  const [manual, setManual] = useState<MissionManual | null>(demoManual ?? (room.code === 'LOCAL' ? previewManual : null))
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(180)
  const manualRef = useRef<MissionManual | null>(manual)
  const local = room.code === 'LOCAL'
  const missionMinutes = !mission ? 3 : mission.timerEnabled === false ? null : mission.deadline - mission.startedAt > 180_000 ? 6 : 3
  const level = mission?.level ?? 1
  const manualRows = level === 1
    ? gatewayNames.map(target => <tr key={target} className={mission?.confirmedTarget === target ? 'active-row' : ''}><td>{target}</td><td>{manual?.table[target]?.algorithm ?? '—'}</td><td>{manual?.table[target]?.key ?? '—'}</td></tr>)
    : level === 2
      ? routeNodes.map(target => <tr key={target} className={mission?.confirmedTarget === target ? 'active-row' : ''}><td>{target}</td><td colSpan={2}>{manual?.routes[target] ?? '—'}</td></tr>)
      : level === 3
        ? cipherMarks.map(target => <tr key={target} className={mission?.confirmedTarget === target ? 'active-row' : ''}><td>{target}</td><td colSpan={2}>{manual?.cipherKeys[target] ?? '—'}</td></tr>)
        : panelIds.map(target => <tr key={target} className={mission?.confirmedTarget === target ? 'active-row' : ''}><td>{target}</td><td colSpan={2}>{manual?.sequences[target]?.join(' → ') ?? '—'}</td></tr>)
  const targetChoices: string[] = level === 1 ? gatewayNames : level === 2 ? routeNodes : level === 3 ? cipherMarks : panelIds
  const manualHeadings = level === 1 ? ['ШЛЮЗ', 'АЛГОРИТМ', 'КЛЮЧ'] : level === 2 ? ['NODE', 'ROUTE', ''] : level === 3 ? ['МЕТКА', 'PASSKEY', ''] : ['ПАНЕЛЬ', 'ПОРЯДОК', '']
  const discoveryCommand = level === 1 ? 'scan' : level === 2 ? 'trace' : level === 3 ? 'intercept' : 'probe'
  const responseCommand = level === 1 ? 'unlock' : level === 2 ? 'connect' : level === 3 ? 'decrypt' : 'activate'
  const operationBrief = level === 1 ? 'Hacker сканирует шлюз. Сверь его название с таблицей и отправь алгоритм с ключом.' : level === 2 ? 'Hacker трассирует сеть и находит узел. Сверь название узла с таблицей маршрутов и отправь код маршрута.' : level === 3 ? 'Hacker перехватывает метку шифра. Найди её в таблице и передай пароль.' : 'Hacker проверяет панель управления. Найди её в руководстве и передай безопасную последовательность.'

  useEffect(() => {
    if (!firebaseConfigured || local) return
    const queued = new Map<string, MissionAction>()
    const stopMission = watchMission(room.code, setMission, setError)
    const stopManual = watchOperatorManual(room.code, value => {
      manualRef.current = value
      setManual(value)
      if (value) for (const [id, action] of queued) { queued.delete(id); void resolveMissionAction(room.code, id, action, value).catch(reason => setError(reason.message)) }
    }, setError)
    const stopActions = watchMissionActions(room.code, (id, action) => {
      const currentManual = manualRef.current
      if (!currentManual) queued.set(id, action)
      else void resolveMissionAction(room.code, id, action, currentManual).catch(reason => setError(reason.message))
    }, setError)
    return () => { stopMission(); stopManual(); stopActions() }
  }, [room.code, local])

  useEffect(() => {
    if (!mission || mission.result !== 'pending') return
    const tick = () => {
      const remaining = mission.timerEnabled === false ? 0 : Math.max(0, Math.ceil((mission.deadline - Date.now()) / 1000))
      setSeconds(remaining)
      if (!local && Date.now() >= mission.faultAt && !mission.faultTriggered) void triggerMissionFault(room.code)
      if (!local && mission.timerEnabled !== false && remaining === 0) void failExpiredMission(room.code)
    }
    tick(); const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [mission?.deadline, mission?.faultAt, mission?.faultTriggered, mission?.result, mission?.timerEnabled, room.code, local])

  async function selectTarget(target: string) {
    if (local) {
      setMission(current => current ? { ...current, confirmedGateway: current.level === 1 ? target as Gateway : null, confirmedTarget: target, phase: 'awaiting_credentials', lastEvent: `Operator сверил данные: ${target}. Передайте ответ Hacker.` } : current)
      return
    }
    try { await confirmMissionTarget(room.code, target) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Не удалось сверить данные.') }
  }

  const stage = mission?.result === 'success' ? 'ВЫПОЛНЕНО' : mission?.result === 'failure' ? 'ПРОВАЛЕНО' : mission?.phase === 'awaiting_scan' ? 'СКАНИРОВАНИЕ' : mission?.phase === 'awaiting_operator' ? 'ЖДЁМ ДАННЫЕ ОТ HACKER' : 'ПЕРЕДАЧА КЛЮЧА'
  return <div className="workspace operator-workspace"><div className="workspace-heading"><div><span className="section-kicker">OPS CONSOLE / FIELD MANUAL</span><h1>Полевое руководство</h1></div><span className="mission-tag">{mission?.timerEnabled === false ? 'БЕЗ ЛИМИТА' : seconds > 0 ? `TIME ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` : mission?.result === 'pending' ? 'TIMEOUT' : 'ЗАВЕРШЕНО'} <i>●</i></span></div>
    <MissionOutcome mission={mission} canAdvance={canAdvance} busy={busy} onAdvance={onAdvance}/>
    <div className="ops-grid"><section className="manual-card"><div className="card-topline"><span>УРОВЕНЬ {level} — ОПЕРАТИВНЫЙ БРИФИНГ</span><span>DOC-{room.code}-{String(level).padStart(2, '0')}</span></div><div className="manual-hero"><span className="target-icon">⌖</span><div><small>ТЕКУЩАЯ ОПЕРАЦИЯ</small><h2>{missionTitle(level)}<br/><span>// PHASE {String(level).padStart(2, '0')}</span></h2></div></div><p className="manual-lead">{operationBrief}</p>
      {readableMode && <div className="readable-guide"><b>ПОМОГИ HACKER ВЫПОЛНИТЬ ЗАДАЧУ</b><ol><li>Попроси напарника ввести <code>{discoveryCommand}</code> в терминале.</li><li>Пусть он отправит найденную метку через канал связи.</li><li>Найди метку в руководстве и нажми соответствующую кнопку.</li><li>Прочитай напарнику код или последовательность из той же строки. Он введёт команду <code>{responseCommand} ОТВЕТ</code>.</li></ol><p>Общайтесь через защищённый канал. {missionMinutes === null ? 'Ограничения по времени нет.' : `На миссию отведено ${missionMinutes === 3 ? '3 минуты' : '6 минут'}.`}</p></div>}
      <div className="objective-list"><div className={mission?.phase !== 'awaiting_scan' ? 'objective-done' : ''}><span className="step">01</span><div><b>Получить данные</b><p>{mission?.phase === 'awaiting_scan' ? `Ожидаем команду ${discoveryCommand} от Hacker.` : 'Данные получены от напарника.'}</p></div><span className="step-state">{mission?.phase === 'awaiting_scan' ? 'ОЖИДАНИЕ' : 'ГОТОВО'}</span></div><div className={mission?.confirmedTarget ? 'objective-done' : ''}><span className="step">02</span><div><b>Сверить с руководством</b><p>{mission?.confirmedTarget ? `Выбрана метка ${mission.confirmedTarget}.` : 'После сообщения Hacker выбери совпадающую метку.'}</p></div><span className="step-state">{mission?.confirmedTarget ? 'СВЕРЕНО' : 'ОЖИДАНИЕ'}</span></div><div className={mission?.result === 'success' ? 'objective-done' : ''}><span className="step">03</span><div><b>Передать ответ</b><p>Отправь Hacker код из выбранной строки через канал связи.</p></div><span className="step-state">{mission?.result === 'success' ? 'ВЫПОЛНЕНО' : 'ОЖИДАНИЕ'}</span></div></div>
      {mission?.phase === 'awaiting_operator' && <div className="gateway-confirm"><span className="section-kicker">ВЫБЕРИ МЕТКУ, КОТОРУЮ СООБЩИЛ HACKER</span><div>{targetChoices.map(target => <button key={target} onClick={() => void selectTarget(target)}>{target}</button>)}</div></div>}
      <div className="manual-note"><span>!</span><p>У Operator есть документация, но нет доступа к терминалу Hacker. Общайтесь через защищённый канал.</p></div></section>
      <div className="ops-side"><section className="table-card"><div className="card-topline"><span>{level === 1 ? 'ТАБЛИЦА АЛГОРИТМОВ' : level === 2 ? 'ТАБЛИЦА МАРШРУТОВ' : level === 3 ? 'ТАБЛИЦА ШИФРОВ' : 'ТАБЛИЦА ПАНЕЛЕЙ'}</span><span>REF. {String(level).padStart(2, '0')}</span></div><table><thead><tr>{manualHeadings.map((heading, index) => <th key={`${heading}-${index}`}>{heading}</th>)}</tr></thead><tbody>{manualRows}</tbody></table></section>
      <section className="channel-card"><div className="card-topline"><span>ЗАЩИЩЁННЫЙ КАНАЛ</span><span className="live-dot"/></div><div className="channel-agent"><span className="channel-avatar">HK</span><span><b>{partner?.name ?? 'HACKER'}</b><small>СООБЩЕНИЯ ИНДЕКСИРОВАНЫ</small></span><i>●</i></div><MissionComms code={room.code} player={player}/></section>
      <section className="log-card"><div className="card-topline"><span>СИСТЕМНЫЙ ЖУРНАЛ</span><span>LIVE</span></div><p><time>[{mission ? new Date(mission.startedAt).toLocaleTimeString('ru-RU', { hour12: false }) : '00:00:00'}]</time> Сеанс авторизован.</p><p><time>[00:00:08]</time> Зашифрованный канал открыт.</p><p className={mission?.faultTriggered ? 'log-wait' : ''}><time>[{mission?.faultTriggered ? 'EVENT' : 'OPS'}]</time> {mission?.lastEvent ?? 'Ожидание подключения миссии…'}</p>{error && <p className="log-error">{error}</p>}</section></div></div>
    <div className="workspace-foot"><span>ОПЕРАТОР: ДОКУМЕНТАЦИЯ ДОСТУПНА</span><span>{stage} · {mission?.attempts ?? 0}/3 ПОПЫТОК</span></div></div>
}
