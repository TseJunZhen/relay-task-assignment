import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { blankTask } from './tree'
import TaskForm from './TaskForm'

function Editor({ save }) {
  const [draft, setDraft] = useState(blankTask)
  const skills = [{ id: 1, name: 'Frontend' }, { id: 2, name: 'Backend' }]
  return <TaskForm {...{ draft, setDraft, skills, save }} />
}

it('submits a recursive payload with mixed manual and automatic skills', async () => {
  const save = vi.fn()
  const user = userEvent.setup()
  render(<Editor save={save} />)
  await user.type(screen.getByLabelText('Task title 1'), '  Portal  ')
  await user.click(screen.getByText('Frontend'))
  await user.click(screen.getByText('Backend'))
  await user.click(screen.getByText('Add subtask'))
  await user.type(screen.getByLabelText('Task title 1.1'), 'Upload')
  await user.click(screen.getAllByText('Add subtask')[1])
  await user.type(screen.getByLabelText('Task title 1.1.1'), 'Storage')
  await user.click(within(screen.getByLabelText('Required skills 1.1.1')).getByText('Backend'))
  await user.click(screen.getByText('Save tasks'))
  expect(save).toHaveBeenCalledWith({
    title: 'Portal', skillIds: [1, 2], subtasks: [{
      title: 'Upload', skillIds: [], subtasks: [{ title: 'Storage', skillIds: [2], subtasks: [] }],
    }],
  })
})

it('removes only the selected branch, preserving the next sibling', async () => {
  const user = userEvent.setup()
  render(<Editor save={vi.fn()} />)
  await user.click(screen.getByText('Add subtask'))
  await user.click(screen.getAllByText('Add subtask')[0])
  await user.type(screen.getByLabelText('Task title 1.2'), 'Keep')
  await user.click(screen.getByLabelText('Remove subtask 1.1'))
  expect(screen.getByLabelText('Task title 1.1')).toHaveValue('Keep')
  expect(screen.queryByLabelText('Task title 1.2')).not.toBeInTheDocument()
})

it('prevents a whitespace-only title and lets the user correct it', async () => {
  const save = vi.fn()
  const user = userEvent.setup()
  render(<Editor save={save} />)
  await user.type(screen.getByLabelText('Task title 1'), '   ')
  await user.click(screen.getByText('Save task'))
  expect(save).not.toHaveBeenCalled()
  await user.type(screen.getByLabelText('Task title 1'), 'Valid')
  await user.click(screen.getByText('Save task'))
  expect(save).toHaveBeenCalledOnce()
})
