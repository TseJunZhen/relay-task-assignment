export const STATUSES = { TODO: 'To do', IN_PROGRESS: 'In progress', DONE: 'Done' }
export const MAX_DEPTH = 8
export const MAX_NODES = 50

export function eligible(developers, task) {
  return developers.filter((dev) =>
    task.skills.every((required) => dev.skills.some((skill) => skill.id === required.id)),
  )
}

export function statusLock(task, next) {
  if (next === 'DONE' && task.children.some((child) => child.status !== 'DONE')) {
    return 'Complete all subtasks first'
  }
  if (next !== 'DONE' && task.parentStatus === 'DONE') return 'Reopen the parent first'
  return ''
}

// Keep parent status and the full child list even when a filter hides some rows.
export function buildTree(tasks) {
  const map = new Map(tasks.map((task) => [task.id, { ...task, children: [] }]))
  const roots = []
  for (const task of map.values()) {
    const parent = map.get(task.parentId)
    if (parent) {
      task.parentStatus = parent.status
      task.parentTitle = parent.title
      parent.children.push(task)
    } else roots.push(task)
  }
  return roots.reverse()
}

export function visibleRows(roots, collapsed, filters) {
  const { status, assignee, skill, search } = filters
  const query = search.trim().toLowerCase()
  const filtering = !!(status || assignee || skill || query)
  const result = []
  function visit(task, depth) {
    const matches = (!status || task.status === status)
      && (!assignee || String(task.assigneeId ?? 'none') === assignee)
      && (!skill || task.skills.some((s) => String(s.id) === skill))
      && (!query || task.title.toLowerCase().includes(query))
    if (matches) result.push({ task, depth: filtering ? 0 : depth, filtering })
    if (filtering || !collapsed.has(task.id)) {
      task.children.forEach((child) => visit(child, depth + 1))
    }
  }
  roots.forEach((root) => visit(root, 0))
  return result
}

let nextDraftId = 0
export function blankTask() {
  return { key: ++nextDraftId, title: '', skillIds: [], subtasks: [] }
}

export function toRequest({ title, skillIds, subtasks }) {
  return { title: title.trim(), skillIds, subtasks: subtasks.map(toRequest) }
}

export function flattenDraft(draft) {
  return [draft, ...draft.subtasks.flatMap(flattenDraft)]
}
