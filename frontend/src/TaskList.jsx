import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Circle,
  CircleCheck, CircleDashed, CircleDot, CircleUserRound, CornerDownRight, GitFork,
  ListFilter, Plus, Search, Sparkles, X,
} from 'lucide-react'
import { api, messageFor } from './api'
import { Avatar, Skill } from './common'
import { STATUSES, buildTree, eligible, statusLock, visibleRows } from './tree'

const statusIcons = { TODO: CircleDashed, IN_PROGRESS: CircleDot, DONE: CircleCheck }

export default function TaskList({ tasks, people, skills, assignee, setAssignee, setNotice }) {
  const [status, setStatus] = useState('')
  const [skill, setSkill] = useState('')
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState(new Set())
  const searchBox = useRef(null)
  const roots = useMemo(() => buildTree(tasks), [tasks])
  const rows = visibleRows(roots, collapsed, { status, skill, search, assignee })
  const filtering = !!(status || assignee || skill || search.trim())
  const branches = new Set(tasks.map((t) => t.parentId).filter((id) => id != null))
  const count = (value) => tasks.filter((t) => !value || t.status === value).length
  const person = assignee === 'none' ? 'Unassigned' : people.find((p) => String(p.id) === assignee)?.name

  useEffect(() => {
    function find(e) {
      if (e.key === '/' && !document.querySelector('dialog[open]') && !e.target.matches('input, textarea, select')) {
        e.preventDefault()
        searchBox.current?.focus()
      }
    }
    window.addEventListener('keydown', find)
    return () => window.removeEventListener('keydown', find)
  }, [])

  function toggle(id) {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setCollapsed(next)
  }

  function reset() {
    setSearch(''); setAssignee(''); setStatus(''); setSkill(''); setCollapsed(new Set())
  }

  return <>
    <div className="heading">
      <div className="title-block"><h1>Tasks</h1>
        {tasks.length > 0 && <div className="progress">
          <progress max={tasks.length} value={count('DONE')} aria-label="Task completion" />
          {count('DONE')} of {tasks.length} completed</div>}
      </div>
      <a className="primary" href="#new"><Plus size={18} />New task</a>
    </div>

    <div className="toolbar">
      <div className="tabs" aria-label="Filter by status">
        {Object.entries({ '': 'All', ...STATUSES }).map(([key, text]) =>
          <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)}>
            {text}<span>{count(key)}</span>
          </button>)}
      </div>
      <div className="tools">
        <label className="search"><Search size={16} />
          <input ref={searchBox} type="search" aria-label="Search tasks" placeholder="Search tasks" value={search}
            onChange={(e) => setSearch(e.target.value)} />
          {!search && <kbd>/</kbd>}
        </label>
        <label className={'selector filter ' + (skill ? 'selected' : '')}>
          <ListFilter size={16} />{skills.find((s) => String(s.id) === skill)?.name || 'Skills'}<ChevronDown size={14} />
          <select aria-label="Filter by skill" value={skill} onChange={(e) => setSkill(e.target.value)}>
            <option value="">All skills</option>
            {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {!filtering && branches.size > 0 && <button className="square"
          onClick={() => setCollapsed(collapsed.size ? new Set() : branches)}
          aria-label={collapsed.size ? 'Expand all' : 'Collapse all'}
          title={collapsed.size ? 'Expand all' : 'Collapse all'}>
          {collapsed.size ? <ChevronsUpDown size={17} /> : <ChevronsDownUp size={17} />}
        </button>}
      </div>
    </div>
    {filtering && <div className="matches">
      {person && <button className="chip" onClick={() => setAssignee('')}>{person}<X size={13} /></button>}
      {rows.length} {rows.length === 1 ? 'match' : 'matches'}
      <button className="text-btn" onClick={reset}>Clear filters</button>
    </div>}

    <div className="task-table">
      <div className="table-grid table-head">
        <span>Task title</span><span>Required skills</span><span>Status</span><span>Assignee</span>
      </div>
      {rows.map((row) => <TaskRow key={row.task.id} {...row} people={people} setNotice={setNotice}
        collapsed={collapsed.has(row.task.id)} toggle={toggle} />)}
      {!rows.length && <div className="empty">
        <Search size={24} />
        <h2>{tasks.length ? 'No matching tasks' : 'Create your first task'}</h2>
        {tasks.length ? <button className="text-btn" onClick={reset}>Clear filters</button>
          : <a className="primary" href="#new"><Plus size={16} />New task</a>}
      </div>}
    </div>
  </>
}

function TaskRow({ task, depth, filtering, people, collapsed, toggle, setNotice }) {
  const [update, { isLoading }] = api.useUpdateTaskMutation()
  const candidates = eligible(people, task)
  const assignee = people.find((person) => person.id === task.assigneeId)
  const branch = task.children.length > 0
  const StatusIcon = statusIcons[task.status]
  const completed = task.children.filter((child) => child.status === 'DONE').length
  const quickStatus = task.status === 'DONE' ? 'TODO' : 'DONE'
  const quickLabel = (task.status === 'DONE' ? 'Reopen ' : 'Complete ') + task.title
  const hint = statusLock(task, 'DONE') || statusLock(task, 'TODO')
  async function change(field, value) {
    try {
      await update({ field, value, id: task.id, version: task.version }).unwrap()
      setNotice({ type: 'success', message: field === 'status' ? 'Status updated' : 'Assignment updated' })
    } catch (error) {
      setNotice({ type: 'error', message: messageFor(error) })
    }
  }

  return <div className={'table-grid task-row ' + (depth ? 'nested' : '')} data-testid="task-row" aria-busy={isLoading}>
    <div className="task-title" style={{ '--depth': depth }}>
      {depth > 0 && <span className="branch-line" />}
      {branch && !filtering ? <button className="expand" aria-expanded={!collapsed}
        aria-label={(collapsed ? 'Expand ' : 'Collapse ') + task.title}
        onClick={() => toggle(task.id)}>{collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</button>
        : branch ? <span className="leaf"><GitFork size={14} /></span>
        : <button className="leaf" title={hint || quickLabel} aria-label={quickLabel}
            disabled={isLoading || !!statusLock(task, quickStatus)}
            onClick={() => change('status', quickStatus)}>
            {task.status === 'DONE' ? <CircleCheck size={16} /> : <Circle size={15} />}
          </button>}
      <div className="title-text">
        {filtering && task.parentTitle && <small><CornerDownRight size={13} />{task.parentTitle}</small>}
        <span>{task.title}</span>
        {branch && <span className="child-count" title="Completed subtasks">
          <GitFork size={12} />{completed}/{task.children.length}</span>}
      </div>
    </div>
    <div className="skills">
      {task.skills.map((s) => <Skill key={s.id} skill={s} />)}
      {task.skillSource === 'AI' && <span className="ai" role="img" aria-label="AI detected skills"
        title="Skills identified by the local model"><Sparkles size={14} /></span>}
    </div>
    <label className={'selector status ' + task.status} title={hint || 'Change status'}>
      <StatusIcon size={15} />{STATUSES[task.status]}<ChevronDown size={13} />
      <select aria-label={'Status for ' + task.title} value={task.status}
        onChange={(e) => change('status', e.target.value)} disabled={isLoading}>
        {Object.entries(STATUSES).map(([key, text]) => {
          const reason = statusLock(task, key)
          return <option key={key} value={key} disabled={!!reason}>{text}{reason && ' — ' + reason}</option>
        })}
      </select>
    </label>
    <label className={'selector assignee ' + (!assignee ? 'unassigned' : '')} title="Only developers with all required skills are listed">
      {assignee ? <Avatar person={assignee} /> : <CircleUserRound size={24} strokeWidth={1.45} />}
      {assignee?.name || 'Unassigned'}<ChevronDown size={13} />
      <select aria-label={'Assignee for ' + task.title} value={task.assigneeId ?? ''} disabled={isLoading}
        onChange={(e) => change('assignee', e.target.value ? Number(e.target.value) : null)}>
        <option value="">Unassigned</option>
        {candidates.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
      </select>
    </label>
  </div>
}
