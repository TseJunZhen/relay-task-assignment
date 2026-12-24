import { describe, expect, it } from 'vitest'
import { buildTree, eligible, statusLock, visibleRows } from './tree'

const front = { id: 1, name: 'Frontend' }
const back = { id: 2, name: 'Backend' }
const people = [
  { id: 1, skills: [front] }, { id: 2, skills: [back] }, { id: 3, skills: [front, back] },
]
const rows = [
  { id: 1, title: 'Parent', status: 'IN_PROGRESS', skills: [front, back] },
  { id: 2, parentId: 1, title: 'Save photo', status: 'TODO', skills: [back] },
  { id: 3, parentId: 2, title: 'Storage', status: 'TODO', skills: [back] },
]
const filters = { search: '' }

describe('Task list', () => {
  it('requires a superset of skills', () => {
    expect(eligible(people, rows[0])).toEqual([people[2]])
    expect(eligible(people, rows[1])).toEqual([people[1], people[2]])
  })

  it('builds nested rows without mutating Redux data', () => {
    const tree = buildTree(rows)
    expect(visibleRows(tree, new Set(), filters).map((r) => r.depth)).toEqual([0, 1, 2])
    expect(visibleRows(tree, new Set([1]), filters)).toHaveLength(1)
    expect(rows[0]).not.toHaveProperty('children')
  })

  it('searches collapsed branches, preserves ancestry and checks hidden children', () => {
    const tree = buildTree(rows)
    const [row] = visibleRows(tree, new Set([1]), { search: 'photo', skill: '2', assignee: 'none' })
    expect(row.task.parentTitle).toBe('Parent')
    expect(statusLock(row.task, 'DONE')).toMatch(/subtasks/)
    expect(statusLock({ ...row.task, parentStatus: 'DONE' }, 'TODO')).toMatch(/parent/)
  })
})
