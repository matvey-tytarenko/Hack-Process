import { useEffect, useRef, useState } from 'react'
import { confirmGateway, failExpiredMission, resolveMissionAction, triggerMissionFault, watchMission, watchMissionActions, watchOperatorManual } from '../services/mission'
import { firebaseConfigured } from '../services/firebase'
import type { Gateway, MissionAction, MissionManual, MissionState, Player, Room } from '../types/game'
import MissionComms from '../components/MissionComms'
import MissionOutcome from '../components/MissionOutcome'

const gatewayNames: Gateway[] = ['ALPHA', 'BETA', 'GAMMA']
const previewManual: MissionManual = { table: { ALPHA: { algorithm: 'ROT-3', key: 'CYAN' }, BETA: { algorithm: 'XOR-7', key: 'AMBER' }, GAMMA: { algorithm: 'SHIFT-2', key: 'VIOLET' } } }

export default function OperatorPage({ room, player, partner, demoMission, demoManual, readableMode = false }: { room: Room; player: Player; partner?: Player; demoMission: MissionState | null; demoManual: MissionManual | null; readableMode?: boolean }) {
  const [mission, setMission] = useState<MissionState | null>(demoMission)
  const [manual, setManual] = useState<MissionManual | null>(demoManual ?? (room.code === 'LOCAL' ? previewManual : null))
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(180)
  const manualRef = useRef<MissionManual | null>(manual)
  const local = room.code === 'LOCAL'
  const missionMinutes = !mission ? 3 : mission.timerEnabled === false ? null : mission.deadline - mission.startedAt > 180_000 ? 6 : 3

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

  async function selectGateway(gateway: Gateway) {
    if (local) {
      setMission(current => current ? { ...current, confirmedGateway: gateway, phase: 'awaiting_credentials', lastEvent: `Operator подтвердил шлюз ${gateway}. Передайте алгоритм и ключ Hacker.` } : current)
      return
    }
    try { await confirmGateway(room.code, gateway) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Не удалось подтвердить шлюз.') }
  }

  const stage = mission?.result === 'success' ? 'ВЫПОЛНЕНО' : mission?.result === 'failure' ? 'ПРОВАЛЕНО' : mission?.phase === 'awaiting_scan' ? 'СКАНИРОВАНИЕ' : mission?.phase === 'awaiting_operator' ? 'ЖДЁМ ДАННЫЕ ОТ HACKER' : 'ПЕРЕДАЧА КЛЮЧА'
  return <div className="workspace operator-workspace"><div className="workspace-heading"><div><span className="section-kicker">OPS CONSOLE / FIELD MANUAL</span><h1>Полевое руководство</h1></div><span className="mission-tag">{mission?.timerEnabled === false ? 'БЕЗ ЛИМИТА' : seconds > 0 ? `TIME ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` : mission?.result === 'pending' ? 'TIMEOUT' : 'ЗАВЕРШЕНО'} <i>●</i></span></div>
    <MissionOutcome mission={mission}/>
    <div className="ops-grid"><section className="manual-card"><div className="card-topline"><span>01 — ОПЕРАТИВНЫЙ БРИФИНГ</span><span>DOC-{room.code}-01</span></div><div className="manual-hero"><span className="target-icon">⌖</span><div><small>ТЕКУЩАЯ ОПЕРАЦИЯ</small><h2>BLACKOUT<br/><span>// PHASE 01</span></h2></div></div><p className="manual-lead">Hacker сканирует защищённый шлюз. Попроси его передать тип шлюза в канале, найди строку в таблице и сообщи пару алгоритм / ключ.</p>
      {readableMode && <div className="readable-guide"><b>ВАША ЗАДАЧА — ПОМОЧЬ HACKER ОТКРЫТЬ ШЛЮЗ</b><ol><li>Попросите напарника ввести <code>scan</code> в терминале.</li><li>Когда Hacker сообщит название шлюза, нажмите такую же кнопку ниже.</li><li>Найдите этот шлюз в таблице справа. Прочитайте напарнику алгоритм и ключ из одной строки.</li><li>Напарник вводит в терминале <code>unlock АЛГОРИТМ КЛЮЧ</code>, например <code>unlock ROT-3 CYAN</code>.</li></ol><p>Общайтесь через защищённый канал внизу правой панели. {missionMinutes === null ? 'Ограничения по времени нет.' : `На миссию отведено ${missionMinutes === 3 ? '3 минуты' : '6 минут'}.`}</p></div>}
      <div className="objective-list"><div className={mission?.phase !== 'awaiting_scan' ? 'objective-done' : ''}><span className="step">01</span><div><b>Установить тип шлюза</b><p>{mission?.phase === 'awaiting_scan' ? 'Ожидаем результат команды scan от Hacker.' : 'Получен запрос сканирования.'}</p></div><span className="step-state">{mission?.phase === 'awaiting_scan' ? 'ОЖИДАНИЕ' : 'ГОТОВО'}</span></div><div className={mission?.confirmedGateway ? 'objective-done' : ''}><span className="step">02</span><div><b>Сверить алгоритм</b><p>{mission?.confirmedGateway ? `Выбран шлюз ${mission.confirmedGateway}.` : 'После сообщения Hacker подтверди тип шлюза ниже.'}</p></div><span className="step-state">{mission?.confirmedGateway ? 'СВЕРЕНО' : 'ОЖИДАНИЕ'}</span></div><div className={mission?.result === 'success' ? 'objective-done' : ''}><span className="step">03</span><div><b>Передать ключ авторизации</b><p>Напиши Hacker правильную пару алгоритм / ключ.</p></div><span className="step-state">{mission?.result === 'success' ? 'ДОСТУП ОТКРЫТ' : 'ОЖИДАНИЕ'}</span></div></div>
      {mission?.phase === 'awaiting_operator' && <div className="gateway-confirm"><span className="section-kicker">HACKER СООБЩИЛ ТИП ШЛЮЗА?</span><div>{gatewayNames.map(gateway => <button key={gateway} onClick={() => void selectGateway(gateway)}>{gateway}</button>)}</div></div>}
      <div className="manual-note"><span>!</span><p>У Operator есть документация, но нет доступа к терминалу Hacker. Общайтесь через защищённый канал.</p></div></section>
      <div className="ops-side"><section className="table-card"><div className="card-topline"><span>ТАБЛИЦА АЛГОРИТМОВ</span><span>REF. 7B</span></div><table><thead><tr><th>ШЛЮЗ</th><th>АЛГОРИТМ</th><th>КЛЮЧ</th></tr></thead><tbody>{gatewayNames.map(gateway => <tr key={gateway} className={mission?.confirmedGateway === gateway ? 'active-row' : ''}><td>{gateway}</td><td>{manual?.table[gateway]?.algorithm ?? '—'}</td><td>{manual?.table[gateway]?.key ?? '—'}</td></tr>)}</tbody></table></section>
      <section className="channel-card"><div className="card-topline"><span>ЗАЩИЩЁННЫЙ КАНАЛ</span><span className="live-dot"/></div><div className="channel-agent"><span className="channel-avatar">HK</span><span><b>{partner?.name ?? 'HACKER'}</b><small>СООБЩЕНИЯ ИНДЕКСИРОВАНЫ</small></span><i>●</i></div><MissionComms code={room.code} player={player}/></section>
      <section className="log-card"><div className="card-topline"><span>СИСТЕМНЫЙ ЖУРНАЛ</span><span>LIVE</span></div><p><time>[{mission ? new Date(mission.startedAt).toLocaleTimeString('ru-RU', { hour12: false }) : '00:00:00'}]</time> Сеанс авторизован.</p><p><time>[00:00:08]</time> Зашифрованный канал открыт.</p><p className={mission?.faultTriggered ? 'log-wait' : ''}><time>[{mission?.faultTriggered ? 'EVENT' : 'OPS'}]</time> {mission?.lastEvent ?? 'Ожидание подключения миссии…'}</p>{error && <p className="log-error">{error}</p>}</section></div></div>
    <div className="workspace-foot"><span>ОПЕРАТОР: ДОКУМЕНТАЦИЯ ДОСТУПНА</span><span>{stage} · {mission?.attempts ?? 0}/3 ПОПЫТОК</span></div></div>
}
