import { useEffect, useRef, useState, type FormEvent } from 'react'
import { firebaseConfigured } from '../services/firebase'
import { sendMissionAction, watchHackerIntel, watchMission } from '../services/mission'
import type { HackerIntel, MissionState, Player, Room } from '../types/game'
import MissionComms from '../components/MissionComms'
import MissionOutcome from '../components/MissionOutcome'

export default function HackerPage({ room, player, partner, demoMission, demoIntel, readableMode = false }: { room: Room; player: Player; partner?: Player; demoMission: MissionState | null; demoIntel: HackerIntel | null; readableMode?: boolean }) {
  const [input, setInput] = useState('')
  const [mission, setMission] = useState<MissionState | null>(demoMission)
  const [intel, setIntel] = useState<HackerIntel | null>(demoIntel)
  const [seconds, setSeconds] = useState(180)
  const [error, setError] = useState('')
  const [lines, setLines] = useState<string[]>(['HACK//PROTOCOL shell v0.1.0', 'Secure link established. Type `help` to list commands.', 'gateway-01:~$'])
  const lastState = useRef('')
  const local = room.code === 'LOCAL'
  const missionMinutes = !mission ? 3 : mission.timerEnabled === false ? null : mission.deadline - mission.startedAt > 180_000 ? 6 : 3

  useEffect(() => {
    if (!firebaseConfigured || local) return
    const stopMission = watchMission(room.code, setMission, setError)
    const stopIntel = watchHackerIntel(room.code, setIntel, setError)
    return () => { stopMission(); stopIntel() }
  }, [room.code, local])

  useEffect(() => {
    if (!mission) return
    const remaining = () => mission.timerEnabled === false ? 0 : Math.max(0, Math.ceil((mission.deadline - Date.now()) / 1000))
    setSeconds(remaining())
    const timer = window.setInterval(() => setSeconds(remaining()), 1000)
    return () => window.clearInterval(timer)
  }, [mission?.deadline])

  useEffect(() => {
    if (!mission) return
    const key = `${mission.phase}:${mission.lastEvent}`
    if (lastState.current === key) return
    lastState.current = key
    if (mission.phase === 'awaiting_credentials' && mission.confirmedGateway) setLines(current => [...current, `Operator confirmed gateway: ${mission.confirmedGateway}. Awaiting credentials.`])
    if (mission.result !== 'pending') setLines(current => [...current, mission.lastEvent])
    if (mission.faultTriggered) setLines(current => [...current, `SYSTEM WARNING: ${mission.lastEvent}`])
  }, [mission])

  async function runCommand(event: FormEvent) {
    event.preventDefault()
    const raw = input.trim()
    const normalized = raw.toLowerCase()
    if (!raw) return
    setLines(current => [...current, `gateway-01:~$ ${raw}`])
    setInput('')
    if (normalized === 'clear') { setLines(['HACK//PROTOCOL shell v0.1.0', 'Secure link established.', 'gateway-01:~$']); return }
    if (normalized === 'help') { setLines(current => [...current, 'Команды: help, scan, ip addr, status, unlock <алгоритм> <ключ>', '1. Введи scan и отправь найденный шлюз Operator через канал связи.', '2. Дождись названия шлюза от Operator и получи алгоритм с ключом.', '3. Введи unlock АЛГОРИТМ КЛЮЧ, например: unlock ROT-3 CYAN.']); return }
    if (normalized === 'ip addr') { setLines(current => [...current, 'eth0: 10.0.4.21/24  UP', 'lo: 127.0.0.1/8  UP']); return }
    if (normalized === 'status') { setLines(current => [...current, mission ? `BLACKOUT/01 — ${mission.phase.toUpperCase()} — ${mission.attempts}/3 attempts` : 'Mission channel is connecting…']); return }
    if (normalized === 'scan') {
      if (mission?.phase !== 'awaiting_scan') { setLines(current => [...current, 'scan: this objective has already been submitted.']); return }
      if (local) {
        setMission(current => current ? { ...current, phase: 'awaiting_operator', lastEvent: 'Сканирование завершено. Передай найденный шлюз Operator.' } : current)
        setLines(current => [...current, `Gateway detected: ${intel?.gateway ?? 'ALPHA'}. Tell Operator through the secure channel.`])
        return
      }
      try { await sendMissionAction(room.code, player.id, 'scan', 'scan'); setLines(current => [...current, 'Scan submitted. Pass the discovered gateway to Operator in the secure channel.']) }
      catch (reason) { setError(reason instanceof Error ? reason.message : 'Scan request failed.') }
      return
    }
    if (normalized.startsWith('unlock ')) {
      if (mission?.phase !== 'awaiting_credentials') { setLines(current => [...current, 'unlock: wait for Operator to confirm the gateway and send the credentials.']); return }
      const credentials = raw.slice(raw.indexOf(' ') + 1).trim().toUpperCase().replace(/\s+/g, ' ')
      if (credentials.split(' ').length !== 2) { setLines(current => [...current, 'Usage: unlock <algorithm> <key>']); return }
      if (local) { setLines(current => [...current, 'Local role preview has no remote Operator to verify this key.']); return }
      try { await sendMissionAction(room.code, player.id, 'unlock', credentials); setLines(current => [...current, 'Credentials sent for Operator verification…']) }
      catch (reason) { setError(reason instanceof Error ? reason.message : 'Unlock request failed.') }
      return
    }
    setLines(current => [...current, `bash: ${raw}: command not found. Type help.`])
  }

  const visibleGateway = mission && mission.phase !== 'awaiting_scan' ? intel?.gateway : null
  const objective = mission?.result === 'success' ? 'GATEWAY OPEN' : mission?.result === 'failure' ? 'ACCESS DENIED' : mission?.phase === 'awaiting_scan' ? 'Scan the gateway' : mission?.phase === 'awaiting_operator' ? 'Report scan to Operator' : 'Enter Operator credentials'
  return <div className="workspace hacker-workspace"><div className="workspace-heading"><div><span className="section-kicker">SYS CONSOLE / REMOTE ACCESS</span><h1>Gateway terminal</h1></div><span className="mission-tag">{mission?.timerEnabled === false ? 'БЕЗ ЛИМИТА' : seconds > 0 ? `SESSION ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` : mission?.result === 'pending' ? 'TIMEOUT' : 'ЗАВЕРШЕНО'} <i>●</i></span></div>
    <MissionOutcome mission={mission}/>
    <div className="desktop"><div className="desktop-bar"><span>◉ &nbsp; NODE 10.0.4.21</span><span>BLACKOUT / 01</span><span>UTC 00:42:18</span></div><div className="desktop-grid"><div className="desktop-icons"><div className="desktop-icon"><span>⌘</span>Terminal</div><div className="desktop-icon"><span>▤</span>Network</div><div className="desktop-icon"><span>▣</span>Files</div><div className="desktop-icon"><span>◈</span>Logs</div></div><section className="terminal-window"><div className="window-title"><span><i/> <i/> <i/></span><b>root@gateway-01: ~</b><span>⌕ &nbsp; □</span></div><div className="terminal-content">{lines.slice(-13).map((line, index) => <div key={`${index}-${line}`} className={line.includes('$') ? 'prompt-line' : line.startsWith('Gateway detected') || line.startsWith('PORT') || line.startsWith('eth0') || line.startsWith('lo:') ? 'result-line' : ''}>{line}</div>)}<form onSubmit={event => void runCommand(event)}><span>gateway-01:~$</span><input autoComplete="off" autoFocus value={input} onChange={event => setInput(event.target.value)} aria-label="Terminal command"/><b>█</b></form></div></section><aside className="system-panel"><div className="sys-widget"><span>СИСТЕМНАЯ НАГРУЗКА</span><b>12<span>%</span></b><div className="meter"><i/></div></div><div className="sys-widget"><span>СЕТЕВОЙ ИНТЕРФЕЙС</span><b className="connected-text">● CONNECTED</b><small>eth0 / 10.0.4.21</small></div><div className="sys-widget"><span>ТИП ШЛЮЗА</span><b>{visibleGateway ?? 'NOT SCANNED'}</b><small>{visibleGateway ? 'Сообщи код Operator' : 'Введи scan для диагностики'}</small></div><div className="sys-widget"><span>OPERATOR LINK</span><b>{partner?.name ?? 'OPERATOR'}</b><small>Требуется сверка документации</small></div></aside></div><div className="desktop-dock"><span>⌘ &nbsp; Terminal</span><span>▤ &nbsp; Network</span><span className="dock-time">{mission?.timerEnabled === false ? 'БЕЗ ЛИМИТА' : `${seconds}s`} · {mission?.attempts ?? 0}/3 ATTEMPTS</span></div></div>
    <div className="hacker-lower"><section className="objective-card"><span className="section-kicker">MISSION OBJECTIVE</span><h3>{objective}</h3><p>{mission?.lastEvent ?? 'Подключение к игровому сеансу…'}</p>{readableMode && <div className="readable-guide"><b>ПОРЯДОК ДЕЙСТВИЙ</b><ol><li>Введи <code>scan</code> в терминале и нажми Enter.</li><li>Найди строку <code>Gateway detected</code> и отправь название шлюза Operator через канал связи.</li><li>Дождись ответа Operator: он пришлёт алгоритм и ключ.</li><li>Введи команду <code>unlock АЛГОРИТМ КЛЮЧ</code>. Пример: <code>unlock ROT-3 CYAN</code>.</li></ol><p>{missionMinutes === null ? 'Ограничения по времени нет.' : `На миссию отведено ${missionMinutes === 3 ? '3 минуты' : '6 минут'}.`} У тебя три попытки ввода ключа.</p></div>}{error && <span className="comms-error">{error}</span>}<span className={`objective-state ${mission?.result === 'success' ? 'success-state' : mission?.result === 'failure' ? 'failure-state' : ''}`}><i/> {mission?.result === 'success' ? 'ДОСТУП ОТКРЫТ' : mission?.result === 'failure' ? 'СЕАНС ЗАВЕРШЁН' : 'В ПРОЦЕССЕ'}</span></section><section className="events-card"><span className="section-kicker">SYSTEM LOG</span><p><time>[00:00:12]</time> Secure channel online</p><p><time>[00:00:18]</time> Shell session initialized</p><p className={mission?.faultTriggered ? 'warn' : ''}><time>[EVENT]</time> {mission?.faultTriggered ? mission.lastEvent : 'Firewall detected — proceed carefully'}</p></section><section className="events-card hacker-comms-card"><span className="section-kicker">OPERATOR CHANNEL</span><MissionComms code={room.code} player={player}/></section></div>
  </div>
}
