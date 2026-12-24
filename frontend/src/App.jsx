import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ChevronRight, CircleHelp, FolderKanban, ListChecks, Menu, RefreshCw,
  UsersRound, UserRoundX, X,
} from 'lucide-react'
import { api } from './api'
import { Avatar, Notice, Skill } from './common'
import TaskList from './TaskList'
import TaskForm from './TaskForm'
import { blankTask } from './tree'

function currentPage() {
  const hash = window.location.hash
  return hash === '#new' ? 'new' : hash === '#team' ? 'team' : 'tasks'
}

const names = { new: 'New task', team: 'Team', tasks: 'Tasks' }

export default function App() {
  const tasksQuery = api.useTasksQuery()
  const peopleQuery = api.useDevelopersQuery()
  const skillsQuery = api.useSkillsQuery()
  const tasks = tasksQuery.data ?? []
  const people = peopleQuery.data ?? []
  const skills = skillsQuery.data ?? []
  const [page, setPage] = useState(currentPage)
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState(null)
  const [assignee, setAssignee] = useState('')
  const [listKey, setListKey] = useState(0)
  const [draft, setDraft] = useState(blankTask)
  const [create, creating] = api.useCreateTaskMutation()
  const [formError, setFormError] = useState('')
  const help = useRef(null)

  useEffect(() => {
    function changePage() {
      setOpen(false)
      setPage(currentPage())
      window.scrollTo(0, 0)
    }
    function closeMenu(event) { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('hashchange', changePage)
    window.addEventListener('keydown', closeMenu)
    return () => {
      window.removeEventListener('hashchange', changePage)
      window.removeEventListener('keydown', closeMenu)
    }
  }, [])

  useEffect(() => {
    document.title = names[page] + ' · Relay'
  }, [page])

  useEffect(() => {
    if (!notice || notice.type === 'error') return
    const timer = window.setTimeout(() => setNotice(null), 3200)
    return () => window.clearTimeout(timer)
  }, [notice])

  function showTasks(id = '') {
    setOpen(false)
    setAssignee(id)
    setListKey((key) => key + 1)
    window.location.hash = 'tasks'
  }

  function resetForm() {
    setDraft(blankTask())
    setFormError('')
    showTasks()
  }

  async function save(body) {
    if (creating.isLoading) return
    setFormError('')
    try {
      const rows = await create(body).unwrap()
      resetForm()
      setNotice({ type: 'success', message: rows.length === 1 ? 'Task created' : rows.length + ' tasks created' })
    } catch (error) {
      const reason = error?.data?.detail || 'Unable to save. Check your connection and try again.'
      setFormError(reason)
      if (currentPage() !== 'new') setNotice({ type: 'error', message: reason })
    }
  }

  const queries = [tasksQuery, peopleQuery, skillsQuery]
  const loading = queries.some((query) => query.isLoading)
  const failed = queries.some((query) => query.isError)
  const refreshing = queries.some((query) => query.isFetching)
  const refresh = () => queries.forEach((query) => query.refetch())
  const assigned = (id) => tasks.filter((t) => t.assigneeId === id).length
  const active = (name) => page === name ? 'active' : ''

  return <div className="shell">
    {open && <button aria-label="Close menu" className="backdrop" onClick={() => setOpen(false)} />}
    <aside className={open ? 'open' : ''} aria-label="Sidebar">
      <div className="brand"><img src="/relay.svg" alt="" width="34" height="34" />Relay
        <button className="mobile" aria-label="Hide navigation" onClick={() => setOpen(false)}><X size={20} /></button>
      </div>
      <nav aria-label="Workspace">
        <h2>Workspace</h2>
        <button className={active('tasks') && !assignee ? 'active' : ''} onClick={() => showTasks()}>
          <ListChecks />All tasks <span className="side-count">{tasks.length}</span>
        </button>
        <a className={active('team')} href="#team" onClick={() => setOpen(false)}><UsersRound />Team</a>
      </nav>
      <nav aria-label="Filter by assignee" className="people-nav">
        <h2>Assignees</h2>
        {people.map((person) => <button key={person.id}
          className={active('tasks') && assignee === String(person.id) ? 'active' : ''}
          onClick={() => showTasks(String(person.id))}>
          <Avatar person={person} />{person.name}<span className="side-count">{assigned(person.id)}</span>
        </button>)}
        <button className={active('tasks') && assignee === 'none' ? 'active' : ''} onClick={() => showTasks('none')}>
          <span className="avatar vacant"><UserRoundX size={15} /></span>Unassigned
          <span className="side-count">{assigned(null)}</span>
        </button>
      </nav>
      <div className="aside-bottom">
        <button onClick={() => { setOpen(false); help.current.showModal() }}><CircleHelp size={18} />Quick guide</button>
      </div>
    </aside>

    <main>
      <header className="topbar">
        <button className="mobile" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={20} /></button>
        <FolderKanban size={17} /><span>Workspace</span><ChevronRight size={14} />
        <strong>{names[page]}</strong>
        <button className="icon-btn refresh" onClick={refresh} disabled={refreshing}
          aria-label="Refresh workspace" title="Refresh workspace">
          <RefreshCw className={refreshing ? 'spin' : ''} size={16} />
        </button>
        <span className="divider" />
        <a className="team-link" href="#team" aria-label="View team">
          {people.map((person) => <Avatar key={person.id} person={person} />)}
        </a>
      </header>
      <div className="container">
        {failed && <div role="alert" className="error">Unable to refresh workspace data.
          <button className="text-btn" onClick={refresh}>Try again</button></div>}
        {loading && <div className="empty" role="status">Loading workspace…</div>}
        {!loading && queries.every((q) => q.data) && <>
          {page === 'tasks' && <TaskList key={listKey} {...{ tasks, people, skills, assignee, setAssignee, setNotice }} />}
          {page === 'new' && <TaskForm {...{ skills, draft, setDraft, save, resetForm, formError }}
            saving={creating.isLoading} />}
          {page === 'team' && <Team {...{ people, tasks, showTasks }} />}
        </>}
      </div>
    </main>

    <Notice notice={notice} dismiss={() => setNotice(null)} />
    <dialog ref={help} aria-label="Quick guide">
      <div className="row"><h2>Quick guide</h2>
        <button aria-label="Close guide" onClick={() => help.current.close()}><X size={18} /></button></div>
      <h3>Create a task</h3><p>Use “Add subtask” at any level. Leave skills blank to let the local model identify them from each title when you save.</p>
      <h3>Assign the right developer</h3><p>Only people with all required skills appear in the assignee list. Choose Unassigned to release a task.</p>
      <h3>Complete a task tree</h3><p>Finish subtasks first. To reopen a completed branch, start with its parent.</p>
      <h3>Find a task</h3><p>Press / on the task list to search. Filters include subtasks even inside collapsed branches.</p>
    </dialog>
  </div>
}

function Team({ people, tasks, showTasks }) {
  return <>
    <div className="heading"><h1>Team</h1></div>
    <div className="team-grid">
      {people.map((person) => {
        const assigned = tasks.filter((t) => t.assigneeId === person.id)
        const open = assigned.filter((t) => t.status !== 'DONE').length
        return <article key={person.id} className="team-card">
          <h2><Avatar person={person} />{person.name}</h2>
          <div className="skills">{person.skills.map((s) => <Skill key={s.id} skill={s} />)}</div>
          <p>{open} open · {assigned.length - open} completed</p>
          <button className="text-btn" onClick={() => showTasks(String(person.id))}>
            View assignments <ArrowRight size={15} /></button>
        </article>
      })}
    </div>
  </>
}
