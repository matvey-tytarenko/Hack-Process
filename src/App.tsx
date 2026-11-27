import { useEffect, useMemo, useState } from 'react'
import { createRoom, joinRoom, makeCode, makePlayerId, RoomError, setPlayerField, startRoom, watchRoom } from './services/rooms'
import { ensureIdentity, firebaseConfigured } from './services/firebase'
import type { Player, Role, Room, Screen } from './types/game'

const localUid = makePlayerId()
const nick = `GHOST_${Math.floor(10 + Math.random() * 90)}`
const stamp = () => new Date().toLocaleTimeString('ru-RU', { hour12: false })
const initials = (role: Role) => role === 'operator' ? 'OP' : 'HK'

export default function App() {
  const [screen, setScreen] = useState<Screen>('menu')
  const [room, setRoom] = useState<Room | null>(null)
  const [uid, setUid] = useState<string>(localUid)
  const [roomCode, setRoomCode] = useState<string>('')
  const [joinCode, setJoinCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [sound, setSound] = useState(true)
  const me = Object.values(room?.players ?? {}).find(p => p.id === uid)
  const players = useMemo(() => Object.values(room?.players ?? {}), [room])
  const hacker = me?.role === 'hacker'

  useEffect(() => {
    if (!roomCode || !firebaseConfigured) return
    let unsubscribe: (() => void) | undefined
    let cancelled = false
    void watchRoom(roomCode, uid, next => {
      if (!next) { setMessage('Комната закрыта или больше не существует.'); setScreen('menu'); setRoomCode(''); return }
      setRoom(next)
      if (next.status === 'active') setScreen('mission')
    }, setMessage).then(stop => { if (cancelled) stop(); else unsubscribe = stop })
    return () => { cancelled = true; unsubscribe?.() }
  }, [roomCode])

  async function create() {
    setBusy(true); setMessage('')
    const code = makeCode()
    const playerId = firebaseConfigured ? (await ensureIdentity()).uid : uid
    setUid(playerId)
    const player: Player = { id: playerId, slot: 'host', name: nick, role: null, ready: false, connected: true, joinedAt: Date.now() }
    try {
      if (!firebaseConfigured) {
        setRoom({ code, hostId: playerId, status: 'waiting', mission: 'BLACKOUT / 01', createdAt: Date.now(), players: { host: player, guest: { id: 'demo', slot: 'guest', name: 'AWAITING LINK', role: null, ready: false, connected: false, joinedAt: Date.now() } } })
        setRoomCode(code); setScreen('lobby'); setMessage('DEMO: настройте Firebase для приглашения второго игрока.')
      } else {
        await createRoom(code, player); setRoomCode(code); setScreen('lobby')
      }
    } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function join() {
    const code = joinCode.trim().toUpperCase()
    if (!/^[A-HJ-NP-Z2-9]{5}$/.test(code)) { setMessage('Введите пятизначный код комнаты.'); return }
    setBusy(true); setMessage('')
    try {
      if (!firebaseConfigured) throw new RoomError('Для сетевого подключения добавьте конфигурацию Firebase в .env.local.')
      const playerId = (await ensureIdentity()).uid
      setUid(playerId)
      await joinRoom(code, { id: playerId, slot: 'guest', name: nick, role: null, ready: false, connected: true, joinedAt: Date.now() })
      setRoomCode(code); setScreen('lobby')
    } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function role(value: Role) {
    if (!room || !me) return
    if (!firebaseConfigured) { setRoom({ ...room, players: { ...room.players, [me.slot]: { ...me, role: value, ready: false } } }); return }
    try { await setPlayerField(room.code, me.slot, 'role', value); setMessage('') } catch (e) { setMessage(errorText(e)) }
  }
  async function ready() {
    if (!room || !me) return
    if (!firebaseConfigured) { setRoom({ ...room, players: { ...room.players, [me.slot]: { ...me, ready: !me.ready } } }); return }
    try { await setPlayerField(room.code, me.slot, 'ready', !me.ready); setMessage('') } catch (e) { setMessage(errorText(e)) }
  }
  async function start() {
    if (!room || !me?.role) return
    if (room.hostId !== uid) { setMessage('Запустить сессию может только создатель комнаты.'); return }
    if (!firebaseConfigured) {
      if (!me.ready) { setMessage('Подтвердите готовность перед запуском.'); return }
      setRoom({ ...room, status: 'active' }); setScreen('mission'); return
    }
    setBusy(true)
    try { await startRoom(room.code, uid) } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  function back() { setScreen('menu'); setRoom(null); setRoomCode(''); setMessage('') }
  function preview(value: Role) {
    const mock: Player = { id: uid, slot: 'host', name: nick, role: value, ready: true, connected: true, joinedAt: Date.now() }
    setRoom({ code: 'LOCAL', hostId: uid, status: 'active', mission: 'BLACKOUT / 01', createdAt: Date.now(), players: { host: mock, guest: { id: 'partner', slot: 'guest', name: 'LOCAL PARTNER', role: value === 'operator' ? 'hacker' : 'operator', ready: true, connected: false, joinedAt: Date.now() } } })
    setScreen('mission')
  }

  return <div className="shell">
    <header className="topbar"><a className="brand" href="#home" onClick={e => { e.preventDefault(); back() }}><span className="brand-mark">H<span>//</span></span><span className="brand-name">HACK<span>//</span>PROTOCOL</span></a><div className="top-meta"><span className="live-dot"/><span>{firebaseConfigured ? 'SECURE CHANNEL' : 'LOCAL PREVIEW'}</span><i/><span>BUILD 0.1.0</span><button className="icon-button" title="Настройки" onClick={() => setShowSettings(true)}>⚙</button></div></header>
    <main>
      {screen === 'menu' && <section className="home">
        <div className="hero"><div className="eyebrow"><span className="pulse"/> COOPERATIVE INTRUSION SIMULATOR <span className="eyebrow-line"/></div><h1>HACK<span>//</span><br/>PROTOCOL<span className="cursor">_</span></h1><p className="hero-copy">Два терминала. Две версии правды.<br/>Один шанс удержать систему.</p><div className="hero-bottom"><span className="coordinates">NODE 48.8566° N&nbsp; 2.3522° E</span><span className="coordinate-line"/><span className="coordinate-status">ENCRYPTED / AES-256</span></div><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="crosshair">+</div></div>
        <div className="menu-panel"><div className="panel-heading"><div><span className="section-kicker">// SESSION CONTROL</span><h2>Новая сессия</h2></div><span className="panel-number">01 / 04</span></div><button className="primary-action" disabled={busy} onClick={create}><span className="action-symbol">＋</span><span><b>Создать комнату</b><small>Сгенерировать код приглашения</small></span><span className="arrow">↗</span></button><div className="join-block"><label htmlFor="room-code">ПОДКЛЮЧИТЬСЯ К УЗЛУ</label><div className="join-row"><input id="room-code" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase().slice(0, 5))} placeholder="ВВЕДИТЕ КОД" maxLength={5}/><button disabled={busy} onClick={join}>Войти <span>→</span></button></div></div><div className="menu-links"><button onClick={() => setShowSettings(true)}>Настройки <span>↗</span></button><button onClick={() => setMessage('HACK//PROTOCOL — кооперативный прототип. Operator читает документацию, Hacker управляет терминалом.')}>О проекте <span>↗</span></button></div><div className="panel-footer"><span>ОЖИДАНИЕ ОПЕРАТОРА</span><span className="footer-bars">▂ ▄ ▆ ▄ ▂</span></div></div>
        <div className="preview-strip"><span className="section-kicker">БЫСТРЫЙ ПРЕДПРОСМОТР</span><span>Посмотреть интерфейс роли</span><button onClick={() => preview('operator')}>OPERATOR ↗</button><button onClick={() => preview('hacker')}>HACKER ↗</button></div>
        <div className="home-foot"><span><b>01</b> / 02 AGENTS REQUIRED</span><span>NO SYSTEM IS SAFE</span><span>© H//P — 2026</span></div>
      </section>}

      {screen === 'lobby' && room && <section className="lobby screen-in"><div className="screen-title"><div><span className="section-kicker">// MULTIPLAYER HANDSHAKE</span><h1>Комната <span>ожидания</span></h1></div><button className="back-button" onClick={back}>← В меню</button></div>{!firebaseConfigured && <div className="demo-notice">◎ DEMO MODE <span>Комната работает локально. Для второго устройства настройте Firebase RTDB.</span></div>}<div className="lobby-grid"><div className="room-card"><span className="section-kicker">КОД ДОСТУПА</span><div className="room-code">{room.code.split('').map((c, i) => <span key={i}>{c}</span>)}</div><p>Отправьте код напарнику, чтобы соединиться.</p><button className="copy-button" onClick={() => { void navigator.clipboard?.writeText(room.code); setMessage('Код комнаты скопирован.') }}>▣ Скопировать код</button><div className="room-signal"><span className="live-dot"/> КАНАЛ ОТКРЫТ <span>ОЖИДАЕМ ПОДКЛЮЧЕНИЯ</span></div></div><div className="roster-card"><div className="roster-head"><span className="section-kicker">АГЕНТЫ В СЕТИ</span><span>{players.filter(p => p.connected).length} / 2</span></div>{players.map(p => <div className="player-row" key={p.id}><div className={`player-avatar ${p.role ?? ''}`}>{p.role ? initials(p.role) : '??'}</div><div className="player-details"><b>{p.name}{p.id === uid && ' (ВЫ)'}</b><span>{p.role ? p.role.toUpperCase() : 'РОЛЬ НЕ ВЫБРАНА'}</span></div><span className={`connection ${p.connected ? 'online' : ''}`}><i/>{p.connected ? 'В СЕТИ' : 'ОЖИДАНИЕ'}</span><span className={`ready-pill ${p.ready ? 'is-ready' : ''}`}>{p.ready ? 'ГОТОВ' : 'НЕ ГОТОВ'}</span></div>)}<div className="role-picker"><span className="section-kicker">ВЫБЕРИТЕ ПОЗИЦИЮ</span><div className="role-options"><button className={me?.role === 'operator' ? 'selected' : ''} onClick={() => void role('operator')}><span>OP</span><b>Operator</b><small>Документация и протоколы</small></button><button className={me?.role === 'hacker' ? 'selected' : ''} onClick={() => void role('hacker')}><span>HK</span><b>Hacker</b><small>Терминал и системный доступ</small></button></div></div><div className="lobby-actions"><button className={`ready-button ${me?.ready ? 'confirmed' : ''}`} onClick={() => void ready()}>{me?.ready ? '✓ ГОТОВ' : 'ПОДТВЕРДИТЬ ГОТОВНОСТЬ'}</button><button className="start-button" disabled={busy || room.hostId !== uid || (firebaseConfigured && !(players.length === 2 && players.every(p => p.ready && p.role) && new Set(players.map(p => p.role)).size === 2)) || (!firebaseConfigured && !me?.ready)} onClick={() => void start()}>НАЧАТЬ СЕССИЮ <span>→</span></button></div></div></div>{message && <p className="toast">{message}</p>}<div className="lobby-foot">{room.mission} <span>·</span> WAITING FOR AUTHORIZATION <span>·</span> {stamp()}</div></section>}

      {screen === 'mission' && room && me?.role && <section className={`mission screen-in ${hacker ? 'hacker-mode' : 'operator-mode'}`}><div className="mission-top"><div className="mission-identity"><span className="role-icon">{initials(me.role)}</span><span><small>АКТИВНЫЙ АГЕНТ</small><b>{me.role.toUpperCase()}</b></span></div><div className="mission-center"><span className="live-dot"/> ЗАЩИЩЁННОЕ СОЕДИНЕНИЕ <i/> {room.code}</div><button className="back-button" onClick={back}>ЗАВЕРШИТЬ СЕАНС ×</button></div><div className="mission-layout"><aside className="side-rail"><span>H//P</span><i className="rail-active">⌂</i><i>▤</i><i>⌘</i><i>◉</i><div/><small>{me.role === 'operator' ? 'OPS' : 'SYS'}</small></aside>{hacker ? <HackerView partner={players.find(p => p.id !== uid)}/> : <OperatorView room={room} partner={players.find(p => p.id !== uid)}/>}</div><div className="mission-statusbar"><span>MISSION: {room.mission}</span><span><i className="live-dot"/> LINK STABLE</span><span>UPTIME 00:00:42</span></div></section>}
    </main>
    {message && screen === 'menu' && <div className="toast menu-toast" onClick={() => setMessage('')}>{message} <button>×</button></div>}
    {showSettings && <div className="modal-scrim" onClick={() => setShowSettings(false)}><section className="settings-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setShowSettings(false)}>×</button><span className="section-kicker">// SYSTEM CONFIG</span><h2>Настройки</h2><div className="setting-line"><span>Системные звуки</span><button className={`toggle ${sound ? 'on' : ''}`} onClick={() => setSound(!sound)}><i/></button></div><div className="setting-line"><span>Сетевое подключение</span><b className="muted">{firebaseConfigured ? 'FIREBASE RTDB' : 'НЕ НАСТРОЕНО'}</b></div><div className="setting-hint">{firebaseConfigured ? 'Realtime Database готова к синхронизации.' : 'Добавьте ключи проекта в .env.local. Инструкция — в README.'}</div></section></div>}
  </div>
}

function OperatorView({ room, partner }: { room: Room; partner?: Player }) {
  return <div className="workspace operator-workspace"><div className="workspace-heading"><div><span className="section-kicker">OPS CONSOLE / FIELD MANUAL</span><h1>Полевое руководство</h1></div><span className="mission-tag">CLASSIFIED <i>●</i></span></div><div className="ops-grid"><section className="manual-card"><div className="card-topline"><span>01 — ОПЕРАТИВНЫЙ БРИФИНГ</span><span>DOC-{room.code}-01</span></div><div className="manual-hero"><span className="target-icon">⌖</span><div><small>ТЕКУЩАЯ ОПЕРАЦИЯ</small><h2>BLACKOUT<br/><span>// PHASE 01</span></h2></div></div><p className="manual-lead">Система защиты объекта перешла в автономный режим. Hacker подключён к терминалу шлюза.</p><div className="objective-list"><div><span className="step">01</span><div><b>Установите тип шлюза</b><p>Попросите Hacker проверить доступные сетевые интерфейсы.</p></div><span className="step-state">ОЖИДАНИЕ</span></div><div><span className="step">02</span><div><b>Сверьте контрольную сумму</b><p>Найдите алгоритм в таблице соответствия ниже.</p></div><span className="step-state">ЗАБЛОКИРОВАНО</span></div><div><span className="step">03</span><div><b>Передайте ключ авторизации</b><p>Продиктуйте последовательность для разблокировки шлюза.</p></div><span className="step-state">ЗАБЛОКИРОВАНО</span></div></div><div className="manual-note"><span>!</span><p>Не вводите команды в терминал напрямую. Только Hacker имеет доступ к системе объекта.</p></div></section><div className="ops-side"><section className="table-card"><div className="card-topline"><span>ТАБЛИЦА АЛГОРИТМОВ</span><span>REF. 7B</span></div><table><thead><tr><th>ШЛЮЗ</th><th>АЛГОРИТМ</th><th>КЛЮЧ</th></tr></thead><tbody><tr><td>ALPHA</td><td>ROT-3</td><td>CYAN</td></tr><tr><td>BETA</td><td>XOR-7</td><td>AMBER</td></tr><tr><td>GAMMA</td><td>SHIFT-2</td><td>VIOLET</td></tr></tbody></table></section><section className="channel-card"><div className="card-topline"><span>КАНАЛ СВЯЗИ</span><span className="live-dot"/></div><div className="channel-agent"><span className="channel-avatar">HK</span><span><b>{partner?.name ?? 'HACKER'}</b><small>ПОДКЛЮЧЁН К ТЕРМИНАЛУ</small></span><i>●</i></div><div className="channel-message"><span>ОЖИДАЕТСЯ ВХОДЯЩЕЕ СООБЩЕНИЕ</span><b>_</b></div></section><section className="log-card"><div className="card-topline"><span>СИСТЕМНЫЙ ЖУРНАЛ</span><span>LIVE</span></div><p><time>[00:00:04]</time> Сеанс авторизован.</p><p><time>[00:00:08]</time> Защищённый канал открыт.</p><p><time>[00:00:12]</time> Hacker подключён к шлюзу.</p><p className="log-wait"><time>[{stamp()}]</time> Ожидание инструкций_</p></section></div></div><div className="workspace-foot"><span>ОПЕРАТОР: ДОКУМЕНТАЦИЯ ДОСТУПНА</span><span>КОНФИДЕНЦИАЛЬНОСТЬ: УРОВЕНЬ 4</span></div></div>
}

function HackerView({ partner }: { partner?: Player }) {
  const [input, setInput] = useState('')
  const [lines, setLines] = useState<string[]>(['HACK//PROTOCOL shell v0.1.0', 'Secure link established. Type `help` to list commands.', 'gateway-01:~$'])
  function runCommand(e: React.FormEvent) {
    e.preventDefault(); const cmd = input.trim().toLowerCase(); if (!cmd) return
    const output: Record<string, string> = { help: 'Available: help, scan, ip addr, status, clear', scan: 'Scanning gateway...\nPORT 22 / SSH / OPEN\nPORT 443 / HTTPS / FILTERED\nPORT 8080 / UNKNOWN / LOCKED', 'ip addr': 'eth0: 10.0.4.21/24  UP\nlo: 127.0.0.1/8  UP', status: 'MISSION BLACKOUT/01 — awaiting operator instructions.' }
    setLines(v => [...v, `gateway-01:~$ ${input}`, ...(cmd === 'clear' ? [] : [output[cmd] ?? `bash: ${cmd}: command not found`]), 'gateway-01:~$']); setInput('')
  }
  return <div className="workspace hacker-workspace"><div className="workspace-heading"><div><span className="section-kicker">SYS CONSOLE / REMOTE ACCESS</span><h1>Gateway terminal</h1></div><span className="mission-tag">SHELL: BASH <i>●</i></span></div><div className="desktop"><div className="desktop-bar"><span>◉ &nbsp; NODE 10.0.4.21</span><span>BLACKOUT / 01</span><span>UTC 00:42:18</span></div><div className="desktop-grid"><div className="desktop-icons"><div className="desktop-icon"><span>⌘</span>Terminal</div><div className="desktop-icon"><span>▤</span>Network</div><div className="desktop-icon"><span>▣</span>Files</div><div className="desktop-icon"><span>◈</span>Logs</div></div><section className="terminal-window"><div className="window-title"><span><i/> <i/> <i/></span><b>root@gateway-01: ~</b><span>⌕ &nbsp; □</span></div><div className="terminal-content">{lines.map((line, i) => <div key={i} className={line.includes('$') ? 'prompt-line' : line.startsWith('PORT') || line.startsWith('eth0') || line.startsWith('lo:') ? 'result-line' : ''}>{line}</div>)}<form onSubmit={runCommand}><span>gateway-01:~$</span><input autoComplete="off" autoFocus value={input} onChange={e => setInput(e.target.value)} aria-label="Terminal command"/><b>█</b></form></div></section><aside className="system-panel"><div className="sys-widget"><span>СИСТЕМНАЯ НАГРУЗКА</span><b>12<span>%</span></b><div className="meter"><i/></div></div><div className="sys-widget"><span>СЕТЕВОЙ ИНТЕРФЕЙС</span><b className="connected-text">● CONNECTED</b><small>eth0 / 10.0.4.21</small></div><div className="sys-widget"><span>ОБЪЕКТ ИССЛЕДОВАНИЯ</span><b>GATEWAY-01</b><small>Ожидает команду оператора</small></div><div className="sys-widget"><span>SECURE CHANNEL</span><b>{partner?.name ?? 'OPERATOR'}</b><small>Зашифрованный канал открыт</small></div></aside></div><div className="desktop-dock"><span>⌘ &nbsp; Terminal</span><span>▤ &nbsp; Network</span><span className="dock-time">SESSION 00:00:42</span></div></div><div className="hacker-lower"><section className="objective-card"><span className="section-kicker">MISSION OBJECTIVE</span><h3>Исследовать шлюз</h3><p>Выполните первичное сканирование. Сверьте найденный алгоритм с документацией Operator.</p><span className="objective-state"><i/> В ПРОЦЕССЕ</span></section><section className="events-card"><span className="section-kicker">SYSTEM LOG</span><p><time>[00:00:12]</time> Secure channel online</p><p><time>[00:00:18]</time> Shell session initialized</p><p className="warn"><time>[00:00:24]</time> Firewall detected — proceed carefully</p></section></div></div>
}

function errorText(error: unknown) { return error instanceof Error ? error.message : 'Не удалось выполнить операцию. Проверьте соединение.' }
