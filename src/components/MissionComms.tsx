import { useEffect, useState, type FormEvent } from 'react'
import { firebaseConfigured } from '../services/firebase'
import { sendChat, watchChat } from '../services/mission'
import type { ChatMessage, Player } from '../types/game'

export default function MissionComms({ code, player }: { code: string; player: Player }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const live = firebaseConfigured && code !== 'LOCAL'
  useEffect(() => {
    if (!live) return
    return watchChat(code, message => setMessages(current => current.some(item => item.id === message.id) ? current : [...current.slice(-29), message]), setError)
  }, [code, live])
  async function submit(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    setDraft('')
    try { if (!live) throw new Error('Локальный предпросмотр не синхронизирует сообщения.'); await sendChat(code, player, text) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Сообщение не отправлено.') }
  }
  return <div className="mission-comms">
    <div className="comms-feed" aria-live="polite">{messages.length ? messages.slice(-4).map(message => <p className={message.senderId === player.id ? 'mine' : ''} key={message.id}><span>{message.role === 'operator' ? 'OP' : 'HK'} · {message.senderName}</span>{message.text}</p>) : <span className="comms-empty">ЗАЩИЩЁННЫЙ КАНАЛ · НАПИШИТЕ НАПАРНИКУ</span>}</div>
    {live ? <form className="comms-compose" onSubmit={event => void submit(event)}><input maxLength={240} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Сообщение напарнику…" aria-label="Сообщение напарнику"/><button disabled={!draft.trim()} aria-label="Отправить сообщение">↑</button></form> : <span className="comms-empty">ЛОКАЛЬНЫЙ ПРЕДПРОСМОТР · СООБЩЕНИЯ НЕ СИНХРОНИЗИРУЮТСЯ</span>}
    {error && <small className="comms-error">{error}</small>}
  </div>
}
