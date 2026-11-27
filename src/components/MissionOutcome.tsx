import type { MissionState } from '../types/game'

export default function MissionOutcome({ mission, canAdvance = false, busy = false, onAdvance }: { mission: MissionState | null; canAdvance?: boolean; busy?: boolean; onAdvance?: (mission: MissionState) => void }) {
  if (!mission || mission.result === 'pending') return null
  const succeeded = mission.result === 'success'
  const successTitle = mission.level === 1 ? 'Шлюз открыт' : mission.level === 2 ? 'Маршрут установлен' : mission.level === 3 ? 'Шифр расшифрован' : 'Система отключена'
  const failureTitle = mission.level === 1 ? 'Шлюз заблокирован' : mission.level === 2 ? 'Маршрут заблокирован' : mission.level === 3 ? 'Шифр не принят' : 'Панель заблокирована'
  return <section className={`mission-outcome ${succeeded ? 'mission-success' : 'mission-failure'}`} role="status" aria-live="assertive">
    <span className="outcome-mark">{succeeded ? '✓' : '!'}</span>
    <div>
      <span className="section-kicker">{succeeded ? '// ЦЕЛЬ ДОСТИГНУТА' : '// СЕАНС ЗАВЕРШЁН'}</span>
      <h2>{succeeded ? successTitle : failureTitle}</h2>
      <p>{mission.lastEvent}</p>
      {succeeded && mission.level < 4 && canAdvance && onAdvance
        ? <button className="next-level-button" disabled={busy} onClick={() => onAdvance(mission)}>{busy ? 'ЗАГРУЗКА…' : `ПЕРЕЙТИ НА УРОВЕНЬ ${mission.level + 1} →`}</button>
        : <small>{!succeeded ? 'Создатель комнаты может начать новую комнату.' : succeeded && mission.level === 4 ? 'Кампания пройдена. Вы завершили все четыре уровня.' : 'Создатель комнаты может перейти к следующему уровню.'}</small>}
    </div>
  </section>
}
