import type { MissionState } from '../types/game'

export default function MissionOutcome({ mission }: { mission: MissionState | null }) {
  if (!mission || mission.result === 'pending') return null
  const succeeded = mission.result === 'success'
  return <section className={`mission-outcome ${succeeded ? 'mission-success' : 'mission-failure'}`} role="status" aria-live="assertive">
    <span className="outcome-mark">{succeeded ? '✓' : '!'}</span>
    <div>
      <span className="section-kicker">{succeeded ? '// ЦЕЛЬ ДОСТИГНУТА' : '// СЕАНС ЗАВЕРШЁН'}</span>
      <h2>{succeeded ? 'Шлюз открыт' : 'Миссия не пройдена'}</h2>
      <p>{mission.lastEvent}</p>
      <small>Это конец текущей миссии. Новые миссии появятся в следующих версиях.</small>
    </div>
  </section>
}
