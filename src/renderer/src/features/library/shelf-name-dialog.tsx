// F-057: the name box of `New shelf` and `Rename shelf`. The page checks the name with the rules main
// uses and says at once what is wrong; main checks it again.
import { useEffect, useId, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { checkShelfName } from '../../../../shared/shelf-names'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import { NAME_PROBLEMS } from '../../lib/shelf-messages'
import { modalStore } from '../zoom'
import { libraryStore } from './index'
import { closeNameBox, type NameBox, nameBoxStore, saveNameBox } from './shelf-actions'

const MODAL_OWNER = 'shelf-name'

function NameForm({ box, field }: { box: NameBox; field: React.RefObject<HTMLInputElement | null> }): React.JSX.Element {
  const id = useId()
  const [name, setName] = useState(box.kind === 'rename' ? box.shelf.name : '')
  const [problem, setProblem] = useState<string | null>(null)
  const saving = useRef(false)

  const save = async (): Promise<void> => {
    if (saving.current) return
    const others = libraryStore.getState().shelves.filter((shelf) => box.kind === 'new' || shelf.id !== box.shelf.id)
    const wrong = checkShelfName(
      name,
      others.map((shelf) => shelf.name)
    )
    if (wrong !== null) return setProblem(NAME_PROBLEMS[wrong])
    saving.current = true
    const answer = await saveNameBox(box, name)
    saving.current = false
    if (answer === 'name-taken') setProblem(NAME_PROBLEMS.taken)
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <Input
        ref={field}
        aria-label="Shelf name"
        aria-describedby={problem === null ? undefined : id}
        aria-invalid={problem !== null}
        dir="auto"
        autoComplete="off"
        spellCheck={false}
        className="w-full"
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          setProblem(null)
        }}
      />
      {/* Always there, so the box doesn't grow when a message comes. */}
      <p id={id} role="status" className="m-0 mt-2 min-h-5 text-sm text-danger">
        {problem}
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" size="md" onClick={closeNameBox}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="md">
          Save
        </Button>
      </div>
    </form>
  )
}

export function ShelfNameDialog(): React.JSX.Element {
  const box = useStore(nameBoxStore, (state) => state.box)
  const open = box !== null
  const field = useRef<HTMLInputElement>(null)
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    field.current?.select()
    modalStore.getState().setModalOpen(true, MODAL_OWNER)
    return () => modalStore.getState().setModalOpen(false, MODAL_OWNER)
  }, [open])
  // The Library is left: the box goes with it.
  useEffect(() => closeNameBox, [])
  return (
    <Dialog open={open} initialFocusRef={field} data-ui="slip question" aria-labelledby={titleId} onClose={closeNameBox}>
      {box !== null && (
        <>
          <h2 id={titleId} className="m-0 mb-3 text-lg font-semibold text-text">
            {box.kind === 'new' ? 'New shelf' : 'Rename shelf'}
          </h2>
          <NameForm box={box} field={field} />
        </>
      )}
    </Dialog>
  )
}
