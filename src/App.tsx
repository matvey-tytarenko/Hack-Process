import { useEffect, useMemo, useRef, useState } from 'react'
import { getRedirectResult, onAuthStateChanged, type User } from 'firebase/auth'
import { createRoom, joinRoom, kickGuest, leaveLobby, makeCode, makePlayerId, RoomError, setPlayerField, startRoom, updateRoomMission, watchRoom } from './services/rooms'
import { auth, ensureIdentity, firebaseConfigured, realtimeDatabaseConfigured, signInWithGoogle, signOutUser } from './services/firebase'
import { createMission, missionTitle, prepareMission } from './services/mission'
import OperatorView from './pages/OperatorPage'
import HackerView from './pages/HackerPage'
import type { HackerIntel, MissionLevel, MissionManual, MissionState, Player, Role, Room, Screen } from './types/game'

const localUid = makePlayerId()
const nick = `GHOST_${Math.floor(10 + Math.random() * 90)}`
const stamp = () => new Date().toLocaleTimeString('ru-RU', { hour12: false })
const initials = (role: Role) => role === 'operator' ? 'OP' : 'HK'
const hasPendingGoogleRedirect = () => { try { return sessionStorage.getItem('hp-google-redirect-pending') === 'true' } catch { return false } }
const clearGoogleRedirectMarker = () => { try { sessionStorage.removeItem('hp-google-redirect-pending') } catch { /* Ignore unavailable session storage. */ } }

export default function App() {
  const [screen, setScreen] = useState<Screen>('menu')
  const [room, setRoom] = useState<Room | null>(null)
  const [demoMission, setDemoMission] = useState<MissionState | null>(null)
  const [demoManual, setDemoManual] = useState<MissionManual | null>(null)
  const [demoIntel, setDemoIntel] = useState<HackerIntel | null>(null)
  const [uid, setUid] = useState<string>(localUid)
  const [account, setAccount] = useState<User | null>(null)
  const [roomCode, setRoomCode] = useState<string>('')
  const [joinCode, setJoinCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [sound, setSound] = useState(true)
  const [readableMode, setReadableMode] = useState(() => localStorage.getItem('hp-readable-mode') === 'true')
  const [untimedMode, setUntimedMode] = useState(() => localStorage.getItem('hp-untimed-mode') === 'true')
  const inviteHandled = useRef(false)
  const me = Object.values(room?.players ?? {}).find(p => p.id === uid)
  const players = useMemo(() => Object.values(room?.players ?? {}), [room])
  const hacker = me?.role === 'hacker'

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, user => {
      setAccount(user)
      if (user) setUid(user.uid)
    })
  }, [])

  useEffect(() => {
    if (inviteHandled.current) return
    const inviteCode = new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase()
    if (!inviteCode) return
    inviteHandled.current = true
    setJoinCode(inviteCode)
    void joinByCode(inviteCode)
  }, [])

  useEffect(() => {
    const currentAuth = auth
    if (!currentAuth) return
    const redirectPending = hasPendingGoogleRedirect()
    void getRedirectResult(currentAuth).then(result => {
      clearGoogleRedirectMarker()
      if (result) {
        setAccount(result.user); setUid(result.user.uid)
        setMessage('Вход через Google выполнен.')
      } else if (redirectPending && (!currentAuth.currentUser || currentAuth.currentUser.isAnonymous)) {
        setMessage('Google вернул страницу, но Firebase не восстановил вход. Проверьте callback-домен в настройках Vercel и Google OAuth.')
      }
    }).catch(error => {
      clearGoogleRedirectMarker()
      setMessage(errorText(error))
    })
  }, [])

  useEffect(() => {
    if (!roomCode || !firebaseConfigured) return
    let unsubscribe: (() => void) | undefined
    let cancelled = false
    void watchRoom(roomCode, uid, next => {
      if (!next) { setMessage('Комната закрыта или больше не существует.'); setScreen('menu'); setRoomCode(''); return }
      if (!Object.values(next.players ?? {}).some(player => player.id === uid)) {
        setMessage(next.kickedGuestId === uid ? 'Создатель удалил вас из лобби.' : 'Вы больше не состоите в этой комнате.')
        setRoom(null); setScreen('menu'); setRoomCode(''); return
      }
      setRoom(next)
      if (next.status === 'active') setScreen('mission')
    }, setMessage).then(stop => { if (cancelled) stop(); else unsubscribe = stop })
    return () => { cancelled = true; unsubscribe?.() }
  }, [roomCode, uid])

  async function create() {
    setBusy(true); setMessage('')
    const code = makeCode()
    try {
      const playerId = firebaseConfigured ? (await ensureIdentity()).uid : uid
      setUid(playerId)
      const player: Player = { id: playerId, slot: 'host', name: nick, role: null, ready: false, connected: true, joinedAt: Date.now() }
      if (!firebaseConfigured) {
        setRoom({ code, hostId: playerId, status: 'waiting', mission: 'BLACKOUT / 01', createdAt: Date.now(), players: { host: player, guest: { id: 'demo', slot: 'guest', name: 'AWAITING LINK', role: null, ready: false, connected: false, joinedAt: Date.now() } } })
        setRoomCode(code); setScreen('lobby'); setMessage('DEMO: настройте Firebase для приглашения второго игрока.')
      } else {
        await createRoom(code, player); setRoomCode(code); setScreen('lobby')
      }
    } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function loginGoogle() {
    setBusy(true); setMessage('')
    try {
      const user = await signInWithGoogle()
      if (!user) { setMessage('Открываем страницу входа Google…'); return }
      setAccount(user); setUid(user.uid)
      setMessage('Вход выполнен. Теперь можно создать комнату или подключиться по коду.')
    } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function logout() {
    setBusy(true); setMessage('')
    try { await signOutUser(); setAccount(null); setUid(localUid); setMessage('Вы вышли из аккаунта.') }
    catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  function toggleReadableMode() {
    setReadableMode(enabled => {
      const next = !enabled
      localStorage.setItem('hp-readable-mode', String(next))
      return next
    })
  }
  function toggleUntimedMode() {
    setUntimedMode(enabled => {
      const next = !enabled
      localStorage.setItem('hp-untimed-mode', String(next))
      return next
    })
  }
  async function joinByCode(value: string) {
    const code = value.trim().toUpperCase()
    setJoinCode(code)
    if (!/^[A-HJ-NP-Z2-9]{5}$/.test(code)) { setMessage('Введите пятизначный код комнаты.'); return }
    setBusy(true); setMessage('')
    try {
      if (!firebaseConfigured) throw new RoomError('Для сетевого подключения добавьте конфигурацию Firebase в .env.local.')
      const playerId = (await ensureIdentity()).uid
      setUid(playerId)
      await joinRoom(code, { id: playerId, slot: 'guest', name: nick, role: null, ready: false, connected: true, joinedAt: Date.now() })
      const url = new URL(window.location.href)
      if (url.searchParams.get('room')?.toUpperCase() === code) {
        url.searchParams.delete('room')
        window.history.replaceState({}, '', url)
      }
      setRoomCode(code); setScreen('lobby')
    } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function join() { await joinByCode(joinCode) }
  async function copyInviteLink() {
    if (!room) return
    const inviteUrl = new URL(window.location.href)
    inviteUrl.search = ''
    inviteUrl.hash = ''
    inviteUrl.searchParams.set('room', room.code)
    try {
      await navigator.clipboard.writeText(inviteUrl.toString())
      setMessage('Ссылка-приглашение скопирована.')
    } catch {
      setMessage(`Скопируй ссылку-приглашение: ${inviteUrl.toString()}`)
    }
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
  async function kick(player: Player) {
    if (!room || room.hostId !== uid || player.slot !== 'guest' || !firebaseConfigured) return
    setBusy(true); setMessage('')
    try { await kickGuest(room.code, uid, player.id); setMessage(`${player.name} удалён из лобби.`) }
    catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function start() {
    if (!room || !me?.role) return
    if (room.hostId !== uid) { setMessage('Запустить сессию может только создатель комнаты.'); return }
    if (!firebaseConfigured) {
      if (!me.ready) { setMessage('Подтвердите готовность перед запуском.'); return }
      const partner = { ...room.players.guest!, role: me.role === 'operator' ? 'hacker' as const : 'operator' as const, ready: true }
      const localPlayers = { ...room.players, guest: partner }
      const operator = Object.values(localPlayers).find(player => player?.role === 'operator')!
      const hackerPlayer = Object.values(localPlayers).find(player => player?.role === 'hacker')!
      const mission = createMission(operator.id, hackerPlayer.id, untimedMode ? 'untimed' : readableMode ? 'extended' : 'standard')
      setDemoMission(mission.state); setDemoManual(mission.manual); setDemoIntel(mission.intel)
      setRoom({ ...room, players: localPlayers, status: 'active' }); setScreen('mission'); return
    }
    setBusy(true)
    try {
      const operator = players.find(player => player.role === 'operator')
      const hackerPlayer = players.find(player => player.role === 'hacker')
      if (!operator || !hackerPlayer) throw new RoomError('Для миссии нужны Operator и Hacker.')
      const mission = createMission(operator.id, hackerPlayer.id, untimedMode ? 'untimed' : readableMode ? 'extended' : 'standard')
      await prepareMission(room.code, mission.manual, mission.state, mission.intel)
      setDemoMission(mission.state); setDemoManual(mission.manual); setDemoIntel(mission.intel)
      await startRoom(room.code, uid)
    } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function advanceMission(current: MissionState) {
    if (!room || room.hostId !== uid || current.result !== 'success' || current.level >= 4) return
    const operator = players.find(player => player.role === 'operator')
    const hackerPlayer = players.find(player => player.role === 'hacker')
    if (!operator || !hackerPlayer) { setMessage('Не найдены оба игрока для следующего уровня.'); return }
    const nextLevel = (current.level + 1) as MissionLevel
    const timerMode = current.timerEnabled === false ? 'untimed' : current.deadline - current.startedAt > 180_000 ? 'extended' : 'standard'
    const next = createMission(operator.id, hackerPlayer.id, timerMode, nextLevel)
    setBusy(true); setMessage('')
    try {
      if (room.code === 'LOCAL') {
        setDemoMission(next.state); setDemoManual(next.manual); setDemoIntel(next.intel)
        setRoom({ ...room, mission: missionTitle(nextLevel) })
      } else {
        await updateRoomMission(room.code, missionTitle(nextLevel))
        await prepareMission(room.code, next.manual, next.state, next.intel)
        setDemoMission(next.state); setDemoManual(next.manual); setDemoIntel(next.intel)
      }
    } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function back() {
    const leavingRoom = room
    const leavingPlayer = me
    const shouldLeaveLobby = screen === 'lobby' && leavingRoom && leavingPlayer && firebaseConfigured
    setScreen('menu'); setRoom(null); setRoomCode(''); setMessage('')
    if (shouldLeaveLobby) {
      try { await leaveLobby(leavingRoom.code, leavingPlayer.slot, leavingPlayer.id) }
      catch (e) { setMessage(errorText(e)) }
    }
  }
  function preview(value: Role) {
    const mock: Player = { id: uid, slot: 'host', name: nick, role: value, ready: true, connected: true, joinedAt: Date.now() }
    const localMission = createMission(value === 'operator' ? uid : 'partner', value === 'hacker' ? uid : 'partner', untimedMode ? 'untimed' : readableMode ? 'extended' : 'standard')
    setDemoMission(localMission.state); setDemoManual(localMission.manual); setDemoIntel(localMission.intel)
    setRoom({ code: 'LOCAL', hostId: uid, status: 'active', mission: 'BLACKOUT / 01', createdAt: Date.now(), players: { host: mock, guest: { id: 'partner', slot: 'guest', name: 'LOCAL PARTNER', role: value === 'operator' ? 'hacker' : 'operator', ready: true, connected: false, joinedAt: Date.now() } } })
    setScreen('mission')
  }

  return <div className={`shell ${readableMode ? 'readable-mode' : ''}`}>
    <header className="topbar"><a className="brand" href="#home" onClick={e => { e.preventDefault(); back() }}><span className="brand-mark">H<span>//</span></span><span className="brand-name">HACK<span>//</span>PROTOCOL</span></a><div className="top-meta"><span className="live-dot"/><span>{firebaseConfigured && realtimeDatabaseConfigured ? 'FIREBASE READY' : firebaseConfigured ? 'RTDB URL REQUIRED' : 'LOCAL PREVIEW'}</span><i/><span>BUILD 0.1.0</span><button className="icon-button" title="Настройки" onClick={() => setShowSettings(true)}>⚙</button></div></header>
    <main>
      {screen === 'menu' && <section className="home">
        <div className="hero"><div className="eyebrow"><span className="pulse"/> COOPERATIVE INTRUSION SIMULATOR <span className="eyebrow-line"/></div><h1>HACK<span>//</span><br/>PROTOCOL<span className="cursor">_</span></h1><p className="hero-copy">Два терминала. Две версии правды.<br/>Один шанс удержать систему.</p><div className="hero-bottom"><span className="coordinates">NODE 48.8566° N&nbsp; 2.3522° E</span><span className="coordinate-line"/><span className="coordinate-status">ENCRYPTED / AES-256</span></div><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="crosshair">+</div></div>
        <div className="menu-panel"><div className="panel-heading"><div><span className="section-kicker">// SESSION CONTROL</span><h2>Новая сессия</h2></div><span className="panel-number">01 / 04</span></div><div className="account-panel">{account && !account.isAnonymous ? <><div className="account-info"><span className="account-indicator"/><span><b>АККАУНТ ПОДКЛЮЧЁН</b><small>{account.displayName || account.email}</small></span></div><button className="account-button" disabled={busy} onClick={() => void logout()}>Выйти</button></> : <><button className="google-button" disabled={busy || !firebaseConfigured} onClick={() => void loginGoogle()}><span className="google-mark">G</span>{busy ? 'Подключение…' : 'Войти через Google'}</button><small className="account-hint">При первом входе аккаунт создастся автоматически. Если popup не откроется, Google продолжит вход на этой странице.</small></>}</div><button className="primary-action" disabled={busy} onClick={create}><span className="action-symbol">＋</span><span><b>Создать комнату</b><small>Сгенерировать код приглашения</small></span><span className="arrow">↗</span></button><div className="join-block"><label htmlFor="room-code">ПОДКЛЮЧИТЬСЯ К УЗЛУ</label><div className="join-row"><input id="room-code" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase().slice(0, 5))} placeholder="ВВЕДИТЕ КОД" maxLength={5}/><button disabled={busy} onClick={join}>Войти <span>→</span></button></div></div><div className="menu-links"><button onClick={() => setShowSettings(true)}>Настройки <span>↗</span></button><button onClick={() => setMessage('HACK//PROTOCOL — кооперативный прототип. Operator читает документацию, Hacker управляет терминалом.')}>О проекте <span>↗</span></button></div><div className="panel-footer"><span>ОЖИДАНИЕ ОПЕРАТОРА</span><span className="footer-bars">▂ ▄ ▆ ▄ ▂</span></div></div>
        <div className="preview-strip"><span className="section-kicker">БЫСТРЫЙ ПРЕДПРОСМОТР</span><span>Посмотреть интерфейс роли</span><button onClick={() => preview('operator')}>OPERATOR ↗</button><button onClick={() => preview('hacker')}>HACKER ↗</button></div>
        <div className="home-foot"><span><b>01</b> / 02 AGENTS REQUIRED</span><span>NO SYSTEM IS SAFE</span><span>© H//P — 2026</span></div>
      </section>}

      {screen === 'lobby' && room && <section className="lobby screen-in"><div className="screen-title"><div><span className="section-kicker">// MULTIPLAYER HANDSHAKE</span><h1>Комната <span>ожидания</span></h1></div><button className="back-button" onClick={back}>← В меню</button></div>{!firebaseConfigured && <div className="demo-notice">◎ DEMO MODE <span>Комната работает локально. Для второго устройства настройте Firebase RTDB.</span></div>}<div className="lobby-grid"><div className="room-card"><span className="section-kicker">КОД ДОСТУПА</span><div className="room-code">{room.code.split('').map((c, i) => <span key={i}>{c}</span>)}</div><p>Отправьте код напарнику, чтобы соединиться.</p><button className="copy-button" onClick={() => { void navigator.clipboard?.writeText(room.code); setMessage('Код комнаты скопирован.') }}>▣ Скопировать код</button><button className="copy-button invite-button" onClick={() => void copyInviteLink()}>↗ Скопировать ссылку-приглашение</button><div className="room-signal"><span className="live-dot"/> КАНАЛ ОТКРЫТ <span>ОЖИДАЕМ ПОДКЛЮЧЕНИЯ</span></div></div><div className="roster-card"><div className="roster-head"><span className="section-kicker">АГЕНТЫ В СЕТИ</span><span>{players.filter(p => p.connected).length} / 2</span></div>{players.map(p => <div className="player-row" key={p.id}><div className={`player-avatar ${p.role ?? ''}`}>{p.role ? initials(p.role) : '??'}</div><div className="player-details"><b>{p.name}{p.id === uid && ' (ВЫ)'}</b><span>{p.role ? p.role.toUpperCase() : 'РОЛЬ НЕ ВЫБРАНА'}</span></div><span className={`connection ${p.connected ? 'online' : ''}`}><i/>{p.connected ? 'В СЕТИ' : 'ОЖИДАНИЕ'}</span><span className={`ready-pill ${p.ready ? 'is-ready' : ''}`}>{p.ready ? 'ГОТОВ' : 'НЕ ГОТОВ'}</span>{p.slot === 'guest' && room.hostId === uid && firebaseConfigured && <button className="kick-button" disabled={busy} onClick={() => void kick(p)} aria-label={`Удалить ${p.name} из лобби`}>КИК</button>}</div>)}<div className="role-picker"><span className="section-kicker">ВЫБЕРИТЕ ПОЗИЦИЮ</span><div className="role-options"><button className={me?.role === 'operator' ? 'selected' : ''} onClick={() => void role('operator')}><span>OP</span><b>Operator</b><small>Документация и протоколы</small></button><button className={me?.role === 'hacker' ? 'selected' : ''} onClick={() => void role('hacker')}><span>HK</span><b>Hacker</b><small>Терминал и системный доступ</small></button></div></div><div className="lobby-actions"><button className={`ready-button ${me?.ready ? 'confirmed' : ''}`} onClick={() => void ready()}>{me?.ready ? '✓ ГОТОВ' : 'ПОДТВЕРДИТЬ ГОТОВНОСТЬ'}</button><button className="start-button" disabled={busy || room.hostId !== uid || (firebaseConfigured && !(players.length === 2 && players.every(p => p.ready && p.role) && new Set(players.map(p => p.role)).size === 2)) || (!firebaseConfigured && !me?.ready)} onClick={() => void start()}>НАЧАТЬ СЕССИЮ <span>→</span></button></div></div></div>{message && <p className="toast">{message}</p>}<div className="lobby-foot">{room.mission} <span>·</span> WAITING FOR AUTHORIZATION <span>·</span> {stamp()}</div></section>}

      {screen === 'mission' && room && me?.role && <section className={`mission screen-in ${hacker ? 'hacker-mode' : 'operator-mode'}`}><div className="mission-top"><div className="mission-identity"><span className="role-icon">{initials(me.role)}</span><span><small>АКТИВНЫЙ АГЕНТ</small><b>{me.role.toUpperCase()}</b></span></div><div className="mission-center"><span className="live-dot"/> ЗАЩИЩЁННОЕ СОЕДИНЕНИЕ <i/> {room.code}</div><button className="back-button" onClick={back}>ЗАВЕРШИТЬ СЕАНС ×</button></div><div className="mission-layout"><aside className="side-rail"><span>H//P</span><i className="rail-active">⌂</i><i>▤</i><i>⌘</i><i>◉</i><div/><small>{me.role === 'operator' ? 'OPS' : 'SYS'}</small></aside>{hacker ? <HackerView room={room} player={me} partner={players.find(p => p.id !== uid)} demoMission={demoMission} demoIntel={demoIntel} readableMode={readableMode} canAdvance={room.hostId === uid} busy={busy} onAdvance={advanceMission}/> : <OperatorView room={room} player={me} partner={players.find(p => p.id !== uid)} demoMission={demoMission} demoManual={demoManual} readableMode={readableMode} canAdvance={room.hostId === uid} busy={busy} onAdvance={advanceMission}/>}</div><div className="mission-statusbar"><span>MISSION: {room.mission}</span><span><i className="live-dot"/> LINK STABLE</span><span>UPTIME 00:00:42</span></div></section>}
    </main>
    {message && screen === 'menu' && <div className="toast menu-toast" onClick={() => setMessage('')}>{message} <button>×</button></div>}
    {message && screen === 'mission' && <div className="toast menu-toast" role="status" onClick={() => setMessage('')}>{message} <button>×</button></div>}
    {showSettings && <div className="modal-scrim" onClick={() => setShowSettings(false)}><section className="settings-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setShowSettings(false)}>×</button><span className="section-kicker">// SYSTEM CONFIG</span><h2>Настройки</h2><div className="setting-line"><span>Системные звуки</span><button className={`toggle ${sound ? 'on' : ''}`} onClick={() => setSound(!sound)}><i/></button></div><div className="setting-line"><span><b>Режим повышенной читаемости</b><small className="setting-description">Крупный шрифт, высокий контраст и подробные подсказки.</small></span><button aria-label="Переключить режим повышенной читаемости" aria-pressed={readableMode} className={`toggle ${readableMode ? 'on' : ''}`} onClick={toggleReadableMode}><i/></button></div><div className="setting-line"><span><b>Без ограничения времени</b><small className="setting-description">Миссия не завершится из-за таймера. Настройку выбирает создатель комнаты до старта.</small></span><button aria-label="Переключить режим без ограничения времени" aria-pressed={untimedMode} className={`toggle ${untimedMode ? 'on' : ''}`} onClick={toggleUntimedMode}><i/></button></div><div className="setting-line"><span>Сетевое подключение</span><b className="muted">{firebaseConfigured && realtimeDatabaseConfigured ? 'FIREBASE READY' : firebaseConfigured ? 'НУЖЕН URL RTDB' : 'НЕ НАСТРОЕНО'}</b></div><div className="setting-hint">{firebaseConfigured && realtimeDatabaseConfigured ? 'Параметры Firebase и URL базы заданы.' : firebaseConfigured ? 'Создайте Realtime Database и добавьте скопированный URL в VITE_FIREBASE_DATABASE_URL файла .env.local, затем перезапустите Vite.' : 'Добавьте параметры Firebase в .env.local. Инструкция — в README.'}</div></section></div>}
  </div>
}


function errorText(error: unknown) { return error instanceof Error ? error.message : 'Не удалось выполнить операцию. Проверьте соединение.' }
