import { CodeXml, Database, X } from 'lucide-react'

export function Avatar({ person }) {
  return <span className={'avatar person-' + person.id} aria-hidden="true">{person.name[0]}</span>
}

export function Skill({ skill }) {
  const front = skill.name === 'Frontend'
  const Icon = front ? CodeXml : Database
  return <span className={'skill ' + (front ? 'front' : 'back')}><Icon size={13} />{skill.name}</span>
}

export function Notice({ notice, dismiss }) {
  if (!notice) return null
  return <div className={'notice ' + notice.type} role={notice.type === 'error' ? 'alert' : 'status'}>
    {notice.message}
    <button aria-label="Dismiss" onClick={dismiss}><X size={16} /></button>
  </div>
}
