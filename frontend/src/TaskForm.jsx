import { ArrowLeft, Check, CornerDownRight, LoaderCircle, Plus, Sparkles, Trash2 } from 'lucide-react'
import { blankTask, flattenDraft, MAX_DEPTH, MAX_NODES, toRequest } from './tree'

export default function TaskForm({ skills, draft, setDraft, save, resetForm, formError, saving }) {
  const all = flattenDraft(draft)
  const automatic = all.filter((node) => !node.skillIds.length).length

  function submit(event) {
    event.preventDefault()
    const empty = all.find((node) => !node.title.trim())
    if (empty) {
      const input = document.getElementById('title-' + empty.key)
      input.setCustomValidity('Enter a task title.')
      input.reportValidity()
      return
    }
    save(toRequest(draft))
  }

  return <section className="editor">
    <a href="#tasks" className="back-link"><ArrowLeft size={15} />Back to tasks</a>
    <div className="heading"><h1>New task</h1></div>
    <div className="hint"><Sparkles size={17} />
      <span>Choose the skills for each task or leave them blank for AI detection. You can assign people after saving.</span>
    </div>
    <form onSubmit={submit}>
      <fieldset disabled={saving}>
        <TaskFields node={draft} onChange={setDraft} path="1" depth={1} skills={skills}
          canAdd={all.length < MAX_NODES} />
      </fieldset>
      <footer className="save-bar">
        {formError && <div role="alert" className="error">{formError}</div>}
        <div className="summary">
          <strong>{all.length} {all.length === 1 ? 'task' : 'tasks'}</strong>
          {automatic > 0 && <span><Sparkles size={14} />{automatic} to auto-detect</span>}
        </div>
        <button className="secondary" type="button" onClick={resetForm} disabled={saving}>Cancel</button>
        <button className="primary" type="submit" disabled={saving}>
          {saving ? <LoaderCircle size={17} className="spin" /> : <Check size={17} />}
          {saving ? (automatic ? 'Detecting skills…' : 'Saving…') : (all.length === 1 ? 'Save task' : 'Save tasks')}
        </button>
      </footer>
    </form>
  </section>
}

function TaskFields({ node, onChange, remove, path, depth, skills, canAdd }) {
  function set(patch) { onChange({ ...node, ...patch }) }

  function toggleSkill(id) {
    set({ skillIds: node.skillIds.includes(id)
      ? node.skillIds.filter((x) => x !== id)
      : [...node.skillIds, id] })
  }

  function addChild() {
    const child = blankTask()
    set({ subtasks: [...node.subtasks, child] })
    requestAnimationFrame(() => {
      const input = document.getElementById('title-' + child.key)
      input?.focus({ preventScroll: true })
      input?.scrollIntoView?.({ block: 'center' })
    })
  }

  function replaceChild(key, updated) {
    set({ subtasks: node.subtasks.map((child) => child.key === key ? updated : child) })
  }

  return <>
    <section className="node" style={{ '--depth': depth - 1 }} aria-label={'Task ' + path}>
      <div className="row">
        <h2>{depth > 1 && <CornerDownRight size={15} />}{depth === 1 ? 'Task' : 'Subtask ' + path}</h2>
        {remove && <button type="button" className="remove" onClick={remove}
          aria-label={'Remove subtask ' + path} title="Remove this branch"><Trash2 size={15} />Remove</button>}
      </div>
      <label className="field-label" htmlFor={'title-' + node.key}>Task title</label>
      <textarea id={'title-' + node.key} aria-label={'Task title ' + path} required maxLength={500}
        rows={2} placeholder="Describe what needs to be done" value={node.title}
        onChange={(event) => {
          event.target.setCustomValidity('')
          set({ title: event.target.value })
        }} />
      <div className="node-bottom">
        <div role="group" aria-label={'Required skills ' + path} className="skill-choices">
          <span>Required skills</span>
          {skills.map((skill) => {
            const checked = node.skillIds.includes(skill.id)
            return <button key={skill.id} type="button" aria-pressed={checked} onClick={() => toggleSkill(skill.id)}>
              {checked ? <Check size={14} /> : <Plus size={14} />}{skill.name}</button>
          })}
        </div>
        {depth < MAX_DEPTH && canAdd
          ? <button type="button" className="text-btn" onClick={addChild}><Plus size={15} />Add subtask</button>
          : <small>{canAdd ? '8-level limit' : '50-task limit'}</small>}
      </div>
    </section>
    {node.subtasks.map((child, index) =>
      <TaskFields key={child.key} node={child} skills={skills} path={path + '.' + (index + 1)}
        depth={depth + 1} canAdd={canAdd}
        onChange={(updated) => replaceChild(child.key, updated)}
        remove={() => set({ subtasks: node.subtasks.filter((item) => item.key !== child.key) })} />)}
  </>
}
