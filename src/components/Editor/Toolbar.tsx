import { useEditorState, type Editor } from '@tiptap/react'
import {
  Bold,
  Code,
  Code2,
  Columns3,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link,
  List,
  ListOrdered,
  ListTodo,
  Pilcrow,
  Redo,
  RemoveFormatting,
  Rows3,
  Strikethrough,
  Table,
  TextQuote,
  Underline,
  Undo,
  Unlink,
} from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'

interface ToolbarProps {
  editor: Editor
}

interface ToolButtonProps {
  title: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

function ToolButton({ title, active, disabled, onClick, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      className={`tool-btn${active ? ' active' : ''}`}
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function Icon({ icon: Cmp }: { icon: ComponentType<{ size?: number }> }) {
  return <Cmp size={16} />
}

export function Toolbar({ editor }: ToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      bold: ed.isActive('bold'),
      italic: ed.isActive('italic'),
      underline: ed.isActive('underline'),
      strike: ed.isActive('strike'),
      code: ed.isActive('code'),
      h1: ed.isActive('heading', { level: 1 }),
      h2: ed.isActive('heading', { level: 2 }),
      h3: ed.isActive('heading', { level: 3 }),
      paragraph: ed.isActive('paragraph'),
      bulletList: ed.isActive('bulletList'),
      orderedList: ed.isActive('orderedList'),
      taskList: ed.isActive('taskList'),
      blockquote: ed.isActive('blockquote'),
      codeBlock: ed.isActive('codeBlock'),
      link: ed.isActive('link'),
      table: ed.isActive('table'),
      canUndo: ed.can().undo(),
      canRedo: ed.can().redo(),
    }),
  })

  const run = (fn: () => void) => () => fn()

  const setLink = () => {
    const previous = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Link URL', previous ?? 'https://')
    if (url === null) return
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  const addImage = () => {
    const url = window.prompt('Image URL')
    if (url) editor.chain().focus().setImage({ src: url }).run()
  }

  const addTable = () => {
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
  }

  const clearFormatting = () => {
    editor.chain().focus().unsetAllMarks().clearNodes().run()
  }

  const formatButtons = [
    { title: 'Bold', active: state.bold, onClick: run(() => editor.chain().focus().toggleBold().run()), children: <Icon icon={Bold} /> },
    { title: 'Italic', active: state.italic, onClick: run(() => editor.chain().focus().toggleItalic().run()), children: <Icon icon={Italic} /> },
    { title: 'Underline', active: state.underline, onClick: run(() => editor.chain().focus().toggleUnderline().run()), children: <Icon icon={Underline} /> },
    { title: 'Strikethrough', active: state.strike, onClick: run(() => editor.chain().focus().toggleStrike().run()), children: <Icon icon={Strikethrough} /> },
    { title: 'Inline code', active: state.code, onClick: run(() => editor.chain().focus().toggleCode().run()), children: <Icon icon={Code} /> },
    { title: 'Clear formatting', active: false, onClick: clearFormatting, children: <Icon icon={RemoveFormatting} /> },
  ]

  const blockButtons = [
    { title: 'Paragraph', active: state.paragraph, onClick: run(() => editor.chain().focus().setParagraph().run()), children: <Icon icon={Pilcrow} /> },
    { title: 'Heading 1', active: state.h1, onClick: run(() => editor.chain().focus().toggleHeading({ level: 1 }).run()), children: <Icon icon={Heading1} /> },
    { title: 'Heading 2', active: state.h2, onClick: run(() => editor.chain().focus().toggleHeading({ level: 2 }).run()), children: <Icon icon={Heading2} /> },
    { title: 'Heading 3', active: state.h3, onClick: run(() => editor.chain().focus().toggleHeading({ level: 3 }).run()), children: <Icon icon={Heading3} /> },
    { title: 'Bullet list', active: state.bulletList, onClick: run(() => editor.chain().focus().toggleBulletList().run()), children: <Icon icon={List} /> },
    { title: 'Numbered list', active: state.orderedList, onClick: run(() => editor.chain().focus().toggleOrderedList().run()), children: <Icon icon={ListOrdered} /> },
    { title: 'Task list', active: state.taskList, onClick: run(() => editor.chain().focus().toggleTaskList().run()), children: <Icon icon={ListTodo} /> },
    { title: 'Blockquote', active: state.blockquote, onClick: run(() => editor.chain().focus().toggleBlockquote().run()), children: <Icon icon={TextQuote} /> },
    { title: 'Code block', active: state.codeBlock, onClick: run(() => editor.chain().focus().toggleCodeBlock().run()), children: <Icon icon={Code2} /> },
  ]

  return (
    <div className="toolbar">
      {formatButtons.map((btn) => (
        <ToolButton key={btn.title} {...btn} />
      ))}
      <div className="tool-sep" />
      {blockButtons.map((btn) => (
        <ToolButton key={btn.title} {...btn} />
      ))}
      <div className="tool-sep" />
      <ToolButton title="Link" active={state.link} onClick={setLink}>
        <Icon icon={Link} />
      </ToolButton>
      <ToolButton title="Remove link" onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}>
        <Icon icon={Unlink} />
      </ToolButton>
      <ToolButton title="Insert image" onClick={addImage}>
        <Icon icon={ImageIcon} />
      </ToolButton>
      <ToolButton title="Insert table" active={state.table} onClick={addTable}>
        <Icon icon={Table} />
      </ToolButton>
      {state.table && (
        <>
          <ToolButton title="Add row below" onClick={() => editor.chain().focus().addRowAfter().run()}>
            <Icon icon={Rows3} />
          </ToolButton>
          <ToolButton title="Add column right" onClick={() => editor.chain().focus().addColumnAfter().run()}>
            <Icon icon={Columns3} />
          </ToolButton>
          <ToolButton title="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}>
            <Icon icon={Rows3} />
          </ToolButton>
          <ToolButton title="Delete column" onClick={() => editor.chain().focus().deleteColumn().run()}>
            <Icon icon={Columns3} />
          </ToolButton>
          <ToolButton title="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>
            <Icon icon={Table} />
          </ToolButton>
        </>
      )}
      <div className="tool-sep" />
      <ToolButton title="Undo" disabled={!state.canUndo} onClick={() => editor.chain().focus().undo().run()}>
        <Icon icon={Undo} />
      </ToolButton>
      <ToolButton title="Redo" disabled={!state.canRedo} onClick={() => editor.chain().focus().redo().run()}>
        <Icon icon={Redo} />
      </ToolButton>
    </div>
  )
}
